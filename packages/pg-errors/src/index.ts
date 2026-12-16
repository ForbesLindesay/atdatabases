import SQLError from './SQLError';
import SQLErrorCode, {SQLErrorCodeName} from './SQLErrorCode';

export {type SQLError, SQLErrorCode};

const ReverseLookup = new Map<string, SQLErrorCodeName>(
  // @ts-expect-error
  Object.entries(SQLErrorCode).map(([a, b]) => [b, a]),
);

export function isSQLError(error: any): error is SQLError {
  return (
    error &&
    typeof error === 'object' &&
    ReverseLookup.has((error as SQLError).code)
  );
}

export function getSQLErrorCodeName(code: SQLErrorCode): SQLErrorCodeName;
export function getSQLErrorCodeName(code: string): SQLErrorCodeName | undefined;
export function getSQLErrorCodeName(
  code: string,
): SQLErrorCodeName | undefined {
  return ReverseLookup.get(code);
}
