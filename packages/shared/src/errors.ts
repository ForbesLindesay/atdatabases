import {SqlQuery} from '@databases/sql';

export class NoResultFoundError extends Error {
  public readonly code = `NO_RESULT_FOUND`;
  public readonly tableName: string | undefined;
  public readonly query: SqlQuery;
  constructor(query: SqlQuery) {
    super(
      `No results matched this query${query.tableName ? ` on ${query.tableName}` : ``}.`,
    );
    this.name = 'NoResultFoundError';
    this.tableName = query.tableName;
    this.query = query;
  }
}

export class MultipleResultsFoundError extends Error {
  public readonly code = `MULTIPLE_RESULTS_FOUND`;
  public readonly tableName: string | undefined;
  public readonly query: SqlQuery;
  constructor(query: SqlQuery) {
    super(
      `More than one row matched this query${query.tableName ? ` on ${query.tableName}` : ``} but we only expected one.`,
    );
    this.name = 'MultipleResultsFoundError';
    this.tableName = query.tableName;
    this.query = query;
  }
}
