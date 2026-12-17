import sql, {SqlQuery} from '@databases/sql';
import BigQueryStreamOptions from './BigQueryStreamOptions';

export default interface Queryable {
  readonly sql: typeof sql;
  query<T>(query: SqlQuery<T>): Promise<T[]>;
  queryStream<T>(
    query: SqlQuery<T>,
    options: BigQueryStreamOptions & {readonly emitBatches: true},
  ): ReadableStream<T[]>;
  queryStream<T>(
    query: SqlQuery<T>,
    options?: BigQueryStreamOptions,
  ): ReadableStream<T>;
}
