import {readFileSync} from 'fs';

import sqlBase, {SqlApi as SqlApiBase} from './api';
import SqlQuery from './SqlQuery';

export {assertSqlQuery, isSqlQuery} from './api';
export {SqlPartType, type SqlPart} from './SqlPart';
export type {default as SqlQuery} from './SqlQuery';
export {
  default as SqlQueryBuilder,
  type SqlQueryBuildResult,
} from './SqlQueryBuilder';
export type {FormattedQuery, FormatConfig} from './types';

export interface SqlApi extends SqlApiBase {
  readonly file: (filename: string) => SqlQuery;
}
const sql: SqlApi = Object.assign(sqlBase, {
  file: (filename: string) =>
    sql.__dangerous__rawValue(readFileSync(filename, `utf8`)),
});
export default sql;
