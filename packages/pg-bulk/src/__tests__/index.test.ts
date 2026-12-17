import {pgFormat, sql, SqlQuery} from '@databases/pg';
import {
  bulkCondition,
  bulkInsertStatement,
  BulkOperationOptions,
  bulkUpdateStatement,
} from '..';

const options: BulkOperationOptions<'id' | 'screen_name' | 'bio' | 'age'> = {
  schemaName: `bulk_utils_test`,
  tableName: `users`,
  columnTypes: {
    id: sql`BIGINT`,
    screen_name: sql`TEXT`,
    bio: sql`TEXT`,
    age: sql`INT`,
  },
};

function format(query: SqlQuery) {
  return query.format(pgFormat);
}

test('bulkInsertStatement', () => {
  expect(
    format(
      bulkInsertStatement({
        ...options,
        columnsToInsert: [`screen_name`, `age`, `bio`],
        records: [
          {screen_name: `name_1`, age: 42, bio: `My name is name_1`},
          {screen_name: `name_2`, age: 32, bio: `My name is name_2`},
        ],
      }),
    ),
  ).toEqual({
    text: `INSERT INTO "bulk_utils_test"."users" ("screen_name","age","bio") SELECT * FROM UNNEST($1::TEXT[],$2::INT[],$3::TEXT[])`,
    values: [
      [`name_1`, `name_2`],
      [42, 32],
      [`My name is name_1`, `My name is name_2`],
    ],
  });
});

test('bulkInsertStatement without schemaName', () => {
  expect(
    format(
      bulkInsertStatement({
        ...options,
        schemaName: undefined,
        columnsToInsert: [`screen_name`],
        records: [{screen_name: `name_1`}],
      }),
    ),
  ).toEqual({
    text: `INSERT INTO "users" ("screen_name") SELECT * FROM UNNEST($1::TEXT[])`,
    values: [[`name_1`]],
  });
});

test('bulkInsertStatement with serializeValue', () => {
  expect(
    format(
      bulkInsertStatement({
        ...options,
        serializeValue: (columnName, value) =>
          `${columnName}:${JSON.stringify(value)}`,
        columnsToInsert: [`screen_name`, `age`],
        records: [{screen_name: `name_1`, age: 42}],
      }),
    ),
  ).toEqual({
    text: `INSERT INTO "bulk_utils_test"."users" ("screen_name","age") SELECT * FROM UNNEST($1::TEXT[],$2::INT[])`,
    values: [[`screen_name:"name_1"`], [`age:42`]],
  });
});

test('bulkInsertStatement throws for a column with no type', () => {
  expect(() =>
    bulkInsertStatement({
      ...options,
      columnsToInsert: [`screen_name`, `unknown_column` as 'age'],
      records: [{screen_name: `name_1`}],
    }),
  ).toThrow(`Missing type name for unknown_column`);
});

const whereConditions = [
  {screen_name: `name_5`, age: 42},
  {screen_name: `name_6`, age: 42},
  {screen_name: `name_7`, age: 32},
];

test('bulkCondition', () => {
  expect(
    format(
      bulkCondition({
        ...options,
        whereColumnNames: [`screen_name`, `age`],
        whereConditions,
      }),
    ),
  ).toEqual({
    text: `("screen_name","age") IN (SELECT * FROM UNNEST($1::TEXT[],$2::INT[]))`,
    values: [
      [`name_5`, `name_6`, `name_7`],
      [42, 42, 32],
    ],
  });
});

test('bulkCondition in a SELECT', () => {
  expect(
    format(
      sql`SELECT "screen_name","age","bio" FROM ${sql.ident(
        `bulk_utils_test`,
        `users`,
      )} WHERE ${bulkCondition({
        ...options,
        whereColumnNames: [`screen_name`, `age`],
        whereConditions,
      })} ORDER BY "screen_name" ASC`,
    ),
  ).toEqual({
    text: `SELECT "screen_name","age","bio" FROM "bulk_utils_test"."users" WHERE ("screen_name","age") IN (SELECT * FROM UNNEST($1::TEXT[],$2::INT[])) ORDER BY "screen_name" ASC`,
    values: [
      [`name_5`, `name_6`, `name_7`],
      [42, 42, 32],
    ],
  });
});

test('bulkCondition in a DELETE', () => {
  expect(
    format(
      sql`DELETE FROM ${sql.ident(
        `bulk_utils_test`,
        `users`,
      )} WHERE ${bulkCondition({
        ...options,
        whereColumnNames: [`screen_name`, `age`],
        whereConditions,
      })}`,
    ),
  ).toEqual({
    text: `DELETE FROM "bulk_utils_test"."users" WHERE ("screen_name","age") IN (SELECT * FROM UNNEST($1::TEXT[],$2::INT[]))`,
    values: [
      [`name_5`, `name_6`, `name_7`],
      [42, 42, 32],
    ],
  });
});

test('bulkUpdateStatement', () => {
  expect(
    format(
      bulkUpdateStatement({
        ...options,
        whereColumnNames: [`screen_name`, `age`],
        setColumnNames: [`age`],
        updates: [
          {where: {screen_name: `name_10`, age: 42}, set: {age: 1}},
          {where: {screen_name: `name_11`, age: 42}, set: {age: 2}},
          {where: {screen_name: `name_12`, age: 32}, set: {age: 3}},
        ],
      }),
    ),
  ).toEqual({
    text: `UPDATE "bulk_utils_test"."users" SET "age" = "bulk_query"."updated_value_of_age" FROM (SELECT * FROM UNNEST($1::TEXT[],$2::INT[],$3::INT[]) AS bulk_query("screen_name","age","updated_value_of_age")) AS bulk_query WHERE "users"."screen_name" = "bulk_query"."screen_name" AND "users"."age" = "bulk_query"."age"`,
    values: [
      [`name_10`, `name_11`, `name_12`],
      [42, 42, 32],
      [1, 2, 3],
    ],
  });
});

test('bulkUpdateStatement with multiple set columns', () => {
  expect(
    format(
      bulkUpdateStatement({
        ...options,
        whereColumnNames: [`id`],
        setColumnNames: [`age`, `bio`],
        updates: [
          {where: {id: 1}, set: {age: 1, bio: `one`}},
          {where: {id: 2}, set: {age: 2, bio: `two`}},
        ],
      }),
    ),
  ).toEqual({
    text: `UPDATE "bulk_utils_test"."users" SET "age" = "bulk_query"."updated_value_of_age","bio" = "bulk_query"."updated_value_of_bio" FROM (SELECT * FROM UNNEST($1::BIGINT[],$2::INT[],$3::TEXT[]) AS bulk_query("id","updated_value_of_age","updated_value_of_bio")) AS bulk_query WHERE "users"."id" = "bulk_query"."id"`,
    values: [
      [1, 2],
      [1, 2],
      [`one`, `two`],
    ],
  });
});
