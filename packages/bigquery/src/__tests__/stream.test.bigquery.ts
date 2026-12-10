import {Readable} from 'stream';
import connect, {sql, BigQueryTableType, BigQueryPartitionType} from '..';

// TO test locally, you must run both these commands:
//
// gcloud init
// gcloud auth application-default login

const testRunId = new Date().toISOString().replace(/[^0-9]/g, ``);
const streamTableName = `stream_table_${testRunId}`;

const db = connect({location: `EU`, projectId: `forbeslindesay`});

const STREAM_ROW_COUNT = 5_000;

test(`create a table`, async () => {
  await db.dataset(`atdatabases_test`).createTable(streamTableName, {
    type: BigQueryTableType.Table,
    fields: [
      {name: `id`, type: `INT64`},
      {name: `value`, type: `STRING`},
    ],
    partition: {
      type: BigQueryPartitionType.Range,
      start: 0,
      interval: 1_000,
      end: STREAM_ROW_COUNT,
      field: `id`,
    },
  });
});

test(`insert big records`, async () => {
  const records = [];
  for (let i = 0; i < STREAM_ROW_COUNT; i++) {
    records.push({id: `${i}`, value: `The value is ${i}`});
  }
  await db.dataset(`atdatabases_test`).table(streamTableName).insert(records);
});

test(`wait`, async () => {
  // BigQuery is not transactional. We cannot guarantee that the records we wrote will be immediately available
  await new Promise((resolve) => setTimeout(resolve, 2000));
});

test(`modern stream in batches`, async () => {
  let i = 0;
  // tslint:disable-next-line
  for await (const batch of db.queryStream(
    sql`SELECT * FROM ${sql.ident(`atdatabases_test`, streamTableName)}`,
    {emitBatches: true},
  )) {
    expect(batch.length).toBe(1_000);
    for (const row of batch) {
      i++;
      expect(row.value).toBe(`The value is ${row.id.value}`);
    }
  }
  expect(i).toBe(STREAM_ROW_COUNT);
});

test(`modern stream`, async () => {
  let i = 0;
  // tslint:disable-next-line
  for await (const row of db.queryStream(
    sql`SELECT * FROM ${sql.ident(`atdatabases_test`, streamTableName)}`,
  )) {
    i++;
    expect(row.value).toBe(`The value is ${row.id.value}`);
  }
  expect(i).toBe(STREAM_ROW_COUNT);
});

test(`node.js stream`, async () => {
  let i = 0;
  await new Promise<void>((resolve, reject) => {
    Readable.fromWeb(
      db.queryStream(
        sql`SELECT * FROM ${sql.ident(`atdatabases_test`, streamTableName)}`,
      ) as any,
      {objectMode: true},
    )
      .on(`data`, (row) => {
        i++;
        expect(row.value).toBe(`The value is ${row.id.value}`);
      })
      .on(`error`, (err) => reject(err))
      .on(`end`, () => resolve());
  });
  expect(i).toBe(STREAM_ROW_COUNT);
});
