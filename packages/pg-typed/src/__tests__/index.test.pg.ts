import connect, {pgFormat, sql} from '@databases/pg';
import Schema from './__generated__';
import defineTables, {anyOf} from '..';

const {users, photos} = defineTables<Schema>({
  schemaName: 'typed_queries_tests',
});

const db = connect({bigIntMode: 'number'});

afterAll(async () => {
  await db.dispose();
});

test('create schema', async () => {
  await db.query(sql`
    DROP TABLE IF EXISTS typed_queries_tests.photos;
    DROP TABLE IF EXISTS typed_queries_tests.users;
    DROP SCHEMA IF EXISTS typed_queries_tests;
  `);
  await db.query(sql`CREATE SCHEMA typed_queries_tests`);
  await db.query(
    sql`
      CREATE TABLE typed_queries_tests.users (
        id BIGSERIAL NOT NULL PRIMARY KEY,
        screen_name TEXT UNIQUE NOT NULL,
        bio TEXT,
        age INT,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
      );
      CREATE TABLE typed_queries_tests.photos (
        id BIGSERIAL NOT NULL PRIMARY KEY,
        owner_user_id BIGINT NOT NULL REFERENCES typed_queries_tests.users(id),
        cdn_url TEXT NOT NULL,
        caption TEXT NULL,
        metadata JSONB NOT NULL,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
      );
    `,
  );
});

test('attributes', () => {
  expect(users.tableName).toBe('users');
  expect(users.tableId.format(pgFormat).text).toBe(
    '"typed_queries_tests"."users"',
  );

  expect(photos.tableName).toBe('photos');
  expect(photos.tableId.format(pgFormat).text).toBe(
    '"typed_queries_tests"."photos"',
  );
});

test('create users', async () => {
  const [forbes, ellie] = await db.query(
    users
      .insert({screen_name: 'Forbes'}, {screen_name: 'Ellie'})
      .returning('*'),
  );
  await db.query(
    photos.insert(
      {
        cdn_url: 'http://example.com/1',
        metadata: {},
        owner_user_id: forbes.id,
      },
      {
        cdn_url: 'http://example.com/2',
        metadata: {},
        owner_user_id: forbes.id,
      },
      {
        cdn_url: 'http://example.com/3',
        metadata: {},
        owner_user_id: forbes.id,
      },
      {
        cdn_url: 'http://example.com/4',
        metadata: {},
        owner_user_id: ellie.id,
        caption: null,
      },
    ),
  );
  const photoRecords = await db.query(
    photos.find({owner_user_id: forbes.id}).orderByAsc('cdn_url').limit(2),
  );
  expect(photoRecords.map((p) => p.cdn_url)).toMatchInlineSnapshot(`
    [
      "http://example.com/1",
      "http://example.com/2",
    ]
  `);

  const photoRecordsDesc = await db.query(
    photos.find({owner_user_id: forbes.id}).orderByDesc('cdn_url').limit(2),
  );
  expect(photoRecordsDesc.map((p) => p.cdn_url)).toMatchInlineSnapshot(`
    [
      "http://example.com/3",
      "http://example.com/2",
    ]
  `);
  expect(await db.queryOne(users.find({id: ellie.id}))).toEqual(ellie);

  const updated = await db.query(
    photos
      .update({cdn_url: 'http://example.com/1'}, {metadata: {rating: 5}})
      .returning('*'),
  );
  expect(updated.map((u) => [u.cdn_url, u.metadata])).toMatchInlineSnapshot(`
    [
      [
        "http://example.com/1",
        {
          "rating": 5,
        },
      ],
    ]
  `);

  const [forbes2, john] = await db.query(
    users
      .insert(
        {screen_name: 'Forbes', bio: 'Author of @databases'},
        {screen_name: 'John', bio: 'Just a random name'},
      )
      .onConflict(`screen_name`)
      .doUpdate()
      .returning('*'),
  );
  expect(forbes2.id).toBe(forbes.id);
  expect([forbes2.bio, john.bio]).toMatchInlineSnapshot(`
    [
      "Author of @databases",
      "Just a random name",
    ]
  `);

  await db.query(photos.delete({cdn_url: 'http://example.com/2'}));

  expect(
    (await db.query(photos.find().orderByAsc('cdn_url'))).map((u) => u.cdn_url),
  ).toMatchInlineSnapshot(`
    [
      "http://example.com/1",
      "http://example.com/3",
      "http://example.com/4",
    ]
  `);

  const insertOrIgnoreResults = await db.query(
    users
      .insert(
        {screen_name: 'John', bio: 'Updated bio'},
        {screen_name: 'Martin', bio: 'Updated bio'},
      )
      .onConflictDoNothing()
      .returning('*'),
  );
  expect(insertOrIgnoreResults.length).toBe(1);
  const [martin] = insertOrIgnoreResults;
  expect(martin.screen_name).toBe('Martin');
  expect(martin.bio).toBe('Updated bio');

  expect(
    (await db.queryOne(users.find().orderByAsc('screen_name').first()))
      ?.screen_name,
  ).toMatchInlineSnapshot(`"Ellie"`);
  expect(
    (await db.queryOne(users.find().orderByDesc('screen_name').first()))
      ?.screen_name,
  ).toMatchInlineSnapshot(`"Martin"`);

  expect(
    (await db.query(users.find().orderByAsc('screen_name'))).map((u) => [
      u.screen_name,
      u.bio,
    ]),
  ).toMatchInlineSnapshot(`
    [
      [
        "Ellie",
        null,
      ],
      [
        "Forbes",
        "Author of @databases",
      ],
      [
        "John",
        "Just a random name",
      ],
      [
        "Martin",
        "Updated bio",
      ],
    ]
  `);

  await db.query(
    photos.update({cdn_url: 'http://example.com/3'}, {caption: 'Hello World'}),
  );
  expect(await db.query(photos.find({caption: null}).orderByAsc('id'))).toEqual(
    (await db.query(photos.find().orderByAsc('id'))).filter(
      (p) => p.caption === null,
    ),
  );
  expect(
    (await db.query(photos.find({caption: null}).orderByAsc('id'))).map(
      (p) => ({
        caption: p.caption,
        cdn_url: p.cdn_url,
      }),
    ),
  ).toMatchInlineSnapshot(`
    [
      {
        "caption": null,
        "cdn_url": "http://example.com/1",
      },
      {
        "caption": null,
        "cdn_url": "http://example.com/4",
      },
    ]
  `);
});

test('uses tableId in custom queries', async () => {
  const result = await db.query(sql`
    SELECT p.cdn_url, u.screen_name FROM ${photos.tableId} AS p
    JOIN ${users.tableId} AS u
    ON p.owner_user_id = u.id
  `);

  // Based on the data inserted in the previous test
  expect(result).toHaveLength(3);
  expect(result).toContainEqual({
    cdn_url: 'http://example.com/1',
    screen_name: 'Forbes',
  });
});

test('insert or update', async () => {
  const time1 = new Date('2021-01-10T11:00:00.000Z');
  const time2 = new Date('2021-01-10T20:00:00.000Z');
  const time3 = new Date('2021-01-10T23:00:00.000Z');

  const USER_A = 'insert_or_update_a';
  const USER_B = 'insert_or_update_b';

  function exp(user: any, {created, updated}: {created: Date; updated: Date}) {
    expect({
      created: user.created_at.toISOString(),
      updated: user.updated_at.toISOString(),
    }).toEqual({
      created: created.toISOString(),
      updated: updated.toISOString(),
    });
  }

  const [userA1] = await db.query(
    users
      .insert({screen_name: USER_A, created_at: time1, updated_at: time1})
      .returning('*'),
  );
  exp(userA1, {created: time1, updated: time1});
  const [userA2, userB2] = await db.query(
    users
      .insert(
        {screen_name: USER_A, created_at: time2, updated_at: time2},
        {screen_name: USER_B, created_at: time2, updated_at: time2},
      )
      .onConflict(`screen_name`)
      .doUpdate(`screen_name`, `updated_at`)
      .returning('*'),
  );
  exp(userA2, {created: time1, updated: time2});
  exp(userB2, {created: time2, updated: time2});

  const [userA3, userB3] = await db.query(
    users
      .insert(
        {screen_name: USER_A, created_at: time3, updated_at: time3},
        {screen_name: USER_B, created_at: time3, updated_at: time3},
      )
      .onConflict(`screen_name`)
      .doUpdate(`updated_at`)
      .returning('*'),
  );
  exp(userA3, {created: time1, updated: time3});
  exp(userB3, {created: time2, updated: time3});
});

test('queryOneRequired', async () => {
  await expect(
    db.queryOneRequired(users.find({id: 10_000_000})),
  ).rejects.toMatchInlineSnapshot(
    `[NoResultFoundError: No results matched this query on users.]`,
  );
  await expect(
    db.queryOneRequired(users.find({id: anyOf([])})),
  ).rejects.toMatchInlineSnapshot(
    `[NoResultFoundError: No results matched this query on users.]`,
  );
});

test('ensure table API is cached', () => {
  const api = defineTables<Schema>();
  expect(api.users).toBe(api.users);
});
