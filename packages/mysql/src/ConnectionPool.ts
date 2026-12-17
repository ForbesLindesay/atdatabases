import {BaseConnectionPool, Factory, PoolOptions} from '@databases/shared';
import sql, {SqlApi} from '@databases/sql';
import {createConnection} from 'mysql2/promise';
import Connection from './Connection';
import Transaction from './Transaction';
import {ConnectionPool as IConnectionPool} from './types/Queryable';
import EventHandlers from './types/EventHandlers';
import MySqlDriver from './MySqlDriver';
import {getStreamHighWaterMark} from './types/QueryStreamOptions';

const factories: Factory<MySqlDriver, Connection, Transaction> = {
  createTransaction(driver, transactionParentContext) {
    return new Transaction(driver, factories, transactionParentContext);
  },
  createConnection(driver) {
    return new Connection(driver, factories);
  },
  getStreamHighWaterMark,
};

interface MySqlConnectionOptions {
  uri: string;
  multipleStatements?: boolean;
  timezone: 'Z' | 'local';
  typeCast?: (
    field: {
      type: string;
      length: number;
      db: string;
      table: string;
      name: string;
      string(): string | null;
      buffer(): Buffer | null;
      geometry(): unknown;
    },
    next: () => any,
  ) => any;
}
const getConnectionPoolOptions = (
  srcConfig: MySqlConnectionOptions,
  poolOptions: Omit<
    PoolOptions<MySqlDriver>,
    'openConnection' | 'closeConnection'
  >,
  handlers: EventHandlers,
  onError: (err: Error) => void,
  acquireLockTimeoutMilliseconds: number,
  serverTimeZone: 'local' | 'utc' | undefined,
): PoolOptions<MySqlDriver> => {
  return {
    ...poolOptions,
    openConnection: async (removeFromPool) => {
      const client = await createConnection(srcConfig);
      const driver = new MySqlDriver(
        client,
        handlers,
        acquireLockTimeoutMilliseconds,
      );
      try {
        if (serverTimeZone === 'utc') {
          await driver.client.query(`SET time_zone = "+00:00";`);
        } else if (serverTimeZone === 'local') {
          await driver.client.query(`SET time_zone = ?;`, [
            Intl.DateTimeFormat().resolvedOptions().timeZone,
          ]);
        }
      } catch (ex) {
        void driver.dispose();
        throw ex;
      }

      driver.onAddingToPool(removeFromPool, onError);
      if (handlers.onConnectionOpened) {
        handlers.onConnectionOpened();
      }
      return driver;
    },
    closeConnection: async (driver) => {
      try {
        await driver.dispose();
        if (handlers.onConnectionClosed) {
          handlers.onConnectionClosed();
        }
      } catch (ex: any) {
        console.warn(ex.message);
      }
    },
    onActive(driver) {
      driver.onActive();
    },
    onIdle(driver) {
      driver.onIdle();
    },
  };
};

export default class ConnectionPool
  extends BaseConnectionPool<Connection, Transaction, MySqlDriver>
  implements IConnectionPool
{
  public readonly sql: SqlApi = sql;
  constructor(
    srcConfig: MySqlConnectionOptions,
    poolOptions: Omit<
      PoolOptions<MySqlDriver>,
      'openConnection' | 'closeConnection'
    >,
    handlers: EventHandlers,
    onError: (err: Error) => void,
    acquireLockTimeoutMilliseconds: number,
    serverTimeZone: 'local' | 'utc' | undefined,
  ) {
    super(
      getConnectionPoolOptions(
        srcConfig,
        poolOptions,
        handlers,
        onError,
        acquireLockTimeoutMilliseconds,
        serverTimeZone,
      ),
      factories,
    );
  }
}
