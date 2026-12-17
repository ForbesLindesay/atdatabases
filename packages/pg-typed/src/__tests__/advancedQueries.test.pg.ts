import connect, {FormattedQuery, sql} from '@databases/pg';
import Schema from './__generated__';
import defineTables, {
  allOf,
  and,
  anyOf,
  caseInsensitive,
  greaterThan,
  inQueryResults,
  jsonPath,
  lessThan,
  not,
  or,
} from '..';
import User from './__generated__/users';

const {users, photos} = defineTables<Schema>({
  schemaName: 'typed_queries_advanced_tests',
  databaseSchema: require('./__generated__/schema.json'),
});

let queries: FormattedQuery[] = [];
const db = connect({
  bigIntMode: 'number',
  onQueryStart(_q, q) {
    queries.push({
      text: q.text.split(`"typed_queries_advanced_tests".`).join(``),
      values: q.values,
    });
  },
});
function expectQueries(fn: () => Promise<void>) {
  return expect(
    (async () => {
      try {
        queries = [];
        await fn();
        return queries;
      } catch (ex) {
        console.error(queries);
        throw ex;
      }
    })(),
  ).resolves;
}

afterAll(async () => {
  await db.dispose();
});

test('create schema', async () => {
  await db.query(sql`
    DROP TABLE IF EXISTS typed_queries_advanced_tests.photos;
    DROP TABLE IF EXISTS typed_queries_advanced_tests.users;
    DROP SCHEMA IF EXISTS typed_queries_advanced_tests;
  `);
  await db.query(sql`CREATE SCHEMA typed_queries_advanced_tests`);
  await db.query(
    sql`
      CREATE TABLE typed_queries_advanced_tests.users (
        id BIGSERIAL NOT NULL PRIMARY KEY,
        screen_name TEXT UNIQUE NOT NULL,
        bio TEXT,
        age INT,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
      );
      CREATE TABLE typed_queries_advanced_tests.photos (
        id BIGSERIAL NOT NULL PRIMARY KEY,
        owner_user_id BIGINT NOT NULL REFERENCES typed_queries_advanced_tests.users(id),
        cdn_url TEXT NOT NULL,
        caption TEXT NULL,
        metadata JSONB NOT NULL,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
      );
    `,
  );
});

test('create users', async () => {
  const [forbes, ellie] = await db.query(
    users
      .insert({screen_name: 'Forbes'}, {screen_name: 'Ellie'})
      .returning('*'),
  );
  await expect(
    db.queryOne(users.find({screen_name: not('Ellie')})),
  ).resolves.toEqual(forbes);
  await expect(
    db.queryOne(users.find({screen_name: not('Forbes')})),
  ).resolves.toEqual(ellie);

  await expect(
    db.query(
      users
        .find({screen_name: anyOf(['Forbes', 'Ellie'])})
        .orderByDesc('screen_name'),
    ),
  ).resolves.toEqual([forbes, ellie]);

  await expect(
    db.query(
      users
        .find({screen_name: anyOf(new Set(['Forbes', 'Ellie']))})
        .orderByDesc('screen_name'),
    ),
  ).resolves.toEqual([forbes, ellie]);

  await expect(
    db.query(
      users
        .find({screen_name: not(anyOf(['Forbes', 'Ellie']))})
        .orderByDesc('screen_name'),
    ),
  ).resolves.toEqual([]);

  await expect(
    db.query(users.find({screen_name: anyOf([])}).orderByDesc('screen_name')),
  ).resolves.toEqual([]);

  await expect(
    db.query(
      users
        .find({screen_name: greaterThan('Forbes')})
        .orderByDesc('screen_name'),
    ),
  ).resolves.toEqual([]);
  await expect(
    db.query(
      users.find({screen_name: lessThan('Forbes')}).orderByDesc('screen_name'),
    ),
  ).resolves.toEqual([ellie]);

  await expect(
    db.query(
      users
        .find({screen_name: greaterThan('Ellie')})
        .orderByDesc('screen_name'),
    ),
  ).resolves.toEqual([forbes]);
  await expect(
    db.query(
      users.find({screen_name: lessThan('Ellie')}).orderByDesc('screen_name'),
    ),
  ).resolves.toEqual([]);

  await expect(
    db.query(
      users
        .find({
          screen_name: anyOf([greaterThan('Ellie'), lessThan('Forbes')]),
        })
        .orderByDesc('screen_name'),
    ),
  ).resolves.toEqual([forbes, ellie]);

  await expect(
    db.query(
      users
        .find({
          screen_name: anyOf([lessThan('Ellie'), greaterThan('Forbes')]),
        })
        .orderByDesc('screen_name'),
    ),
  ).resolves.toEqual([]);

  await expect(
    db.query(
      users
        .find({
          id: inQueryResults(
            sql`SELECT id FROM typed_queries_advanced_tests.users WHERE screen_name = 'Ellie'`,
          ),
        })
        .orderByDesc('screen_name'),
    ),
  ).resolves.toEqual([ellie]);
  await expect(
    db.query(
      users
        .find({
          id: not(
            inQueryResults(
              sql`SELECT id FROM typed_queries_advanced_tests.users WHERE screen_name = 'Ellie'`,
            ),
          ),
        })
        .orderByDesc('screen_name'),
    ),
  ).resolves.toEqual([forbes]);

  // Pick<User, "screen_name" | "age">[]
  const subsetOfFields = await db.query(
    users.find().select('screen_name', 'age').orderByDesc('screen_name'),
  );
  expect(subsetOfFields).toEqual([
    {screen_name: 'Forbes', age: null},
    {screen_name: 'Ellie', age: null},
  ]);
});

test('JSON values can be of any type', async () => {
  const [user] = await db.query(
    users.insert({screen_name: 'photo-owner'}).returning('*'),
  );
  const inserted = await db.query(
    photos
      .insert(
        {
          cdn_url: 'http://example.com/a',
          metadata: 'A " string',
          owner_user_id: user.id,
        },
        {
          cdn_url: 'http://example.com/b',
          metadata: 42,
          owner_user_id: user.id,
        },
        {
          cdn_url: 'http://example.com/c',
          metadata: true,
          owner_user_id: user.id,
        },
        {
          cdn_url: 'http://example.com/d',
          metadata: [1, 2, 3],
          owner_user_id: user.id,
        },
        {
          cdn_url: 'http://example.com/e',
          metadata: ['foo', 'bar', 'baz'],
          owner_user_id: user.id,
        },
        {
          cdn_url: 'http://example.com/f',
          metadata: {whatever: 'this is GREAT'},
          owner_user_id: user.id,
        },
        {
          cdn_url: 'http://example.com/g',
          metadata: {
            whatever: 'this is GREAT',
            also: {this: 'is super GREAT'},
          },
          owner_user_id: user.id,
        },
      )
      .returning('*'),
  );
  expect(inserted.map((img) => [img.cdn_url, img.metadata])).toEqual([
    ['http://example.com/a', 'A " string'],
    ['http://example.com/b', 42],
    ['http://example.com/c', true],
    ['http://example.com/d', [1, 2, 3]],
    ['http://example.com/e', ['foo', 'bar', 'baz']],
    ['http://example.com/f', {whatever: 'this is GREAT'}],
    [
      'http://example.com/g',
      {whatever: 'this is GREAT', also: {this: 'is super GREAT'}},
    ],
  ]);

  expect(
    await db.query(
      photos
        .find({
          metadata: anyOf([
            jsonPath(['1'], 2),
            allOf([
              jsonPath(['whatever'], caseInsensitive('this is great')),
              jsonPath(['also', 'this'], caseInsensitive('is super great')),
            ]),
          ]),
        })
        .orderByAsc(`cdn_url`)
        .select(`cdn_url`, `metadata`),
    ),
  ).toEqual([
    {
      cdn_url: 'http://example.com/d',
      metadata: [1, 2, 3],
    },
    {
      cdn_url: 'http://example.com/g',
      metadata: {
        also: {this: 'is super GREAT'},
        whatever: 'this is GREAT',
      },
    },
  ]);

  expect(
    await db.query(
      photos
        .find(
          or(
            {
              cdn_url: anyOf(['http://example.com/d', 'http://example.com/g']),
              metadata: jsonPath(['1'], 2),
            },
            {
              cdn_url: 'http://example.com/f',
              metadata: jsonPath(
                ['whatever'],
                caseInsensitive('this is great'),
              ),
            },
          ),
        )
        .orderByAsc(`cdn_url`)
        .select(`cdn_url`, `metadata`),
    ),
  ).toEqual([
    {
      cdn_url: 'http://example.com/d',
      metadata: [1, 2, 3],
    },
    {
      cdn_url: 'http://example.com/f',
      metadata: {whatever: 'this is GREAT'},
    },
  ]);
});

test('sub queries', async () => {
  const expectedUser = await db.queryOneRequired(
    users.find({screen_name: 'photo-owner'}),
  );

  await expectQueries(async () => {
    const usersWithPhotos = await db.query(
      users.find({
        id: photos.key(`owner_user_id`, {}),
      }),
    );
    expect(usersWithPhotos).toEqual([expectedUser]);
  }).toEqual([
    {
      text: `SELECT * FROM "users" WHERE "id" IN (SELECT "owner_user_id" FROM "photos")`,
      values: [],
    },
  ]);

  await expectQueries(async () => {
    const noUsersWithQuery = await db.query(
      users.find({
        id: photos.key(`owner_user_id`, {id: -1}),
      }),
    );
    expect(noUsersWithQuery).toEqual([]);
  }).toEqual([
    {
      text: `SELECT * FROM "users" WHERE "id" IN (SELECT "owner_user_id" FROM "photos" WHERE "id" = $1)`,
      values: [-1],
    },
  ]);

  await expectQueries(async () => {
    const noUsersWithoutNeedingQuery = await db.query(
      users.find({
        id: photos.key(`owner_user_id`, {id: allOf([1, 2])}),
      }),
    );
    expect(noUsersWithoutNeedingQuery).toEqual([]);
  }).toEqual([]);
});

test('case insensitive', async () => {
  const USER_NAME_A = `USERwithMIXEDcaseNAME_A`;
  const USER_NAME_B = `USERwithMIXEDcaseNAME_B`;
  const [USER_A, USER_B] = await db.query(
    users
      .insert(
        {screen_name: 'userWITHmixedCASEname_A', age: 1},
        {screen_name: 'userWITHmixedCASEname_B', age: 2},
      )
      .returning('*'),
  );

  expect(
    await db.query(
      users.find({screen_name: anyOf([USER_NAME_A, USER_NAME_B])}),
    ),
  ).toEqual([]);

  await expectQueries(async () => {
    expect(
      await db.query(
        users.find({
          screen_name: anyOf([
            caseInsensitive(USER_NAME_A),
            caseInsensitive(USER_NAME_B),
          ]),
        }),
      ),
    ).toEqual([USER_A, USER_B]);
  }).toEqual([
    {
      text: `SELECT * FROM "users" WHERE LOWER(CAST("screen_name" AS TEXT)) = ANY($1)`,
      values: [['userwithmixedcasename_a', 'userwithmixedcasename_b']],
    },
  ]);

  await expectQueries(async () => {
    expect(
      await db.query(
        users.find({
          screen_name: caseInsensitive(anyOf([USER_NAME_A, USER_NAME_B])),
        }),
      ),
    ).toEqual([USER_A, USER_B]);
  }).toEqual([
    {
      text: `SELECT * FROM "users" WHERE LOWER(CAST("screen_name" AS TEXT)) = ANY($1)`,
      values: [['userwithmixedcasename_a', 'userwithmixedcasename_b']],
    },
  ]);

  await expectQueries(async () => {
    expect(
      await db.query(
        users.find({
          screen_name: anyOf([
            caseInsensitive(USER_NAME_A),
            caseInsensitive(USER_NAME_B),
          ]),
          age: allOf([not(1), not(3)]),
        }),
      ),
    ).toEqual([USER_B]);
  }).toEqual([
    {
      text: `SELECT * FROM "users" WHERE LOWER(CAST("screen_name" AS TEXT)) = ANY($1) AND NOT ("age" = ANY($2))`,
      values: [
        ['userwithmixedcasename_a', 'userwithmixedcasename_b'],
        [1, 3],
      ],
    },
  ]);

  await expectQueries(async () => {
    expect(
      await db.query(
        users.find(
          and<User>(
            {
              screen_name: anyOf([
                caseInsensitive(USER_NAME_A),
                caseInsensitive(USER_NAME_B),
              ]),
              age: anyOf([not(1), not(2)]),
            },
            {
              age: anyOf([not(greaterThan(5)), not(lessThan(10))]),
            },
          ),
        ),
      ),
    ).toEqual([USER_A, USER_B]);
  }).toEqual([
    {
      text: `SELECT * FROM "users" WHERE LOWER(CAST("screen_name" AS TEXT)) = ANY($1) AND NOT (("age" > $2 AND "age" < $3))`,
      values: [['userwithmixedcasename_a', 'userwithmixedcasename_b'], 5, 10],
    },
  ]);
});
