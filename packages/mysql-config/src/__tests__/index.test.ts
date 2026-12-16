import {DEFAULT_CONFIG, getMySqlConfigSync, readMySqlConfigSync} from '..';

test('get root config', () => {
  expect(getMySqlConfigSync()).toEqual({
    connectionStringEnvironmentVariable: 'MYSQL_URL',
    test: {
      connectTimeoutSeconds: 20,
      containerName: 'mysql-test',
      debug: false,
      image: 'mysql:9.6.0',
      mySqlDb: 'test-db',
      mySqlPassword: 'password',
      mySqlUser: 'test-user',
    },
    types: DEFAULT_CONFIG.types,
  });
});

test('valid config', () => {
  expect(readMySqlConfigSync(__dirname + '/fixtures/empty.json')).toEqual({
    connectionStringEnvironmentVariable: 'DATABASE_URL',
    test: {
      connectTimeoutSeconds: 20,
      containerName: 'mysql-test',
      debug: false,
      image: 'mysql:9.6.0',
      mySqlDb: 'test-db',
      mySqlPassword: 'password',
      mySqlUser: 'test-user',
    },
    types: DEFAULT_CONFIG.types,
  });
  expect(readMySqlConfigSync(__dirname + '/fixtures/override.json')).toEqual({
    connectionStringEnvironmentVariable: 'PG_CONNECTION',
    test: {
      connectTimeoutSeconds: 20,
      containerName: 'mysql-test',
      debug: false,
      image: 'mysql:9.6.0',
      mySqlDb: 'test-db',
      mySqlPassword: 'password',
      mySqlUser: 'test-user',
    },
    types: DEFAULT_CONFIG.types,
  });
});

test('invalid config', () => {
  expect(() => readMySqlConfigSync(__dirname + '/fixtures/invalid.json'))
    .toThrowErrorMatchingInlineSnapshot(`
      [ValidationError: Unable to assign {connectionStringEnvironmentVariable: 10} to { connectionStringEnvironmentVariable: string; test: TestConfig; types: TypesConfig }
        The types of "connectionStringEnvironmentVariable" are not compatible
          Expected string, but was 10]
    `);
});
