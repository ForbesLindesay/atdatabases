import {
  Connection,
  pgFormat,
  Queryable,
  QueryStreamOptions,
  sql,
  SqlApi,
  SqlQuery,
  Transaction,
  TransactionOptions,
} from '@databases/pg';

export default class Cluster implements Queryable {
  public readonly type = 'CLUSTER';
  public readonly sql: SqlApi = sql;

  private readonly _primary: Queryable;
  private readonly _replicas: Queryable[];

  constructor(primary: Queryable, replicas: Queryable[]) {
    if (!replicas.length) {
      throw new Error(
        'You must provide at least one replica when using pg-cluster',
      );
    }
    this._primary = primary;
    this._replicas = replicas;
  }

  private _getReplica(): Queryable {
    return this._replicas[Math.floor(Math.random() * this._replicas.length)];
  }

  async query<T>(query: SqlQuery<T>): Promise<T[]> {
    if (isQueryWriteable(query)) {
      return this._primary.query(query);
    } else {
      return this._getReplica().query(query);
    }
  }
  async queryOne<T>(query: SqlQuery<T>): Promise<T | undefined> {
    if (isQueryWriteable(query)) {
      return this._primary.queryOne(query);
    } else {
      return this._getReplica().queryOne(query);
    }
  }
  async queryOneRequired<T>(query: SqlQuery<T>): Promise<T> {
    if (isQueryWriteable(query)) {
      return this._primary.queryOneRequired(query);
    } else {
      return this._getReplica().queryOneRequired(query);
    }
  }

  queryStream<T>(
    query: SqlQuery<T>,
    options?: QueryStreamOptions,
  ): ReadableStream<T> {
    if (isQueryWriteable(query)) {
      return this._primary.queryStream(query, options);
    } else {
      return this._getReplica().queryStream(query, options);
    }
  }

  async task<T>(
    fn: (connection: Connection | Transaction) => Promise<T>,
  ): Promise<T> {
    return this._primary.task(fn);
  }

  async tx<T>(
    fn: (connection: Transaction) => Promise<T>,
    options?: TransactionOptions,
  ): Promise<T> {
    if (options?.readOnly) {
      return this._getReplica().tx(fn, options);
    } else {
      return this._primary.tx(fn, options);
    }
  }

  async addPostCommitStep(fn: () => Promise<void>): Promise<void> {
    await fn();
  }
}

const WRITEABLE_REGEX =
  /\b(alter|create|delete|drop|insert|reindex|truncate|update|vacuum)\b/i;

function isQueryWriteable(query: SqlQuery): boolean {
  const formatted = query.format(pgFormat);
  return WRITEABLE_REGEX.test(formatted.text);
}
