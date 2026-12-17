const NO_RESULT_FOUND = `NO_RESULT_FOUND`;
export class NoResultFoundError extends Error {
  public readonly tableName: string;
  public readonly code: 'NO_RESULT_FOUND' = NO_RESULT_FOUND;
  constructor(tableName: string) {
    super(`No results matched this query on ${tableName}.`);
    this.name = 'NoResultFoundError';
    this.tableName = tableName;
  }
}
export function isNoResultFoundError(err: unknown): err is NoResultFoundError {
  return err instanceof NoResultFoundError;
}

const MULTIPLE_RESULTS_FOUND = `MULTIPLE_RESULTS_FOUND`;
export class MultipleResultsFoundError extends Error {
  public readonly tableName: string;
  public readonly code: 'MULTIPLE_RESULTS_FOUND' = MULTIPLE_RESULTS_FOUND;
  constructor(tableName: string) {
    super(
      `More than one row matched this query on ${tableName} but we only expected one.`,
    );
    this.name = 'MultipleResultsFoundError';
    this.tableName = tableName;
  }
}
export function isMultipleResultsFoundError(
  err: unknown,
): err is MultipleResultsFoundError {
  return err instanceof MultipleResultsFoundError;
}
