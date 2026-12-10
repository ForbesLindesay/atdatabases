import {type SQL, type SQLQuery} from '@databases/sql';
import BigQueryStreamOptions from './BigQueryStreamOptions';

export default interface Queryable {
  readonly sql: SQL;
  query<T>(query: SQLQuery<T>): Promise<T[]>;
  queryStream(
    query: SQLQuery,
    options: BigQueryStreamOptions & {readonly emitBatches: true},
  ): ReadableStream<any[]>;
  queryStream(
    query: SQLQuery,
    options?: BigQueryStreamOptions,
  ): ReadableStream<any>;
}
