---
id: sql
title: Building SQL Queries
---

All SQL Databases in @databases use the same approach for building SQL Queries. Using tagged template literals gives you a powerful and flexible way of creating queries without opening yourself to SQL Injection attacks.

We do not do the escaping of SQL ourselves, instead we pass the query and parameters separately to the underlying database engine. This is both more secure and more performant.

## API

```ts
import sql from '@databases/sql';
```

### `` sql`...` ``

Builds part of, or the whole of, an SQL query, safely interpreting the embedded expressions. You can use it for a basic SQL query with no parameters:

```ts
db.query(sql`SELECT * FROM users;`);
// => {text: 'SELECT * FROM users;', values: []}
```

You can interpolate values:

```ts
const id = 10;
db.query(sql`SELECT * FROM users WHERE id=${id};`);
// => {text: 'SELECT * FROM users WHERE id=$1;', values: [10]}
```

You can also interpolate other queries:

```ts
const FIELD_SET = sql`id, name`;
const id = 10;
db.query(sql`SELECT ${FIELD_SET} FROM users WHERE id=${id};`);
// => {text: 'SELECT id, name FROM users WHERE id=$1;', values: [10]}
```

### `sql.ident(...names)`

If you want to dynamically include an identifier in a query, you can use `sql.ident`. e.g.

```ts
const fieldName = 'id';
db.query(sql`SELECT ${sql.ident(fieldName)} FROM users;`);
// => {text: 'SELECT "id" FROM users;', values: []}
```

You can also specify identifiers with a schema/namespace using this approach.

```ts
const fieldName = sql.ident('u', 'id');
db.query(sql`SELECT ${fieldName} FROM users AS u;`);
// => {text: 'SELECT "u"."id" FROM users AS u;', values: []}
```

### `sql.value(val)`

`sql.value(val)` acts as a shorthand for `` sql`${val}` ``. It takes a value, and represents it with a placeholder in the resulting query.

```ts
const id = sql.value(10);
db.query(sql`SELECT * FROM users WHERE id=${id};`);
// => {text: 'SELECT * FROM users WHERE id=$1;', values: [10]}
```

### `sql.join(arrayOfFragments, delimiter)`

Joins an array of SqlQuery values using the delimiter (which is treated as a raw SQL string). It properly handles joining the array of values and ensuring that the placeholders match up.

```ts
const arrayOfSqlFields = ['a', 'b', 'c', 'd'].map((n) => sql.ident(n));

sql`SELECT ${sql.join(arrayOfSqlFields, sql`, `)}`;
// => {text: 'SELECT "a", "b", "c", "d";', values: []}

const arrayOfSqlConditions = [sql`a = ${1}`, sql`b = ${2}`, sql`c = ${3}`];
sql`WHERE (${sql.join(arrayOfSqlConditions, sql`) AND (`)})`;
// => {text: 'WHERE (a = $1) AND (b = $2) AND (c = $3)', values: [1, 2, 3]}
```

> N.B. the delimiter should always be a string literal, never allow user input to be passed as the delimiter. If you allow user specified delimiters, it will lead to an SQL Injection Vulnerability.

### `sql.file(filename)`

This reads a file containing an SQL query in utf8 text, and returns it as an SqlQuery. It's generally most useful for large blocks of SQL, like database migrations.

```ts
const migration = sql.file(`${__dirname}/my-migration.sql`);
db.query(migration);
```

> N.B. if you allow users to write to the files that you later read in as queries via this method, your code will be vulnerable to SQL Injeciton. Only read in trusted files created by your own team of developers.

### `sql.__dangerous__rawValue(str)`

This is an escape hatch to allow you to take a string from a source you trust and treat it as an SQL query. There is almost always a better way.

```ts
const idSet = sql.__dangerous__rawValue('(1, 2, 3)');
db.query(sql`SELECT * FROM users WHERE id in ${idSet};`);
// => {text: 'SELECT * FROM users WHERE id in (1, 2, 3);', values: []}
```

> N.B. if you pass user input to this function, it will result in an SQL Injection Vulnerability. That is why it has such an odd name.

### `sql.registerFormatter(class, format)`

The `registerFormatter` function allows you to add custom handling for a given class. Instead of just directly adding the value to the "values" array, this lets you write your own function that takes the value and returns an `SqlQuery`.

```ts
function padNumber(value, length) {
  let str = `${value}`;
  while (str.length < length) {
    str = '0' + str;
  }
  return str;
}

class DayDate {
  constructor(year: number, month: number, day: number) {
    this.year = year;
    this.month = month;
    this.day = day;
  }
}

sql.registerFormatter(DayDate, (date) =>
  sql.value(
    `${padNumber(date.year, 4)}-${padNumber(date.month, 2)}-${padNumber(
      date.day,
      2,
    )}`,
  ),
);

db.query(sql`SELECT * FROM users WHERE dob = ${new DayDate(2018, 1, 20)};`);
// => {text: 'SELECT * FROM users WHERE dob = $1;', values: ['2018-01-20']}
```

### `sql.isSqlQuery(query)`

Use this to test if an unknown value is an SqlQuery. Returns `true` if `query` is an instance of `SqlQuery`, otherwise it returns `false`.

### `sql.assertSqlQuery(query)`

Throws an `Error` if `query` is not an `SqlQuery`. This is useful for validating input in JavaScript code, where the type checker cannot enforce that a value was built using `sql`.

### `sql.parts`

Low level helpers for building individual `SqlPart` values, for use with `sql.__dangerous__constructFromParts`. Most applications will never need these.

- `sql.parts.raw` - a template tag that creates a raw SQL part from a literal string with no placeholders (e.g. `` sql.parts.raw`;` ``)
- `sql.parts.value(value)` - a part that will be passed to the database as a parameter
- `sql.parts.ident(names)` - an identifier part, from an array of names
- `sql.parts.__dangerous__raw(str)` - a raw SQL part from an arbitrary string. As with `sql.__dangerous__rawValue`, passing user input to this will result in an SQL Injection Vulnerability.

## Typed Queries

`SqlQuery` takes an optional type parameter, `SqlQuery<T>`, describing the type of each row the query returns. It defaults to `any`. The `query` method (and `queryStream`, where available) in `@databases/bigquery`, `@databases/mock-db`, `@databases/mysql`, `@databases/pg`, `@databases/pg-cluster`, `@databases/sqlite` and `@databases/sqlite-sync` uses this type, so `db.query(q)` returns `Promise<T[]>` (or just `T[]` in `@databases/sqlite-sync`) when `q` is an `SqlQuery<T>`.

The `` sql`...` `` tag always returns `SqlQuery<any>`, so you can specify the type either by annotating the query, or by passing the type to `query`:

```typescript
import {sql, SqlQuery} from '@databases/pg';

interface User {
  id: number;
  email: string;
}

function getUserQuery(id: number): SqlQuery<User> {
  return sql`SELECT id, email FROM users WHERE id=${id}`;
}

const users = await db.query(getUserQuery(10));
// users: User[]

const counts = await db.query<{count: string}>(
  sql`SELECT COUNT(*) AS count FROM users`,
);
// counts: {count: string}[]
```

> N.B. this type is not checked against your database. It is up to you to make sure it matches the rows the query actually returns.

### `SqlQueryBuilder<T>`

`SqlQueryBuilder` is an abstract base class for building your own `SqlQuery` types, e.g. a query builder that is configured through method calls before being run. Subclasses implement `_build()`, which returns `{isEmpty, parts}`. It is called the first time the query is used (e.g. when it is interpolated into another query, or passed to `db.query`), and the result is cached. Call `this._assertMutable()` at the start of any method that changes the builder, so that it throws if the query has already been built.

```typescript
import {sql, SqlQuery} from '@databases/pg';
import {SqlQueryBuilder} from '@databases/sql';

class SelectUsers extends SqlQueryBuilder<User> {
  private _limit: number | undefined;
  limit(count: number): this {
    this._assertMutable();
    this._limit = count;
    return this;
  }
  protected _build() {
    const query =
      this._limit === undefined
        ? sql`SELECT * FROM users`
        : sql`SELECT * FROM users LIMIT ${this._limit}`;
    return {isEmpty: false, parts: query.parts};
  }
}

const users = await db.query(new SelectUsers().limit(10));
// users: User[]
```

## SqlQuery

### `SqlQuery.parts`

The read only array of `SqlPart` values that make up the query. Each part has a `type` (one of `SqlPartType.RAW`, `SqlPartType.VALUE` or `SqlPartType.IDENTIFIER`) and a `value` (the raw SQL string, the parameter value, or the array of identifier names respectively).

### `SqlQuery.isEmpty`

`true` if the query is known to return `[]` and have no side effects (e.g. `SELECT * FROM table WHERE FALSE`). This is only implemented by classes that extend `SqlQueryBuilder`.

### `SqlQuery.format(config: FormatConfig): FormattedQuery`

This returns an object with `{text: string, values: unknown[]}` where the `text` field contains the SQL formatted query, and values contains the parameters. The result is cached, so calling `format` repeatedly with the same `config` object is cheap.

e.g.

```typescript
import {escapePostgresIdentifier} from '@databases/escape-identifier';
import sql, {SqlQuery, FormatConfig} from '@databases/sql';

const pgFormat: FormatConfig = {
  escapeIdentifier: (str) => escapePostgresIdentifier(str),
  formatValue: (value, index) => ({placeholder: `$${index + 1}`, value}),
};

const userID = 42;
const query: SqlQuery = sql`
  SELECT * FROM users WHERE id = ${userID}
`;
console.log(query.format(pgFormat));
```

```javascript
const {escapePostgresIdentifier} = require('@databases/escape-identifier');
const sql = require('@databases/sql');

const pgFormat = {
  escapeIdentifier: (str) => escapePostgresIdentifier(str),
  formatValue: (value, index) => ({placeholder: `$${index + 1}`, value}),
};

const userID = 42;
const query = sql`
  SELECT * FROM users WHERE id = ${userID}
`;
console.log(query.format(pgFormat));
```
