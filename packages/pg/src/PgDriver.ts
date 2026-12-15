/* tslint:disable:no-void-expression */

import {codeFrameColumns} from '@babel/code-frame';
import {isSQLError, SQLErrorCode} from '@databases/pg-errors';
import {SQLQuery} from '@databases/sql';
import {Driver, StreamSource} from '@databases/shared';
// @ts-expect-error
import Cursor from 'pg-cursor';
import PgClient from './types/PgClient';
import {isolationLevelToString} from './types/IsolationLevel';
import TransactionOptions from './types/TransactionOptions';
import EventHandlers from './types/EventHandlers';
import QueryStreamOptions, {
  DEFAULT_BATCH_SIZE,
} from './types/QueryStreamOptions';
import pgFormat from './format';

type QueryResult = {rows: any[]};

const RECOVERABLE_ERRORS: ReadonlySet<SQLErrorCode> = new Set<SQLErrorCode>([
  SQLErrorCode.INTEGRITY_CONSTRAINT_VIOLATION,
  SQLErrorCode.RESTRICT_VIOLATION,
  SQLErrorCode.NOT_NULL_VIOLATION,
  SQLErrorCode.FOREIGN_KEY_VIOLATION,
  SQLErrorCode.UNIQUE_VIOLATION,
  SQLErrorCode.CHECK_VIOLATION,
  SQLErrorCode.EXCLUSION_VIOLATION,
]);
function isRecoverableError(err: unknown) {
  return isSQLError(err) && RECOVERABLE_ERRORS.has(err.code);
}

export default class PgDriver implements Driver<
  TransactionOptions,
  QueryStreamOptions
> {
  public readonly acquireLockTimeoutMilliseconds: number;
  public readonly client: PgClient;
  private readonly _handlers: EventHandlers;
  private _endCalled = false;
  private readonly _disposed: Promise<void>;
  private _canRecycleConnection: boolean = true;
  constructor(
    client: PgClient,
    handlers: EventHandlers,
    acquireLockTimeoutMilliseconds: number,
  ) {
    this.acquireLockTimeoutMilliseconds = acquireLockTimeoutMilliseconds;
    client.on('error', this._onIdleError);
    this._disposed = new Promise<void>((resolve) => {
      client.on('end', resolve);
    });
    this.client = client;
    this._handlers = handlers;
  }

  private _isIdle: boolean = false;
  private _idleError: null | Error = null;
  private _removeFromPool: undefined | (() => void);
  private _idleErrorEventHandler: undefined | ((err: Error) => void);

  private readonly _onIdleError = (err: Error) => {
    if (this._endCalled) return;
    this._canRecycleConnection = false;

    if (this._isIdle) {
      if (this._idleErrorEventHandler) {
        this._idleErrorEventHandler(err);
      }
    } else if (!this._idleError) {
      this._idleError = err;
    }

    if (this._removeFromPool) {
      this._removeFromPool();
    }
  };
  private _throwPendingIdleError() {
    if (this._idleError) {
      const err = this._idleError;
      this._idleError = null;
      throw err;
    }
  }

  onAddingToPool(
    removeFromPool: undefined | (() => void),
    idleErrorEventHandler: undefined | ((err: Error) => void),
  ): void {
    this._removeFromPool = removeFromPool;
    this._idleErrorEventHandler = idleErrorEventHandler;
  }

  onActive(): void {
    this._isIdle = false;
  }
  onIdle(): void {
    this._isIdle = true;
  }

  async connect(): Promise<void> {
    return await this.client.connect();
  }
  async dispose(): Promise<void> {
    if (!this._endCalled) {
      this._endCalled = true;
      if (this.client.connection?.stream?.destroy) {
        this.client.connection.stream.destroy();
      } else {
        void this.client.end();
      }
    }
    return await this._disposed;
  }

  async canRecycleConnectionAfterError(_err: Error): Promise<boolean> {
    return this._canRecycleConnection;
  }

  async beginTransaction(options?: TransactionOptions): Promise<void> {
    try {
      this._throwPendingIdleError();
      const parameters = [];
      if (options) {
        if (options.isolationLevel) {
          parameters.push(isolationLevelToString(options.isolationLevel));
        }
        if (options.readOnly) {
          parameters.push('READ ONLY');
        } else if (options.readOnly === false) {
          parameters.push('READ WRITE');
        }
        if (options.deferrable) {
          parameters.push('DEFERRABLE');
        } else if (options.deferrable === false) {
          parameters.push('NOT DEFERRABLE');
        }
      }
      if (parameters.length) {
        await execute(this.client, `BEGIN ${parameters.join(', ')}`);
      } else {
        await execute(this.client, `BEGIN`);
      }
      await setTransactionSetting(
        this.client,
        `statement_timeout`,
        options?.statementTimeoutMilliseconds,
      );
      await setTransactionSetting(
        this.client,
        `transaction_timeout`,
        options?.transactionTimeoutMilliseconds,
      );
      await setTransactionSetting(
        this.client,
        `lock_timeout`,
        options?.lockTimeoutMilliseconds,
      );
      await setTransactionSetting(
        this.client,
        `idle_in_transaction_session_timeout`,
        options?.idleInTransactionSessionTimeoutMilliseconds,
      );
    } catch (ex) {
      this._canRecycleConnection = false;
      throw ex;
    }
  }
  async commitTransaction(): Promise<void> {
    try {
      this._throwPendingIdleError();
      await execute(this.client, `COMMIT`);
    } catch (ex) {
      if (!isRecoverableError(ex)) {
        this._canRecycleConnection = false;
      }

      // Make sure we report a decent stack trace
      const err = Object.assign(
        new Error(isError(ex) ? ex.message : `${ex}`),
        ex,
      );
      throw err;
    }
  }
  async rollbackTransaction(err: Error): Promise<void> {
    try {
      this._throwPendingIdleError();
      await execute(this.client, `ROLLBACK`);
    } catch (ex) {
      this._canRecycleConnection = false;
      throw err;
    }
  }
  async shouldRetryTransactionFailure(
    transactionOptions: TransactionOptions | undefined,
    ex: Error,
    failureCount: number,
  ): Promise<boolean> {
    const retrySerializationFailuresCount = !transactionOptions
      ? 0
      : transactionOptions.retrySerializationFailures === true
        ? 10
        : typeof transactionOptions.retrySerializationFailures === 'number'
          ? transactionOptions.retrySerializationFailures
          : 0;
    if (isSQLError(ex) && ex.code === SQLErrorCode.SERIALIZATION_FAILURE) {
      if (retrySerializationFailuresCount > failureCount) {
        await new Promise((resolve) =>
          setTimeout(
            resolve,
            Math.max(10, Math.floor(Math.random() * 100 * failureCount)),
          ),
        );
        return true;
      }
    }
    return false;
  }

  async createSavepoint(savepointName: string): Promise<void> {
    try {
      this._throwPendingIdleError();
      await execute(this.client, `SAVEPOINT ${savepointName}`);
    } catch (ex) {
      this._canRecycleConnection = false;
      throw ex;
    }
  }
  async releaseSavepoint(savepointName: string): Promise<void> {
    try {
      this._throwPendingIdleError();
      await execute(this.client, `RELEASE SAVEPOINT ${savepointName}`);
    } catch (ex) {
      this._canRecycleConnection = false;
      throw ex;
    }
  }
  async rollbackToSavepoint(savepointName: string): Promise<void> {
    try {
      this._throwPendingIdleError();
      await execute(this.client, `ROLLBACK TO SAVEPOINT ${savepointName}`);
    } catch (ex) {
      this._canRecycleConnection = false;
      throw ex;
    }
  }

  private async _executeQuery(rawQuery: SQLQuery): Promise<any[]> {
    try {
      this._throwPendingIdleError();
      const query = this._handlers.prepareQuery
        ? this._handlers.prepareQuery(rawQuery)
        : rawQuery;
      const q = query.format(pgFormat);
      if (this._handlers.onQueryStart) {
        enforceUndefined(this._handlers.onQueryStart(query, q));
      }

      const results = await executeQueryInternal(
        this.client,
        query,
        q,
        this._handlers,
      );

      if (this._handlers.onQueryResults) {
        enforceUndefined(this._handlers.onQueryResults(query, q, results.rows));
      }
      return results.rows;
    } catch (ex) {
      if (!isRecoverableError(ex)) {
        this._canRecycleConnection = false;
      }
      throw ex;
    }
  }
  async executeAndReturnAll(queries: SQLQuery[]): Promise<any[][]> {
    const results = new Array(queries.length);
    for (let i = 0; i < queries.length; i++) {
      results[i] = await this._executeQuery(queries[i]);
    }
    return results;
  }
  async executeAndReturnLast(queries: SQLQuery[]): Promise<any[]> {
    if (queries.length === 0) {
      return [];
    }
    for (let i = 0; i < queries.length - 1; i++) {
      await this._executeQuery(queries[i]);
    }
    return await this._executeQuery(queries[queries.length - 1]);
  }

  queryStream(
    query: SQLQuery,
    onClose: (canReuse: boolean) => void,
    {
      batchSize = DEFAULT_BATCH_SIZE,
      emitBatches = false,
    }: QueryStreamOptions = {},
  ): StreamSource {
    if (this._idleError) {
      const err = this._idleError;
      this._idleError = null;
      onClose(false);
      throw err;
    }
    const q = query.format(pgFormat);
    const cursor = new Cursor(q.text, q.values);

    let isPulling = false;
    let isClosed = false;
    let controller: ReadableStreamDefaultController<any>;
    const onPull = (err: Error | null, rows: any[]) => {
      if (isClosed) return;
      if (err) {
        isClosed = true;
        onClose(false);
        controller.error(err);
        return;
      }
      if (!rows.length) {
        isClosed = true;
        onClose(true);
        controller.close();
      } else if (emitBatches) {
        controller.enqueue(rows);
      } else {
        for (const row of rows) {
          controller.enqueue(row);
        }
      }
      isPulling = false;
    };
    return {
      start: async (c) => {
        controller = c;
        // This does not actually return a promise when given a cursor
        void this.client.query(cursor);
      },
      pull() {
        if (isPulling) return;
        isPulling = true;
        cursor.read(batchSize, onPull);
      },
      cancel: async () => {
        if (isClosed) return;
        isClosed = true;
        onClose(false);
        cursor.close(() => {
          // ignore any error here
        });
      },
    };
  }
}

async function setTransactionSetting(
  client: PgClient,
  name: string,
  value: number | undefined,
) {
  if (value !== undefined) {
    // is_local=TRUE ensures setting only applies to current transaction
    await execute(client, {
      text: `SELECT set_config($1, $2, TRUE);`,
      values: [name, value.toString()],
    });
  }
}
async function execute(client: PgClient, query: unknown): Promise<void> {
  try {
    await client.query(query);
  } catch (ex: any) {
    throw Object.assign(new Error(ex.message), ex);
  }
}
async function executeQueryInternal(
  client: PgClient,
  query: SQLQuery,
  q: {readonly text: string; readonly values: readonly unknown[]},
  handlers: EventHandlers,
): Promise<QueryResult> {
  try {
    const result = (await client.query(q)) as QueryResult | QueryResult[];
    if (Array.isArray(result)) {
      return result[result.length - 1];
    } else {
      return result;
    }
  } catch (ex) {
    handleError(ex, query, q, handlers);
  }
}

function handleError(
  ex: unknown,
  query: SQLQuery,
  q: {readonly text: string; readonly values: readonly unknown[]},
  handlers: EventHandlers,
): never {
  let err;
  if (isSQLError(ex) && ex.position) {
    // position in the error message is 1-based, code-frame columns and string indexes are 0-based
    const position = parseInt(ex.position, 10) - 1;
    const match =
      /syntax error at or near \"([^\"\n]+)\"/.exec(ex.message) ||
      /relation \"([^\"\n]+)\" does not exist/.exec(ex.message);
    let column = 0;
    let line = 1;
    for (let i = 0; i < position; i++) {
      if (q.text[i] === '\n') {
        line++;
        column = 0;
      } else {
        column++;
      }
    }

    const start = {line, column};
    let end: undefined | {line: number; column: number};
    if (match) {
      end = {line, column: column + match[1].length};
    }

    err = Object.assign(
      new Error(`${ex.message}\n\n${codeFrameColumns(q.text, {start, end})}\n`),
      ex,
    );
  } else {
    err = Object.assign(new Error(isError(ex) ? ex.message : `${ex}`), ex);
  }
  if (handlers.onQueryError) {
    enforceUndefined(handlers.onQueryError(query, q, err));
  }
  throw err;
}

function isError(ex: unknown): ex is {message: string} {
  return (
    typeof ex === 'object' &&
    ex !== null &&
    'message' in ex &&
    typeof (ex as any).message === 'string'
  );
}

function enforceUndefined(value: void) {
  if (value !== undefined) {
    throw new Error(
      `Your event handlers must return "undefined". This is to allow for the possibility of event handlers being used as hooks with more advanced functionality in the future.`,
    );
  }
}
