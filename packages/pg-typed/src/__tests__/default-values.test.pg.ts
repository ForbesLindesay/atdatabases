import connect, {sql} from '@databases/pg';
import defineTables from '..';

const {items} = defineTables<{
  items: {
    record: {id: number; label: string};
    insert: {label?: string};
  };
}>({schemaName: 'typed_default_values'});

const db = connect();

beforeAll(async () => {
  await db.query(sql`CREATE SCHEMA typed_default_values`);
  await db.query(sql`
    CREATE TABLE typed_default_values.items (
      id SERIAL PRIMARY KEY,
      label TEXT NOT NULL DEFAULT 'untitled'
    )
  `);
});

afterAll(async () => {
  await db.query(sql`DROP SCHEMA typed_default_values CASCADE`);
  await db.dispose();
});

test('insert uses database defaults for an empty record', async () => {
  const [item] = await items(db).insert({});
  expect(item).toEqual({id: expect.any(Number), label: 'untitled'});
});

test('insert returns a row for each empty record', async () => {
  const results = await items(db).insert({}, {});
  expect(results.map((row) => row.label)).toEqual(['untitled', 'untitled']);
  expect(results[0].id).not.toBe(results[1].id);
});

test('empty records support ON CONFLICT DO NOTHING', async () => {
  const [item] = await items(db).insertOrIgnore({});
  expect(item.label).toBe('untitled');
});
