import createConnectionPool, {
  ConnectionPool,
  PoolOptions,
} from '@databases/connection-pool';
import splitSqlQuery from '@databases/split-sql-query';
import {assertSqlQuery, type SqlQuery} from '@databases/sql';
import Factory, {Disposable, TransactionFactory} from './Factory';
import Driver from './Driver';
import {queryInternal, taskInternal, txInternal} from './utils';
import StreamSource from './types/StreamSource';
import {QueryStreamOptions} from './types/QueryStreamOptions';
import {MultipleResultsFoundError, NoResultFoundError} from './errors';

type TransactionOptions<TDriver extends Driver<any, any>> =
  TDriver extends Driver<infer TTransactionOptions, any>
    ? TTransactionOptions
    : unknown;

const returnFalse = () => false;

export type {PoolOptions};
export default class BaseConnectionPool<
  TConnection extends Disposable,
  TTransaction extends Disposable,
  TDriver extends Driver<any, any>,
> {
  public readonly type = 'CONNECTION_POOL';

  protected readonly _pool: ConnectionPool<TDriver>;
  private readonly _factories: Factory<TDriver, TConnection, TTransaction>;
  private _disposed: boolean = false;
  constructor(
    options: PoolOptions<TDriver>,
    factories: Factory<TDriver, TConnection, TTransaction>,
  ) {
    this._pool = createConnectionPool<TDriver>(options);
    this._factories = factories;
  }

  protected async _withDriverFromPool<TArgs extends any[], TResult>(
    fn: (driver: TDriver, ...args: TArgs) => Promise<TResult>,
    ...args: TArgs
  ): Promise<TResult> {
    let releasing = false;
    const driver = await this._pool.getConnection();
    try {
      const result = await fn(driver.connection, ...args);
      releasing = true;
      driver.release();
      return result;
    } catch (ex: any) {
      if (releasing) {
        throw ex;
      }
      if (
        await driver.connection
          .canRecycleConnectionAfterError(ex)
          .catch(returnFalse)
      ) {
        driver.release();
      } else {
        driver.dispose();
      }
      throw ex;
    }
  }

  protected _throwIfDisposed(): void {
    if (this._disposed) {
      throw new Error(
        'You cannot run any operations on a ConnectionPool after it has been disposed.',
      );
    }
  }

  async task<T>(fn: (connection: TConnection) => Promise<T>): Promise<T> {
    this._throwIfDisposed();
    return this._withDriverFromPool(taskInternal, this._factories, fn);
  }

  async tx<TResult>(
    fn: (connection: TTransaction) => Promise<TResult>,
    options?: TransactionOptions<TDriver>,
  ): Promise<TResult> {
    this._throwIfDisposed();
    const postCommitSteps: (() => Promise<void>)[] = [];
    const result = await this._withDriverFromPool<
      [
        TransactionFactory<TDriver, TTransaction>,
        (connection: TTransaction) => Promise<TResult>,
        TransactionOptions<TDriver> | undefined,
        (fn: () => Promise<void>) => void,
      ],
      TResult
    >(txInternal, this._factories, fn, options, (fn) => {
      postCommitSteps.push(fn);
    });
    for (const step of postCommitSteps) {
      await step();
    }
    return result;
  }

  async query<T>(query: SqlQuery<T>): Promise<T[]> {
    assertSqlQuery(query);
    this._throwIfDisposed();
    if (query.isEmpty) return [];

    return this._withDriverFromPool(queryInternal, splitSqlQuery(query));
  }
  async queryOne<T>(query: SqlQuery<T>): Promise<T | undefined> {
    assertSqlQuery(query);
    this._throwIfDisposed();
    if (query.isEmpty) return undefined;
    const results = await this._withDriverFromPool(
      queryInternal,
      splitSqlQuery(query),
    );
    if (!results.length) return undefined;
    if (results.length > 1) throw new MultipleResultsFoundError(query);
    return results[0];
  }
  async queryOneRequired<T>(query: SqlQuery<T>): Promise<T> {
    const result = await this.queryOne(query);
    if (result === undefined) throw new NoResultFoundError(query);
    return result;
  }

  async addPostCommitStep(fn: () => Promise<void>): Promise<void> {
    await fn();
  }

  queryStream<T>(
    query: SqlQuery<T>,
    options?: QueryStreamOptions<TDriver>,
  ): ReadableStream<T> {
    assertSqlQuery(query);
    this._throwIfDisposed();

    let source: StreamSource;
    return new ReadableStream(
      {
        start: async (controller) => {
          const poolRecord = await this._pool.getConnection();
          source = poolRecord.connection.queryStream(
            query,
            (canReuse) =>
              canReuse ? poolRecord.release() : poolRecord.dispose(),
            options,
          );
          return source.start(controller);
        },
        pull(controller) {
          return source.pull(controller);
        },
        cancel() {
          return source.cancel();
        },
      },
      {highWaterMark: this._factories.getStreamHighWaterMark(options)},
    );
  }

  async dispose(): Promise<void> {
    this._disposed = true;
    await this._pool.drain();
  }
}
