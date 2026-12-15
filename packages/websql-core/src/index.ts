import Database, {isSqlQuery, sql, SQLQuery, Transaction} from './Database';
import * as websql from './websql-types';

export type {SQLQuery};
export {Database, websql, sql, isSqlQuery, Transaction};
