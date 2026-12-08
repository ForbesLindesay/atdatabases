import {
  websql,
  Database,
  sql,
  SQLQuery,
  isSqlQuery,
} from '@databases/websql-core';

const openDatabase: websql.OpenDatabase = require('expo-sqlite').openDatabase;

export type {Database, SQLQuery};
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
          resolve(database);
        },
      );
    }),
  );
}
