/**
 * The default level is "READ_COMMITTED". "READ_COMMITTED" and "READ_UNCOMMITTED"
 * are equivalent in postgres.
 *
 * For more information, see: https://www.postgresql.org/docs/9.6/transaction-iso.html
 */
type IsolationLevel =
  | 'READ_UNCOMMITTED'
  | 'READ_COMMITTED'
  | 'REPEATABLE_READ'
  | 'SERIALIZABLE';

export default IsolationLevel;

export function isolationLevelToString(level: IsolationLevel): string {
  switch (level) {
    case 'READ_UNCOMMITTED':
      return 'ISOLATION LEVEL READ UNCOMMITTED';
    case 'READ_COMMITTED':
      return 'ISOLATION LEVEL READ COMMITTED';
    case 'REPEATABLE_READ':
      return 'ISOLATION LEVEL REPEATABLE READ';
    case 'SERIALIZABLE':
      return 'ISOLATION LEVEL SERIALIZABLE';
    default:
      level satisfies never;
      throw new Error(`${level} is not a valid isolation level`);
  }
}
