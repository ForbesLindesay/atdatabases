import {QueryableType} from '@databases/shared';
import sql, {
  FormattedQuery,
  isSqlQuery,
  SqlApi,
  SqlQuery,
} from '@databases/sql/web';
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
  FormattedQuery,
  SqlApi,
  SqlQuery,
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
