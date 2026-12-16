import {readFileSync} from 'fs';
import sqlBase, {
  assertSqlQuery,
  SQL as SQLBase,
  SQLQuery,
  SQLItem,
  SQLItemType,
  type FormatConfig,
  isSqlQuery,
  SQL as SQLBase,
  SQLItem,
  SQLItemType,
  SQLQuery,
} from './web';

export type {SQLItem, FormatConfig};
export {assertSqlQuery, SQLQuery, isSqlQuery, SQLItemType};
export interface SQL extends SQLBase {
  file(filename: string): SQLQuery;
}

// Create the SQL interface we export.
const sql: SQL = Object.assign(sqlBase, {
  file: (filename: string) =>
    sqlBase.__dangerous__rawValue(readFileSync(filename, 'utf8')),
});

export default sql;
