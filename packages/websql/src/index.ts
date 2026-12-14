import {
  websql,
  Database,
  sql,
  SQLQuery,
  Transaction,
  isSqlQuery,
} from '@databases/websql-core';
// @ts-expect-error
import openDatabase from 'websql';

export type {Database, SQLQuery, Transaction};
export {sql, isSqlQuery};
export const IN_MEMORY = ':memory:';
export interface Options {
  version?: string;
  displayName?: string;
  estimatedSize?: number;
}
export default function connect(
  name: string = IN_MEMORY,
  options: Options = {},
): Database {
  return new Database(
    new Promise((resolve) => {
      openDatabase(
        name,
        options.version,
        options.displayName,
        options.estimatedSize,
        (database: websql.WebSqlDatabase) => {
          resolve(database);
        },
      );
    }),
  );
}
