import connect, {sql} from '@databases/pg';
import Schema from './__generated__';
import defineTables from '..';

const {users} = defineTables<Schema>({schemaName: 'typed_queries_count'});

const dbNumber = connect({bigIntMode: 'number'});
const dbString = connect({bigIntMode: 'string'});
const dbBigInt = connect({bigIntMode: 'bigint'});

afterAll(async () => {
  await Promise.all([
    dbNumber.dispose(),
    dbString.dispose(),
    dbBigInt.dispose(),
  ]);
});

test('create schema', async () => {
  await dbNumber.query(sql`
    DROP TABLE IF EXISTS typed_queries_count.users;
    DROP SCHEMA IF EXISTS typed_queries_count;
  `);
  await dbNumber.query(sql`CREATE SCHEMA typed_queries_count`);
  await dbNumber.query(
    sql`
      CREATE TABLE typed_queries_count.users (
        id BIGSERIAL NOT NULL PRIMARY KEY,
        screen_name TEXT UNIQUE NOT NULL,
        bio TEXT,
        age INT,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
      );
    `,
  );
});

test('count users', async () => {
  await dbNumber.query(
    users.insert({screen_name: 'Forbes'}, {screen_name: 'Ellie'}),
  );
  for (const db of [dbNumber, dbString, dbBigInt]) {
    expect(await users.count(db)).toBe(2);
    expect(await users.count(db, {screen_name: 'Forbes'})).toBe(1);
  }
});
