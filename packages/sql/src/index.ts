import {readFileSync} from 'fs';
import sqlBase, {
  assertSqlQuery,
  SQL as SQLBase,
  SQLQuery,
  SQLItem,
  SQLItemType,
  FormatConfig,
  isSqlQuery,
} from './web';

export type {SQLItem, FormatConfig};
export {assertSqlQuery, isSqlQuery, SQLItemType, SQLQuery};
export interface SQL extends SQLBase {
  file(filename: string): SQLQuery;
}

// Create the SQL interface we export.
const sql: SQL = Object.assign(sqlBase, {
  file: (filename: string) =>
    sqlBase.__dangerous__rawValue(readFileSync(filename, 'utf8')),
});

export default sql;
