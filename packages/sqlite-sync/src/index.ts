import {escapeSQLiteIdentifier} from '@databases/escape-identifier';
import sql, {
  assertSqlQuery,
  FormatConfig,
  isSqlQuery,
  SQLQuery,
} from '@databases/sql';
import splitSqlQuery from '@databases/split-sql-query';
import DatabaseConstructor, {
  Database,
  Options as DatabaseOptions,
  Statement,
} from 'better-sqlite3';

export type {SQLQuery};
export {sql, isSqlQuery};

const sqliteFormat: FormatConfig = {
  escapeIdentifier: (str) => escapeSQLiteIdentifier(str),
  formatValue: (value) => ({placeholder: '?', value}),
};

export interface DatabaseTransaction {
  query(query: SQLQuery | SQLQuery[]): any[];
  queryStream(query: SQLQuery): IterableIterator<any>;
}
export interface DatabaseConnection extends DatabaseTransaction {
  tx<T>(fn: (db: DatabaseTransaction) => T): T;
  dispose(): void;
}

class DatabaseTransactionImplementation implements DatabaseTransaction {
  private readonly _database: Database;
  constructor(database: Database) {
    this._database = database;
  }

  query(query: SQLQuery | SQLQuery[]) {
    return runQuery(query, this._database);
  }

  queryStream(query: SQLQuery): IterableIterator<any> {
    return runQueryStream(query, this._database);
  }
}

export const IN_MEMORY = ':memory:';
class DatabaseConnectionImplementation implements DatabaseConnection {
  private readonly _database: Database;
  private readonly _begin: Statement;
  private readonly _commit: Statement;
  private readonly _rollback: Statement;
  constructor(filename: string, options: DatabaseOptions = {}) {
    this._database = new DatabaseConstructor(filename, options);
    this._begin = this._database.prepare('BEGIN');
    this._commit = this._database.prepare('COMMIT');
    this._rollback = this._database.prepare('ROLLBACK');
  }
  query(query: SQLQuery | SQLQuery[]) {
    return runQuery(query, this._database);
  }

  queryStream(query: SQLQuery): IterableIterator<any> {
    return runQueryStream(query, this._database);
  }

  tx<T>(fn: (db: DatabaseTransaction) => T): T {
    this._begin.run();
    try {
      const result = fn(new DatabaseTransactionImplementation(this._database));
      this._commit.run();
      return result;
    } catch (ex) {
      this._rollback.run();
      throw ex;
    }
  }

  dispose() {
    this._database.close();
  }
}

export default function connect(
  filename: string = IN_MEMORY,
  options: DatabaseOptions = {},
): DatabaseConnection {
  return new DatabaseConnectionImplementation(filename, options);
}

function runQuery(query: SQLQuery | SQLQuery[], database: Database) {
  if (Array.isArray(query)) {
    query.forEach(assertSqlQuery);
    return query.map((q) => runOneQuery(q, database));
  }

  assertSqlQuery(query);
  const queries = splitSqlQuery(query);
  const lastQuery = queries.pop()!;
  for (const q of queries) {
    runOneQuery(q, database);
  }
  return runOneQuery(lastQuery, database);
}
function runOneQuery(query: SQLQuery, database: Database): any[] {
  const {text, values} = query.format(sqliteFormat);
  const stm = database.prepare(text);
  try {
    return stm.all(...values);
  } catch (_err) {
    const err = _err as Error;
    // TODO we should be able to catch this before calling all()
    if (err.message.includes('This statement does not return data')) {
      stm.run(...values);
      return [];
    }
    throw err;
  }
}

function* runQueryStream(
  query: SQLQuery,
  database: Database,
): IterableIterator<any> {
  assertSqlQuery(query);
  const {text, values} = query.format(sqliteFormat);
  const stm = database.prepare(text);
  const rows = stm.iterate(...values);
  // oxlint-disable-next-line typescript/no-unnecessary-condition
  for (const row of rows || []) {
    yield row;
  }
}
