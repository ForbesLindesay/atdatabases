import Database, {isSqlQuery, sql, SqlQuery, Transaction} from './Database';
import * as websql from './websql-types';

export type {SqlQuery};
export {Database, websql, sql, isSqlQuery, Transaction};
