import splitSqlQuery from '@databases/split-sql-query';
import {assertSqlQuery, type SqlQuery} from '@databases/sql';
import {randomUUID} from 'crypto';
import {
  Disposable,
  TransactionFactory,
  TransactionParentContext,
} from './Factory';
import Driver from './Driver';
import {createLock, Lock} from '@databases/lock';
import {executeAndReturnLast, queryStreamInternal} from './utils';
import {QueryStreamOptions} from './types/QueryStreamOptions';
import {MultipleResultsFoundError, NoResultFoundError} from './errors';

export default class BaseTransaction<
  TTransaction extends Disposable,
  TDriver extends Driver<any, any>,
> {
  public readonly type = 'TRANSACTION';

  protected readonly _lock: Lock;

  private _disposed: undefined | Promise<void>;
  protected _throwIfDisposed(): void {
    if (this._disposed) {
      throw new Error(
        'You cannot run any operations on a Transaction after it has been committed or rolled back.',
      );
    }
  }

  protected readonly _driver: TDriver;
  private readonly _factories: TransactionFactory<TDriver, TTransaction>;
  private readonly _parentContext: TransactionParentContext;
  constructor(
    driver: TDriver,
    factories: TransactionFactory<TDriver, TTransaction>,
    parentContext: TransactionParentContext,
  ) {
    this._driver = driver;
    this._factories = factories;
    this._lock = createLock(driver.acquireLockTimeoutMilliseconds);
    this._parentContext = parentContext;
  }

  async task<T>(fn: (connection: this) => Promise<T>): Promise<T> {
    this._throwIfDisposed();
    return await fn(this);
  }
  async tx<T>(fn: (connection: TTransaction) => Promise<T>): Promise<T> {
    this._throwIfDisposed();
    await this._lock.acquireLock();
    try {
      const savepointName = 's' + randomUUID().replaceAll('-', '');
      await this._driver.createSavepoint(savepointName);
      const subTransaction = this._factories.createTransaction(
        this._driver,
        this._parentContext,
      );
      try {
        const result = await fn(subTransaction);
        await subTransaction.dispose();
        await this._driver.releaseSavepoint(savepointName);
        return result;
      } catch (ex) {
        await subTransaction.dispose();
        await this._driver.rollbackToSavepoint(savepointName);
        throw ex;
      }
    } finally {
      this._lock.releaseLock();
    }
  }

  async query<T>(query: SqlQuery<T>): Promise<T[]> {
    assertSqlQuery(query);
    this._throwIfDisposed();
    if (query.isEmpty) return [];
    await this._lock.acquireLock();
    try {
      return await executeAndReturnLast(this._driver, splitSqlQuery(query));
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
      const results = await executeAndReturnLast(
        this._driver,
        splitSqlQuery(query),
      );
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
    this._parentContext.addPostCommitStep(fn);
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
