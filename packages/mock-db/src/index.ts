import {QueryableType} from '@databases/shared';
import sql, {isSqlQuery, SQL, SQLQuery} from '@databases/sql/web';
import ConnectionPoolImplementation from './ConnectionPool';
import Queryable, {
  Connection,
  ConnectionPool,
  isConnection,
  isConnectionPool,
  isTransaction,
  Transaction,
} from './types/Queryable';
import MockDbOptions from './types/MockDbOptions';

export type {
  SQL,
  SQLQuery,
  Queryable,
  QueryableType,
  Transaction,
  Connection,
  ConnectionPool,
  MockDbOptions,
};
export {sql, isSqlQuery, isTransaction, isConnection, isConnectionPool};

export default function createConnectionPool(
  config: string | (Partial<MockDbOptions> & {dbName: string}),
): ConnectionPool {
  const options: MockDbOptions =
    typeof config === 'string'
      ? {
          acquireLockTimeoutMilliseconds: 5_000,
          dbName: config,
          handlers: {},
        }
      : {
          acquireLockTimeoutMilliseconds:
            config.acquireLockTimeoutMilliseconds ?? 5_000,
          dbName: config.dbName,
          handlers: config.handlers ?? {},
        };
  return new ConnectionPoolImplementation(options);
}
