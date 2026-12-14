import Configuration, {
  ConfigurationOptions,
  ConfigurationBuilder,
} from './Configuration';
import parseConnectionURI, {isConnectionURI} from './parseConnectionURI';
import parseKeywordValueConnectionString, {
  isKeywordValueConnectionString,
} from './parseKeywordValueConnectionString';

export type {Configuration, ConfigurationOptions};
export {
  parseConnectionURI,
  isConnectionURI,
  parseKeywordValueConnectionString,
  isKeywordValueConnectionString,
};
export default function parseConnectionString(
  str: string | undefined,
  options?: Partial<ConfigurationOptions>,
): Configuration {
  const {
    invalidOptionMode = 'error',
    unrecognisedOptionMode = 'warn',
    env = process.env,
  } = options ?? {};
  if (str === undefined) {
    return new ConfigurationBuilder({
      invalidOptionMode,
      unrecognisedOptionMode,
      env,
    }).getConfig();
  }
  if (isConnectionURI(str)) {
    return parseConnectionURI(str, {
      invalidOptionMode,
      unrecognisedOptionMode,
      env,
    });
  }
  if (isKeywordValueConnectionString(str)) {
    return parseKeywordValueConnectionString(str, {
      invalidOptionMode,
      unrecognisedOptionMode,
      env,
    });
  }
  throw new Error(
    `Expected either a Connection URI, starting with "postgresql://" or "postgres://" or a Keyword/Value Connection String. See https://www.postgresql.org/docs/13/libpq-connect.html for examples.`,
  );
}
