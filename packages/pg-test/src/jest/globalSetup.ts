import getDatabase, {PgTestOptions} from '../';
import {getPgConfigSync} from '@databases/pg-config';
import {execBuffered, spawnBuffered} from 'modern-spawn';

const config = getPgConfigSync();

const DEFAULT_ENV_VAR =
  process.env.PG_TEST_ENV_VAR || config.connectionStringEnvironmentVariable;

export const killers: (() => Promise<void>)[] = [];
export default async function setup(
  opts: Partial<PgTestOptions> & {
    environmentVariable?: string;
    migrationsScript?: string[];
  } = {},
): Promise<void> {
  const envVar: string = opts.environmentVariable || DEFAULT_ENV_VAR;
  const migrationsScript =
    opts.migrationsScript ??
    (process.env.PG_TEST_MIGRATIONS_SCRIPT
      ? process.env.PG_TEST_MIGRATIONS_SCRIPT.split(' ')
      : config.test.migrationsScript);
  if (process.env[envVar]) {
    console.info(`Using existing pg database from: ${envVar}`);
    return;
  }
  const {databaseURL, kill} = await getDatabase(opts);
  console.info(`Setting pg connection string on environment: ${envVar}`);
  process.env[envVar] = databaseURL;
  if (migrationsScript) {
    console.info('Running pg migrations');
    if (typeof migrationsScript === 'string') {
      await execBuffered(migrationsScript, {
        debug:
          opts.debug ||
          (opts.debug === undefined && config.test.debug) ||
          false,
      }).getResult();
    } else {
      await spawnBuffered(migrationsScript[0], migrationsScript.slice(1), {
        debug:
          opts.debug ||
          (opts.debug === undefined && config.test.debug) ||
          false,
      }).getResult();
    }
  }
  killers.push(async () => {
    // oxlint-disable-next-line typescript/no-dynamic-delete
    delete process.env[envVar];
    await kill();
  });
}
