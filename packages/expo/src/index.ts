import {
  websql,
  Database,
  sql,
  SQLQuery,
  isSqlQuery,
  Transaction,
} from '@databases/websql-core';
import {openDatabase} from 'expo-sqlite';

export type {Database, SQLQuery, Transaction};
export {sql, isSqlQuery};

export default function connect(name: string): Database {
  return new Database(
    new Promise((resolve) => {
      openDatabase(
        name,
        undefined as any,
        undefined as any,
        undefined as any,
        (database) => {
          resolve(database as any as websql.WebSqlDatabase);
        },
      );
    }),
  );
}
