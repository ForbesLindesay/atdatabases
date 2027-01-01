import sql, {FormatConfig, SqlQuery} from '@databases/sql';
import splitSqlQuery, {hasSemicolonBeforeEnd, hasValues} from '..';

test('hasValues', () => {
  expect(hasValues(sql`SELECT * FROM ${sql.ident('my_table')}`)).toBe(false);
  expect(
    hasValues(sql`SELECT * FROM ${sql.ident('my_table')} WHERE id = ${42}`),
  ).toBe(true);
});

test('hasSemicolonBeforeEnd', () => {
  expect(
    hasSemicolonBeforeEnd(sql`SELECT * FROM ${sql.ident('my_table')}`),
  ).toBe(false);
  expect(
    hasSemicolonBeforeEnd(
      sql`SELECT * FROM ${sql.ident('my_table')} WHERE id = ${42};`,
    ),
  ).toBe(false);
  expect(
    hasSemicolonBeforeEnd(sql`
      SELECT * FROM ${sql.ident('my_table')} WHERE id = ${42};
    `),
  ).toBe(false);
  expect(
    hasSemicolonBeforeEnd(sql`
      SELECT * FROM ${sql.ident('my_table')} WHERE val = ${'foo;bar'};
    `),
  ).toBe(false);
  expect(
    hasSemicolonBeforeEnd(sql`
      INSERT INTO ${sql.ident('my_table')} (id, value) VALUES (42, 'foo');
      SELECT * FROM ${sql.ident('my_table')} WHERE id = ${42};
    `),
  ).toBe(true);
});

// N.B. this is a terrible formatter, it's vulnerable to all kinds of SQL injection vulnerabilities
// however, it is useful as it produces very readable outputs for tests
const testFormatter: FormatConfig = {
  escapeIdentifier: (id) => JSON.stringify(id),
  formatValue: (v) => ({placeholder: JSON.stringify(v), value: null}),
};
function doesNotSplit(query: SqlQuery) {
  const split = splitSqlQuery(query);
  expect(split.map((q) => q.format(testFormatter).text)).toEqual([
    query.format(testFormatter).text,
  ]);
  expect(split[0]).toBe(query);
}
test('splitSqlQuery', () => {
  doesNotSplit(sql`SELECT * FROM ${sql.ident('my_table')}`);
  doesNotSplit(sql`SELECT * FROM ${sql.ident('my_table')} WHERE id = ${42};`);
  doesNotSplit(sql`
    SELECT * FROM ${sql.ident('my_table')} WHERE id = ${42};
  `);
  doesNotSplit(sql`
    SELECT * FROM ${sql.ident('my_table')} WHERE val = ${'foo;bar'};
  `);
  doesNotSplit(sql`
    SELECT * FROM ${sql.ident(
      'my_table',
    )} -- semicolons; in; comments; don't count;
    WHERE val = 'foo;bar'
    AND "col;name" = \`other;col\`; -- or identifiers (Postgres or MySQL style)
  `);
  expect(
    splitSqlQuery(sql`
      INSERT INTO ${sql.ident('my_table')} (id, value) VALUES (42, 'foo');
      SELECT * FROM ${sql.ident('my_table')} WHERE id = ${42};
    `).map((q) => q.format(testFormatter)),
  ).toEqual(
    [
      sql`INSERT INTO ${sql.ident('my_table')} (id, value) VALUES (42, 'foo')`,
      sql`SELECT * FROM ${sql.ident('my_table')} WHERE id = ${42}`,
    ].map((q) => q.format(testFormatter)),
  );
});

test('regression - 1', () => {
  expect(
    splitSqlQuery(sql`
      CREATE DOMAIN custom_types.email AS TEXT CHECK (VALUE ~ '^.+@.+$');
      CREATE TYPE custom_types.currency AS ENUM('USD', 'GBP');
      
      CREATE TYPE custom_types.money_with_currency AS (
        value NUMERIC(1000, 2),
        currency custom_types.currency,
        description TEXT
      );
      CREATE TYPE custom_types.balance_pair AS (
        income custom_types.money_with_currency,
        expenditure custom_types.money_with_currency
      );
      
      CREATE TABLE custom_types.accounts (
        email custom_types.email NOT NULL PRIMARY KEY,
        balance custom_types.money_with_currency
      );
      CREATE TABLE custom_types.balance_pairs (
        balance custom_types.balance_pair
      );
    `).length,
  ).toBe(6);
});

test('regression - 3 (escape strings, nested comments, $ in identifiers)', () => {
  const texts = (s: string) =>
    splitSqlQuery(sql.__dangerous__rawValue(s)).map((q) =>
      q.format(testFormatter).text.trim(),
    );
  // In an E'...' escape string, \' does not end the literal
  expect(texts("SELECT E'a\\\\';b'; SELECT 2")).toEqual([
    "SELECT E'a\\\\';b'",
    'SELECT 2',
  ]);
  expect(texts("SELECT e'a\\\\';b'; SELECT 2")).toEqual([
    "SELECT e'a\\\\';b'",
    'SELECT 2',
  ]);
  // ...but an escaped backslash before the closing quote still ends it
  expect(texts("SELECT E'a\\\\\\\\'; SELECT 2")).toEqual([
    "SELECT E'a\\\\\\\\'",
    'SELECT 2',
  ]);
  // Block comments nest in PostgreSQL
  const nested = texts('SELECT /* a; /* nested */ ; */ 1; SELECT 2');
  expect(nested).toHaveLength(2);
  expect(nested[0]).toMatch(/^SELECT\s+1$/);
  expect(nested[1]).toBe('SELECT 2');
  const nestedNoSpace = texts('SELECT /*x; /*y;*/ z;*/ 1; SELECT 2');
  expect(nestedNoSpace).toHaveLength(2);
  expect(nestedNoSpace[0]).toMatch(/^SELECT\s+1$/);
  expect(nestedNoSpace[1]).toBe('SELECT 2');
  // /*/ is not a complete comment, but /**/ is
  expect(texts('SELECT /*/;*/ 1; SELECT 2')).toEqual(['SELECT  1', 'SELECT 2']);
  expect(texts('SELECT /**/ 1; SELECT 2')).toEqual(['SELECT  1', 'SELECT 2']);
  // $ is allowed inside unquoted identifiers after the first character,
  // so a$b$c must not start a dollar-quoted string
  expect(texts('SELECT a$b$c, 1; SELECT 2')).toEqual([
    'SELECT a$b$c, 1',
    'SELECT 2',
  ]);
});

test('regression - 2', () => {
  expect(
    splitSqlQuery(sql`
      CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN
          NEW.updated_at = now();
          RETURN NEW;
      END;
      $$ language 'plpgsql';

      CREATE TRIGGER <trigger_name> BEFORE UPDATE ON <table_name> FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
    `).length,
  ).toBe(2);
  expect(
    splitSqlQuery(
      sql`$SomeTag$Dianne's$WrongTag$;$some non tag an$identifier;; horse$SomeTag$;$SomeTag$Dianne's horse$SomeTag$`,
    ).length,
  ).toBe(2);
});
