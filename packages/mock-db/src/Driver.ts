/* oxlint-disable typescript/no-confusing-void-expression */

import {FormatConfig, FormattedQuery, SqlQuery} from '@databases/sql/web';
import {Driver, StreamSource} from '@databases/shared';
import TransactionOptions from './types/TransactionOptions';
import EventHandlers from './types/EventHandlers';
import QueryStreamOptions from './types/QueryStreamOptions';

const mockFormat: FormatConfig = {
  escapeIdentifier: (str) => {
    if (!/^[a-z0-9_]+$/.test(str)) {
      throw new Error(
        `The mock db only supports letters, numbers and "_" in identifiers.`,
      );
    }
    return str;
  },
  formatValue: (value) => ({placeholder: `?`, value}),
};

interface MockDatabase {
  exec(str: string, params: readonly unknown[]): any[];
}

export default class MockDbDriver implements Driver<
  TransactionOptions,
  QueryStreamOptions
> {
  public readonly acquireLockTimeoutMilliseconds: number;
  public readonly client: MockDatabase;
  private readonly _handlers: EventHandlers;
  constructor(
    client: MockDatabase,
    handlers: EventHandlers,
    acquireLockTimeoutMilliseconds: number,
  ) {
    this.acquireLockTimeoutMilliseconds = acquireLockTimeoutMilliseconds;
    this.client = client;
    this._handlers = handlers;
  }

  async dispose(): Promise<void> {
    // no-op
  }

  async canRecycleConnectionAfterError(_err: Error): Promise<boolean> {
    return true;
  }

  async beginTransaction(_options?: TransactionOptions): Promise<void> {
    await execute(this.client, `BEGIN TRANSACTION`);
  }
  async commitTransaction(): Promise<void> {
    await execute(this.client, `COMMIT TRANSACTION`);
  }
  async rollbackTransaction(): Promise<void> {
    await execute(this.client, `ROLLBACK TRANSACTION`);
  }
  async shouldRetryTransactionFailure(
    _transactionOptions: TransactionOptions | undefined,
    _ex: Error,
    _failureCount: number,
  ): Promise<boolean> {
    return false;
  }

  async createSavepoint(_savepointName: string): Promise<void> {
    throw new Error(`Savepoints are not supported by mock-db`);
  }
  async releaseSavepoint(_savepointName: string): Promise<void> {
    throw new Error(`Savepoints are not supported by mock-db`);
  }
  async rollbackToSavepoint(_savepointName: string): Promise<void> {
    throw new Error(`Savepoints are not supported by mock-db`);
  }

  async query(rawQuery: SqlQuery): Promise<any[]> {
    const query = this._handlers.prepareQuery
      ? this._handlers.prepareQuery(rawQuery)
      : rawQuery;
    const q = query.format(mockFormat);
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
      enforceUndefined(this._handlers.onQueryResults(query, q, results));
    }
    return results;
  }
  queryStream(
    _query: SqlQuery,
    onClose: (canReuse: boolean) => void,
    _options: QueryStreamOptions = {},
  ): StreamSource {
    onClose(true);
    throw new Error(`Not implemented by mock-db`);
  }
}

async function execute(client: MockDatabase, query: string): Promise<void> {
  try {
    client.exec(query, []);
  } catch (ex: any) {
    throw Object.assign(new Error(ex.message), ex);
  }
}
async function executeQueryInternal(
  client: MockDatabase,
  query: SqlQuery,
  q: FormattedQuery,
  handlers: EventHandlers,
): Promise<any[]> {
  try {
    const result = client.exec(q.text, q.values);
    return result;
  } catch (ex) {
    return handleError(ex, query, q, handlers);
  }
}

function handleError(
  ex: unknown,
  query: SqlQuery,
  q: FormattedQuery,
  handlers: EventHandlers,
): never {
  const err = Object.assign(
    new Error(isError(ex) ? ex.message : String(ex)),
    ex,
  );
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
