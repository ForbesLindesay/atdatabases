import sqlite from 'sqlite3';
import {escapeSQLiteIdentifier} from '@databases/escape-identifier';
import sql, {SQLQuery, isSqlQuery, FormatConfig} from '@databases/sql';
import Mutex from './Mutex';

export type {SQLQuery};
export {sql, isSqlQuery};

const sqliteFormat: FormatConfig = {
  escapeIdentifier: (str) => escapeSQLiteIdentifier(str),
  formatValue: (value) => ({placeholder: '?', value}),
};

export enum DatabaseConnectionMode {
  ReadOnly = 'READ',
  ReadWrite = 'READ_WRITE',
  ReadWriteCreate = 'READ_WRITE_CREATE',
  ReadCreate = 'READ_CREATE',
  Create = 'CREATE',
}
function modeToSqLite(mode: DatabaseConnectionMode): number {
  switch (mode) {
    case DatabaseConnectionMode.ReadOnly:
      return sqlite.OPEN_READONLY;
    case DatabaseConnectionMode.ReadWrite:
      return sqlite.OPEN_READWRITE;
    case DatabaseConnectionMode.ReadWriteCreate:
      // tslint:disable-next-line:no-bitwise
      return sqlite.OPEN_READWRITE | sqlite.OPEN_CREATE;
    case DatabaseConnectionMode.ReadCreate:
      // tslint:disable-next-line:no-bitwise
      return sqlite.OPEN_READONLY | sqlite.OPEN_CREATE;
    case DatabaseConnectionMode.Create:
      return sqlite.OPEN_CREATE;
    default:
      mode satisfies never;
      throw new Error(`Invalid mode ${mode}`);
  }
}

export interface DatabaseConnectionOptions {
  /**
   * Sets the busy timeout. Must be a postive integer if provided.
   *
   * @see https://www.sqlite.org/c3ref/busy_timeout.html
   */
  busyTimeout?: number;
  /**
   * Defaults to DatabaseConnectionMode.ReadWriteCreate
   */
  mode?: DatabaseConnectionMode;
  /**
   * Enable long stack traces for debugging. This is global
   * and cannot be disabled once enabled.
   */
  verbose?: boolean;
}

export interface DatabaseTransaction {
  query(query: SQLQuery): Promise<any[]>;
  queryStream(query: SQLQuery): ReadableStream<any>;
}
export interface DatabaseConnection extends DatabaseTransaction {
  tx<T>(fn: (db: DatabaseTransaction) => Promise<T>): Promise<T>;
  dispose(): Promise<void>;
}
class DatabaseTransactionImplementation implements DatabaseTransaction {
  private readonly _database: sqlite.Database;
  constructor(database: sqlite.Database) {
    this._database = database;
  }
  async query(query: SQLQuery) {
    if (!isSqlQuery(query)) {
      throw new Error('Expected query to be an SQLQuery');
    }
    return runQuery(query, this._database, async (fn) => fn());
  }
  queryStream(query: SQLQuery): ReadableStream<any> {
    if (!isSqlQuery(query)) {
      throw new Error('Expected query to be an SQLQuery');
    }
    return runQueryStream(query, this._database, async (fn) => fn());
  }
}

export const IN_MEMORY = ':memory:';
class DatabaseConnectionImplementation implements DatabaseConnection {
  private readonly _database: sqlite.Database;
  private readonly _mutex = new Mutex();
  constructor(filename: string, options: DatabaseConnectionOptions = {}) {
    this._database = new sqlite.Database(
      filename,
      options.mode ? modeToSqLite(options.mode) : undefined,
    );
    if (options.verbose) {
      sqlite.verbose();
    }
    if (options.busyTimeout !== undefined) {
      this._database.configure('busyTimeout', options.busyTimeout);
    }
  }
  async query(query: SQLQuery) {
    if (!isSqlQuery(query)) {
      throw new Error('Expected query to be an SQLQuery');
    }
    return runQuery(query, this._database, async (fn) =>
      this._mutex.readLock(fn),
    );
  }
  queryStream(query: SQLQuery): ReadableStream<any> {
    if (!isSqlQuery(query)) {
      throw new Error('Expected query to be an SQLQuery');
    }
    return runQueryStream(query, this._database, async (fn) =>
      this._mutex.readLock(fn),
    );
  }

  async tx<T>(fn: (db: DatabaseTransaction) => Promise<T>): Promise<T> {
    return this._mutex.writeLock(async () => {
      await new Promise<void>((resolve, reject) => {
        this._database.run('BEGIN', (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
      try {
        const result = await fn(
          new DatabaseTransactionImplementation(this._database),
        );
        await new Promise<void>((resolve, reject) => {
          this._database.run('COMMIT', (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        return result;
      } catch (ex) {
        await new Promise<void>((resolve, reject) => {
          this._database.run('ROLLBACK', (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        throw ex;
      }
    });
  }

  async dispose() {
    await new Promise<void>((resolve, reject) => {
      this._database.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
}

export default function connect(
  filename: string = IN_MEMORY,
  options: DatabaseConnectionOptions = {},
): DatabaseConnection {
  return new DatabaseConnectionImplementation(filename, options);
}

async function runQuery(
  query: SQLQuery,
  database: sqlite.Database,
  lock: <T>(fn: () => Promise<T>) => Promise<T>,
) {
  const {text, values} = query.format(sqliteFormat);
  return lock(async () => {
    return await new Promise<any[]>((resolve, reject) => {
      database.all(text, values, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  });
}

function runQueryStream(
  query: SQLQuery,
  database: sqlite.Database,
  lock: <T>(fn: () => Promise<T>) => Promise<T>,
): ReadableStream<any> {
  const {text, values} = query.format(sqliteFormat);
  let isClosed = false;
  let isCancelled = false;
  return new ReadableStream({
    start(controller) {
      lock(async () => {
        await new Promise<void>((releaseMutex) => {
          database.each(
            text,
            values,
            (err, row) => {
              if (isClosed) return;
              if (err) {
                isClosed = true;
                releaseMutex();
                if (!isCancelled) controller.error(err);
              } else {
                if (!isCancelled) controller.enqueue(row);
              }
            },
            (err) => {
              if (isClosed) return;
              isClosed = true;
              releaseMutex();
              if (isCancelled) return;
              if (err) controller.error(err);
              else controller.close();
            },
          );
        });
      }).catch((ex) => {
        setImmediate(() => {
          throw ex;
        });
      });
    },
    cancel() {
      isCancelled = true;
    },
  });
}
