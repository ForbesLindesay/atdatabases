import {FormattedQuery, SqlQuery} from '@databases/sql/web';

export default interface EventHandlers {
  prepareQuery?: (query: SqlQuery) => SqlQuery;
  onConnectionOpened?: () => void;
  onConnectionClosed?: () => void;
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
