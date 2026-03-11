import {Readable} from 'stream';
import connect, {sql, Queryable} from '..';
import QueryStreamOptions from '../types/QueryStreamOptions';
import {randomInt} from 'crypto';

vi.setConfig({testTimeout: 30_000});
const BATCH_COUNT = 10;
const BATCH_SIZE = 1000;

test(`streaming`, async () => {
  const db = connect({poolSize: 1, bigIntMode: 'number'});

  const allValues: number[] = [];

  await db.query(sql`CREATE SCHEMA streaming_test`);
  await db.query(
    sql`CREATE TABLE streaming_test.values (id BIGINT NOT NULL PRIMARY KEY);`,
  );
  for (let batch = 0; batch < BATCH_COUNT; batch++) {
    const batchValues = [];
    for (let i = 0; i < BATCH_SIZE; i++) {
      const value = batch * BATCH_SIZE + i;
      batchValues.push(value);
      allValues.push(value);
    }
    await db.query(sql`
      INSERT INTO streaming_test.values (id)
      VALUES ${sql.join(
        batchValues.map((v) => sql`(${v})`),
        sql`,`,
      )};
    `);
  }

  // Run it a few times to check connections are handled correctly
  for (let i = 0; i < 3; i++) {
    const results: number[] = [];
    const stream: ReadableStream<any> = db.queryStream(
      sql`SELECT * FROM streaming_test.values`,
      {batchSize: 100},
    );

    // @ts-expect-error - ReadableStream is iterable, but TypeScript doesn't always know that.
    for await (const {id} of stream) {
      results.push(id);
    }

    expect(results).toEqual(allValues);
  }
  await db.dispose();
});

async function gatherResults(stream: ReadableStream<{id: number}>) {
  const results: number[] = [];
  // tslint:disable-next-line
  for await (const {id} of stream) {
    results.push(id);
  }
  return results;
}
async function gatherNodeResults(stream: ReadableStream<{id: number}>) {
  const results: number[] = [];
  await new Promise<void>((resolve, reject) => {
    Readable.fromWeb(stream as any, {objectMode: true})
      .on('data', (data) => results.push(data.id))
      .on('error', reject)
      .on('end', resolve);
  });
  return results;
}
let passing = true;
function addTests(
  name: string,
  withConnection: <T>(fn: (db: Queryable) => Promise<T>) => Promise<T>,
) {
  const doTest = async (
    gatherResults: (stream: ReadableStream<{id: number}>) => Promise<number[]>,
    options?: QueryStreamOptions,
  ) => {
    if (!passing) {
      throw new Error('An earlier test already failed');
    }
    passing = false;
    const results = await withConnection(
      async (db) =>
        await gatherResults(
          db.queryStream(sql`SELECT * FROM streaming_test.values`, options),
        ),
    );
    expect(results.length).toEqual(allValues.length);
    expect(results).toEqual(allValues);
    passing = true;
  };
  test(`${name} - await streaming limited number of results`, async () => {
    if (!passing) {
      throw new Error('An earlier test already failed');
    }
    passing = false;
    for (let i = 0; i < 100; i++) {
      const results: number[] = [];
      await withConnection(async (db) => {
        // tslint:disable-next-line
        for await (const {id} of db.queryStream(
          sql`SELECT * FROM streaming_test.values`,
          {batchSize: 10, highWaterMark: 10},
        )) {
          results.push(id);
          if (results.length === 100) {
            break;
          }
        }
      });
      expect(results.length).toEqual(100);
      expect(results).toEqual(allValues.slice(0, 100));
    }
    passing = true;
  });
  test(`${name} - await streaming batches`, async () => {
    if (!passing) {
      throw new Error('An earlier test already failed');
    }
    passing = false;
    const results: number[] = [];
    await withConnection(async (db) => {
      // tslint:disable-next-line
      for await (const batch of db.queryStream(
        sql`SELECT * FROM streaming_test.values`,
        {batchSize: 100, highWaterMark: 2, emitBatches: true},
      )) {
        expect(batch.length).toBe(100);
        results.push(...batch.map((r: {id: number}) => r.id));
      }
    });
    expect(results.length).toEqual(allValues.length);
    expect(results).toEqual(allValues);
    passing = true;
  });
  test(`${name} - await streaming`, async () => {
    await doTest(gatherResults);
    await doTest(gatherResults, {
      batchSize: 1,
      highWaterMark: 0,
    });
    await doTest(gatherResults, {
      batchSize: 100_000,
      highWaterMark: 100_000,
    });
    for (let i = 0; i < 100; i++) {
      await doTest(gatherResults, {
        batchSize: randomInt(1, 10_000),
        highWaterMark: randomInt(0, 10_000),
      });
    }
  });
  test(`${name} - node streaming`, async () => {
    await doTest(gatherNodeResults);
    await doTest(gatherNodeResults, {
      batchSize: 1,
      highWaterMark: 0,
    });
    await doTest(gatherNodeResults, {
      batchSize: 100_000,
      highWaterMark: 100_000,
    });
    for (let i = 0; i < 100; i++) {
      await doTest(gatherNodeResults, {
        batchSize: randomInt(1, 10_000),
        highWaterMark: randomInt(0, 10_000),
      });
    }
  });
}

addTests('ConnectionPool', (fn) => fn(db));

addTests('Connection', (fn) => db.task((connection) => fn(connection)));

addTests('Transaction', (fn) => db.tx((transaction) => fn(transaction)));
