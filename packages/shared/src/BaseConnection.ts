import splitSqlQuery from '@databases/split-sql-query';
import {assertSqlQuery, type SqlQuery} from '@databases/sql';
import {Disposable, TransactionFactory} from './Factory';
import Driver from './Driver';
import {queryInternal, queryStreamInternal, txInternal} from './utils';
import {createLock, Lock} from '@databases/lock';
import {QueryStreamOptions} from './types/QueryStreamOptions';
import {MultipleResultsFoundError, NoResultFoundError} from './errors';

type TransactionOptions<TDriver extends Driver<any, any>> =
  TDriver extends Driver<infer TTransactionOptions, any>
    ? TTransactionOptions
    : unknown;

export default class BaseConnection<
  TTransaction extends Disposable,
  TDriver extends Driver<any, any>,
> {
  public readonly type = 'CONNECTION';

  protected readonly _lock: Lock;

  private _disposed: undefined | Promise<void>;
  protected _throwIfDisposed(): void {
    if (this._disposed) {
      throw new Error(
        'You cannot run any operations on a Connection after it has been returned to the pool.',
      );
    }
  }

  protected readonly _driver: TDriver;
  private readonly _factories: TransactionFactory<TDriver, TTransaction>;
  constructor(
    driver: TDriver,
    factories: TransactionFactory<TDriver, TTransaction>,
  ) {
    this._driver = driver;
    this._factories = factories;
    this._lock = createLock(driver.acquireLockTimeoutMilliseconds);
  }

  async task<T>(fn: (connection: this) => Promise<T>): Promise<T> {
    this._throwIfDisposed();
    return await fn(this);
  }

  async tx<TResult>(
    fn: (connection: TTransaction) => Promise<TResult>,
    options?: TransactionOptions<TDriver>,
  ): Promise<TResult> {
    this._throwIfDisposed();
    const postCommitSteps: (() => Promise<void>)[] = [];
    await this._lock.acquireLock();
    let result: TResult;
    try {
      result = await txInternal(
        this._driver,
        this._factories,
        fn,
        options,
        (fn) => {
          postCommitSteps.push(fn);
        },
      );
    } finally {
      this._lock.releaseLock();
    }
    for (const step of postCommitSteps) {
      await step();
    }
    return result;
  }

  async query<T>(query: SqlQuery<T>): Promise<T[]> {
    assertSqlQuery(query);
    this._throwIfDisposed();
    if (query.isEmpty) return [];
    await this._lock.acquireLock();
    try {
      return await queryInternal(this._driver, splitSqlQuery(query));
    } finally {
      this._lock.releaseLock();
    }
  }
  async queryOne<T>(query: SqlQuery<T>): Promise<T | undefined> {
    assertSqlQuery(query);
    this._throwIfDisposed();
    if (query.isEmpty) return undefined;
    await this._lock.acquireLock();
    try {
      const results = await queryInternal(this._driver, splitSqlQuery(query));
      if (!results.length) return undefined;
      if (results.length > 1) throw new MultipleResultsFoundError(query);
      return results[0];
    } finally {
      this._lock.releaseLock();
    }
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
    return queryStreamInternal(
      this._driver,
      this._factories,
      this._lock,
      query,
      options,
    );
  }

  async dispose(): Promise<void> {
    return (this._disposed ??= this._lock.pool());
  }
}
