import sql, {SQLQuery} from '@databases/sql';
import BigQueryStreamOptions from './BigQueryStreamOptions';

export default interface Queryable {
  readonly sql: typeof sql;
  query(query: SQLQuery): Promise<any[]>;
  query(query: SQLQuery[]): Promise<any[][]>;
  queryStream(
    query: SQLQuery,
    options: BigQueryStreamOptions & {readonly emitBatches: true},
  ): ReadableStream<any[]>;
  queryStream(
    query: SQLQuery,
    options?: BigQueryStreamOptions,
  ): ReadableStream<any>;
}
