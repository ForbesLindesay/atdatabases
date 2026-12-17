import connect, {sql} from '@databases/pg';
import Schema from './__generated__';
import defineTables, {anyOf} from '..';

const {users} = defineTables<Schema>({
  schemaName: 'typed_queries_bulk_insert',
  databaseSchema: require('./__generated__/schema.json'),
});

const db = connect({bigIntMode: 'number'});

afterAll(async () => {
  await db.dispose();
});

test('create schema', async () => {
  await db.query(sql`
    DROP TABLE IF EXISTS typed_queries_bulk_insert.users;
    DROP SCHEMA IF EXISTS typed_queries_bulk_insert;
  `);
  await db.query(sql`CREATE SCHEMA typed_queries_bulk_insert`);
  await db.query(
    sql`
      CREATE TABLE typed_queries_bulk_insert.users (
        id BIGSERIAL NOT NULL PRIMARY KEY,
        screen_name TEXT UNIQUE NOT NULL,
        bio TEXT,
        age INT DEFAULT 42,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
      );
    `,
  );
});

test('create multiple users per statement using non-bulk API', async () => {
  const [forbes, ellie, john] = await db.query(
    users
      .insert(
        {screen_name: 'Forbes'},
        {screen_name: 'Ellie', age: 10},
        {screen_name: 'John', bio: 'Hello world'},
      )
      .returning('*'),
  );
  expect([forbes, ellie, john]).toMatchInlineSnapshot(`
    [
      {
        "age": 42,
        "bio": null,
        "created_at": null,
        "id": 1,
        "screen_name": "Forbes",
        "updated_at": null,
      },
      {
        "age": 10,
        "bio": null,
        "created_at": null,
        "id": 2,
        "screen_name": "Ellie",
        "updated_at": null,
      },
      {
        "age": 42,
        "bio": "Hello world",
        "created_at": null,
        "id": 3,
        "screen_name": "John",
        "updated_at": null,
      },
    ]
  `);
  const [forbes2, martin, ellie2, john2] = await db.query(
    users
      .insert(
        {screen_name: 'Forbes'},
        {screen_name: 'Martin'},
        {screen_name: 'Ellie', age: 10},
        {screen_name: 'John', bio: 'Hello world'},
      )
      .onConflictDoNothing()
      .returning('*'),
  );
  expect([forbes2, martin, ellie2, john2]).toMatchInlineSnapshot(`
    [
      {
        "age": 42,
        "bio": null,
        "created_at": null,
        "id": 5,
        "screen_name": "Martin",
        "updated_at": null,
      },
      undefined,
      undefined,
      undefined,
    ]
  `);
  const [forbes3, martin2, ellie3, john3] = await db.query(
    users
      .insert(
        {screen_name: 'Forbes', age: 20},
        {screen_name: 'Martin'},
        {screen_name: 'Ellie', age: 5},
        {screen_name: 'John', bio: 'Whatever world'},
      )
      .onConflict(`screen_name`)
      .doUpdate()
      .returning('*'),
  );
  expect([forbes3, martin2, ellie3, john3]).toMatchInlineSnapshot(`
    [
      {
        "age": 20,
        "bio": null,
        "created_at": null,
        "id": 1,
        "screen_name": "Forbes",
        "updated_at": null,
      },
      {
        "age": 42,
        "bio": null,
        "created_at": null,
        "id": 5,
        "screen_name": "Martin",
        "updated_at": null,
      },
      {
        "age": 5,
        "bio": null,
        "created_at": null,
        "id": 2,
        "screen_name": "Ellie",
        "updated_at": null,
      },
      {
        "age": 42,
        "bio": "Whatever world",
        "created_at": null,
        "id": 3,
        "screen_name": "John",
        "updated_at": null,
      },
    ]
  `);
});

test('create users in bulk', async () => {
  const names: string[] = [];
  for (let i = 0; i < 50_000; i++) {
    names.push(`bulk_insert_name_${i}`);
  }
  const inserted = await db.query(
    users
      .bulkInsert({
        columnsToInsert: [`age`],
        records: names.map((n) => ({screen_name: n, age: 42})),
      })
      .returning('*'),
  );

  expect(inserted.map((i) => i.screen_name)).toEqual(names);
  expect(inserted.map((i) => i.age)).toEqual(names.map(() => 42));

  const records = await db.query(
    users.find({screen_name: anyOf(names)}).orderByAsc(`screen_name`),
  );
  expect(records.map((i) => i.screen_name)).toEqual(names.sort());
  expect(records.map((i) => i.age)).toEqual(names.map(() => 42));
});

test('query users in bulk', async () => {
  expect(
    await db.query(
      users
        .bulkFind({
          whereColumnNames: [`screen_name`, `age`],
          whereConditions: [
            {screen_name: `bulk_insert_name_5`, age: 42},
            {screen_name: `bulk_insert_name_6`, age: 42},
            {screen_name: `bulk_insert_name_7`, age: 32},
          ],
        })
        .select(`screen_name`, `age`, `bio`)
        .orderByAsc(`screen_name`),
    ),
  ).toEqual([
    {screen_name: `bulk_insert_name_5`, age: 42, bio: null},
    {screen_name: `bulk_insert_name_6`, age: 42, bio: null},
  ]);

  expect(
    await db.query(
      users
        .bulkFind({
          whereColumnNames: [`screen_name`, `age`],
          whereConditions: [
            {screen_name: `bulk_insert_name_3`, age: 42},
            {screen_name: `bulk_insert_name_4`, age: 42},
            {screen_name: `bulk_insert_name_5`, age: 42},
            {screen_name: `bulk_insert_name_6`, age: 42},
            {screen_name: `bulk_insert_name_7`, age: 32},
          ],
        })
        .andWhere({
          screen_name: anyOf([`bulk_insert_name_3`, `bulk_insert_name_5`]),
        })
        .select(`screen_name`, `age`, `bio`)
        .orderByAsc(`screen_name`),
    ),
  ).toEqual([
    {screen_name: `bulk_insert_name_3`, age: 42, bio: null},
    {screen_name: `bulk_insert_name_5`, age: 42, bio: null},
  ]);
});

test('update users in bulk', async () => {
  const updated = await db.query(
    users
      .bulkUpdate({
        whereColumnNames: [`screen_name`, `age`],
        setColumnNames: [`age`],
        updates: [
          {where: {screen_name: `bulk_insert_name_10`, age: 42}, set: {age: 1}},
          {where: {screen_name: `bulk_insert_name_11`, age: 42}, set: {age: 2}},
          {where: {screen_name: `bulk_insert_name_12`, age: 32}, set: {age: 3}},
        ],
      })
      .returning('*'),
  );
  expect(updated.map(({screen_name, age}) => ({screen_name, age}))).toEqual([
    {screen_name: `bulk_insert_name_10`, age: 1},
    {screen_name: `bulk_insert_name_11`, age: 2},
  ]);
  // RETURNING * should only return the columns of the table being updated
  expect(Object.keys(updated[0]).sort()).toEqual([
    `age`,
    `bio`,
    `created_at`,
    `id`,
    `screen_name`,
    `updated_at`,
  ]);
  // RETURNING specific columns must not be ambiguous with the bulk_query columns
  expect(
    await db.query(
      users
        .bulkUpdate({
          whereColumnNames: [`screen_name`],
          setColumnNames: [`age`],
          updates: [
            {where: {screen_name: `bulk_insert_name_10`}, set: {age: 4}},
          ],
        })
        .returning(`screen_name`, `age`),
    ),
  ).toEqual([{screen_name: `bulk_insert_name_10`, age: 4}]);
  await db.query(
    users.bulkUpdate({
      whereColumnNames: [`screen_name`],
      setColumnNames: [`age`],
      updates: [{where: {screen_name: `bulk_insert_name_10`}, set: {age: 1}}],
    }),
  );
  expect(
    await db.query(
      users
        .find({
          screen_name: anyOf([
            `bulk_insert_name_10`,
            `bulk_insert_name_11`,
            `bulk_insert_name_12`,
          ]),
        })
        .select(`screen_name`, `age`)
        .orderByAsc(`screen_name`),
    ),
  ).toEqual([
    {screen_name: `bulk_insert_name_10`, age: 1},
    {screen_name: `bulk_insert_name_11`, age: 2},
    {screen_name: `bulk_insert_name_12`, age: 42},
  ]);
});

test('delete users in bulk', async () => {
  await db.query(
    users.bulkDelete({
      whereColumnNames: [`screen_name`, `age`],
      whereConditions: [
        {screen_name: `bulk_insert_name_15`, age: 42},
        {screen_name: `bulk_insert_name_16`, age: 42},
        {screen_name: `bulk_insert_name_17`, age: 32},
      ],
    }),
  );
  expect(
    await db.query(
      users
        .find({
          screen_name: anyOf([
            `bulk_insert_name_15`,
            `bulk_insert_name_16`,
            `bulk_insert_name_17`,
          ]),
        })
        .select(`screen_name`, `age`)
        .orderByAsc(`screen_name`),
    ),
  ).toEqual([{screen_name: `bulk_insert_name_17`, age: 42}]);
});

test('bulk insert users with onConflictDoNothing', async () => {
  await db.query(
    users
      .bulkInsert({
        columnsToInsert: [`age`],
        records: [
          {screen_name: `bulk_insert_name_18`, age: 56},
          {screen_name: `bulk_insert_name_19`, age: 56},
          {screen_name: `bulk_insert_name_20`, age: 56},
          {screen_name: `bulk_insert_or_ignore_name_1`, age: 56},
        ],
      })
      .onConflictDoNothing(),
  );
  expect(
    await db.query(
      users
        .find({
          screen_name: anyOf([
            `bulk_insert_name_18`,
            `bulk_insert_name_19`,
            `bulk_insert_name_20`,
            `bulk_insert_or_ignore_name_1`,
          ]),
        })
        .select(`screen_name`, `age`)
        .orderByAsc(`screen_name`),
    ),
  ).toEqual([
    {screen_name: `bulk_insert_name_18`, age: 42},
    {screen_name: `bulk_insert_name_19`, age: 42},
    {screen_name: `bulk_insert_name_20`, age: 42},
    {screen_name: `bulk_insert_or_ignore_name_1`, age: 56},
  ]);
});

test('bulk insert users with onConflict().doUpdate()', async () => {
  await db.query(
    users
      .bulkInsert({
        columnsToInsert: [`screen_name`, `age`, `bio`],
        records: [
          {screen_name: `bulk_insert_name_21`, age: 56, bio: `Updated in bulk`},
          {screen_name: `bulk_insert_name_22`, age: 56, bio: `Updated in bulk`},
          {screen_name: `bulk_insert_name_23`, age: 56, bio: `Updated in bulk`},
          {
            screen_name: `bulk_insert_or_update_name_1`,
            age: 56,
            bio: `Updated in bulk`,
          },
        ],
      })
      .onConflict(`screen_name`)
      .doUpdate(`bio`),
  );
  expect(
    await db.query(
      users
        .find({
          screen_name: anyOf([
            `bulk_insert_name_21`,
            `bulk_insert_name_22`,
            `bulk_insert_name_23`,
            `bulk_insert_or_update_name_1`,
          ]),
        })
        .select(`screen_name`, `age`, `bio`)
        .orderByAsc(`screen_name`),
    ),
  ).toEqual([
    {screen_name: `bulk_insert_name_21`, age: 42, bio: `Updated in bulk`},
    {screen_name: `bulk_insert_name_22`, age: 42, bio: `Updated in bulk`},
    {screen_name: `bulk_insert_name_23`, age: 42, bio: `Updated in bulk`},
    {
      screen_name: `bulk_insert_or_update_name_1`,
      age: 56,
      bio: `Updated in bulk`,
    },
  ]);
});

test('empty bulk operations do not run any query', () => {
  const emptyQueries = [
    users.bulkInsert({columnsToInsert: [`age`], records: []}),
    users
      .bulkInsert({columnsToInsert: [`age`], records: []})
      .onConflictDoNothing(),
    users
      .bulkInsert({columnsToInsert: [`screen_name`, `age`], records: []})
      .onConflict(`screen_name`)
      .doUpdate(`age`),
    users.bulkUpdate({
      whereColumnNames: [`screen_name`],
      setColumnNames: [`age`],
      updates: [],
    }),
    users.bulkDelete({whereColumnNames: [`screen_name`], whereConditions: []}),
    users.bulkFind({whereColumnNames: [`screen_name`], whereConditions: []}),
  ];
  for (const query of emptyQueries) {
    expect(query.isEmpty).toBe(true);
  }
  expect(
    users
      .bulkUpdate({
        whereColumnNames: [`screen_name`],
        setColumnNames: [`age`],
        updates: [],
      })
      .returning('*').isEmpty,
  ).toBe(true);
});
