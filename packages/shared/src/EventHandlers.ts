import type {FormattedQuery, SqlQuery} from '@databases/sql';

export default interface EventHandlers {
  onQueryStart?: (query: SqlQuery, formattedQuery: FormattedQuery) => void;
  onQueryResults?: (
    query: SqlQuery,
    formattedQuery: FormattedQuery,
    results: unknown[],
  ) => void;
  onQueryError?: (
    query: SqlQuery,
    formattedQuery: FormattedQuery,
    error: Error,
  ) => void;
}
