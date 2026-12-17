import connect from '..';
import sql, {isSqlQuery, SqlQuery} from '@databases/sql';

vi.setConfig({testTimeout: 30_000});

test('logging', async () => {
  const events: string[] = [];
  const eventCatcher =
    (name: string) =>
    (query: SqlQuery, ...args: any[]) => {
      expect(isSqlQuery(query)).toBe(true);
      events.push(
        `${name}(SqlQuery, ${args
          .map((a) =>
            a instanceof Error ? a.message : JSON.stringify(a, null, '  '),
          )
          .join(', ')
          // .replace(/\\n/g, '\n')
          .replaceAll('"', `'`)
          .replaceAll(/\n/gm, '\n  ')})`,
      );
    };

  const db = connect({
    bigIntMode: 'bigint',
    onQueryStart: eventCatcher('onQueryStart'),
    onQueryResults: eventCatcher('onQueryResults'),
    onQueryError: eventCatcher('onQueryError'),
  });
  await db.query(sql`CREATE SCHEMA logging`);
  await db.query(
    sql`
      CREATE TABLE logging.accounts (
        email TEXT NOT NULL PRIMARY KEY,
        balance BIGINT NOT NULL
      );
    `,
  );

  await db.query(sql`
    INSERT INTO logging.accounts (email, balance)
    VALUES
      (
        ${'forbes@lindesay.co.uk'},
        ${100}
      ),
      (
        ${'dee@lindesay.co.uk'},
        ${200}
      );
  `);

  await db.tx(async (db) => {
    await db.query(
      sql`UPDATE logging.accounts SET balance=${200} WHERE email=${'forbes@lindesay.co.uk'}`,
    );
    await db.query(
      sql`UPDATE logging.accounts SET balance=${100} WHERE email=${'dee@lindesay.co.uk'}`,
    );
  });
  await db.tx(async (db) => {
    await db.query(sql`
      UPDATE logging.accounts SET balance=${100} WHERE email=${'forbes@lindesay.co.uk'};
      UPDATE logging.accounts SET balance=${200} WHERE email=${'dee@lindesay.co.uk'};
    `);
  });
  await db.tx(async (db) => {
    await db.query(sql`
      UPDATE logging.accounts SET balance=${100} WHERE email=${'forbes@lindesay.co.uk'};
      UPDATE logging.accounts SET balance=${200} WHERE email=${'dee@lindesay.co.uk'};
    `);
  });
  await db
    .query(
      sql`UPDATE logging.accounts SET bal=${100} WHERE email=${'forbes@lindesay.co.uk'};`,
    )
    .then(
      () => {
        throw new Error('Expected an error to be thrown');
      },
      () => {
        // ignoring the error
      },
    );

  expect(events).toMatchInlineSnapshot(`
    [
      "onQueryStart(SqlQuery, {
        'text': 'CREATE SCHEMA logging',
        'values': []
      })",
      "onQueryResults(SqlQuery, {
        'text': 'CREATE SCHEMA logging',
        'values': []
      }, [])",
      "onQueryStart(SqlQuery, {
        'text': 'CREATE TABLE logging.accounts (\\n  email TEXT NOT NULL PRIMARY KEY,\\n  balance BIGINT NOT NULL\\n);',
        'values': []
      })",
      "onQueryResults(SqlQuery, {
        'text': 'CREATE TABLE logging.accounts (\\n  email TEXT NOT NULL PRIMARY KEY,\\n  balance BIGINT NOT NULL\\n);',
        'values': []
      }, [])",
      "onQueryStart(SqlQuery, {
        'text': 'INSERT INTO logging.accounts (email, balance)\\nVALUES\\n  (\\n    $1,\\n    $2\\n  ),\\n  (\\n    $3,\\n    $4\\n  );',
        'values': [
          'forbes@lindesay.co.uk',
          100,
          'dee@lindesay.co.uk',
          200
        ]
      })",
      "onQueryResults(SqlQuery, {
        'text': 'INSERT INTO logging.accounts (email, balance)\\nVALUES\\n  (\\n    $1,\\n    $2\\n  ),\\n  (\\n    $3,\\n    $4\\n  );',
        'values': [
          'forbes@lindesay.co.uk',
          100,
          'dee@lindesay.co.uk',
          200
        ]
      }, [])",
      "onQueryStart(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          200,
          'forbes@lindesay.co.uk'
        ]
      })",
      "onQueryResults(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          200,
          'forbes@lindesay.co.uk'
        ]
      }, [])",
      "onQueryStart(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          100,
          'dee@lindesay.co.uk'
        ]
      })",
      "onQueryResults(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          100,
          'dee@lindesay.co.uk'
        ]
      }, [])",
      "onQueryStart(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          100,
          'forbes@lindesay.co.uk'
        ]
      })",
      "onQueryResults(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          100,
          'forbes@lindesay.co.uk'
        ]
      }, [])",
      "onQueryStart(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          200,
          'dee@lindesay.co.uk'
        ]
      })",
      "onQueryResults(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          200,
          'dee@lindesay.co.uk'
        ]
      }, [])",
      "onQueryStart(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          100,
          'forbes@lindesay.co.uk'
        ]
      })",
      "onQueryResults(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          100,
          'forbes@lindesay.co.uk'
        ]
      }, [])",
      "onQueryStart(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          200,
          'dee@lindesay.co.uk'
        ]
      })",
      "onQueryResults(SqlQuery, {
        'text': 'UPDATE logging.accounts SET balance=$1 WHERE email=$2',
        'values': [
          200,
          'dee@lindesay.co.uk'
        ]
      }, [])",
      "onQueryStart(SqlQuery, {
        'text': 'UPDATE logging.accounts SET bal=$1 WHERE email=$2;',
        'values': [
          100,
          'forbes@lindesay.co.uk'
        ]
      })",
      "onQueryError(SqlQuery, {
        'text': 'UPDATE logging.accounts SET bal=$1 WHERE email=$2;',
        'values': [
          100,
          'forbes@lindesay.co.uk'
        ]
      }, column 'bal' of relation 'accounts' does not exist
      
      > 1 | UPDATE logging.accounts SET bal=$1 WHERE email=$2;
          |                             ^^^^^^^^
      )",
    ]
  `);

  await db.dispose();
});

const mockConsole = {
  log: vi.fn(),
};
test('docs examples - simple', async () => {
  const console = mockConsole;
  const db = connect({
    bigIntMode: 'bigint',
    onQueryStart: (_query, {text, values}) => {
      console.log(
        `${new Date().toISOString()} START QUERY ${text} - ${JSON.stringify(
          values,
        )}`,
      );
    },
    onQueryResults: (_query, {text}, results) => {
      console.log(
        `${new Date().toISOString()} END QUERY   ${text} - ${
          results.length
        } results`,
      );
    },
    onQueryError: (_query, {text}, err) => {
      console.log(
        `${new Date().toISOString()} ERROR QUERY ${text} - ${err.message}`,
      );
    },
  });

  await db.tx(async (db) => {
    await db.query(
      sql`UPDATE logging.accounts SET balance=${200} WHERE email=${'forbes@lindesay.co.uk'}`,
    );
    await db.query(
      sql`UPDATE logging.accounts SET balance=${100} WHERE email=${'dee@lindesay.co.uk'}`,
    );
  });

  await db.dispose();

  expect(console.log.mock.calls.length).toBe(4);
  console.log.mockClear();
});

test('docs examples - timing', async () => {
  const console = mockConsole;
  const startTimes = new Map<SqlQuery, number>();
  const db = connect({
    bigIntMode: 'bigint',
    onQueryStart: (query) => {
      startTimes.set(query, Date.now());
    },
    onQueryResults: (query, {text}) => {
      const start = startTimes.get(query);
      startTimes.delete(query);

      if (start) {
        console.log(`${text} - ${Date.now() - start}ms`);
      } else {
        console.log(`${text} - uknown duration`);
      }
    },
    onQueryError: (query, {text}, err) => {
      startTimes.delete(query);
      console.log(`${text} - ${err.message}`);
    },
  });

  await db.tx(async (db) => {
    await db.query(
      sql`UPDATE logging.accounts SET balance=${200} WHERE email=${'forbes@lindesay.co.uk'}`,
    );
    await db.query(
      sql`UPDATE logging.accounts SET balance=${100} WHERE email=${'dee@lindesay.co.uk'}`,
    );
  });

  await db.dispose();

  expect(console.log.mock.calls.length).toBe(2);
});
