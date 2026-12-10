import connect, {sql} from '..';

vi.setConfig({testTimeout: 30_000});

const db = connect();

afterAll(async () => {
  await db.dispose();
});

test('error messages - syntax error', async () => {
  try {
    const s = sql;
    await db.query(s`
      -- this next query has a syntax error
      SELECT * FRM 'baz;
      SELECT * FROM bing;
    `);
  } catch (ex: any) {
    expect(ex.message).toMatchInlineSnapshot(`
      "You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near:

        1 | -- this next query has a syntax error
      > 2 | SELECT * FRM 'baz;
          |          ^^^^^^^^^
      > 3 | SELECT * FROM bing;
          | ^^^^^^^^^^^^^^^^^^
      "
    `);
    return;
  }
  expect(false).toBe(true);
});
test('error messages - missing table error', async () => {
  try {
    await db.query(sql`SELECT * FROM table_that_does_not_exist WHERE x=42;`);
  } catch (ex: any) {
    expect(ex.message).toMatchInlineSnapshot(
      `"Table 'test-db.table_that_does_not_exist' doesn't exist"`,
    );
    return;
  }
  expect(false).toBe(true);
});

test('query', async () => {
  const [{foo}] = await db.query(sql`SELECT 1 + 1 as foo`);
  expect(foo).toBe(2);
});

test('query with params', async () => {
  const [{foo}] = await db.query(sql`SELECT 1 + ${41} as ${sql.ident('foo')}`);
  expect(foo).toBe(42);
});
