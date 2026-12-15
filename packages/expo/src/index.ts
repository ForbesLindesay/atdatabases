import {
  Database,
  isSqlQuery,
  sql,
  SQLQuery,
  Transaction,
  websql,
} from '@databases/websql-core';
import {openDatabase} from 'expo-sqlite';

export type {Database, SQLQuery, Transaction};
export {sql, isSqlQuery};

export default function connect(name: string): Database {
  return new Database(
    new Promise((resolve) => {
      openDatabase(name, undefined, undefined, undefined, (database) => {
        resolve(database as any as websql.WebSqlDatabase);
      });
    }),
  );
}
