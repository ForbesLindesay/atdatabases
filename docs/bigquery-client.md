---
id: bigquery-client
title: BigQuery Node.js Client
sidebar_label: Client
---

To access BigQuery, you will need to create a BigQueryClient.

### `BigQueryClient.query<T>(SqlQuery<T>): Promise<T[]>`

Run an SQL Query and get a promise for an array of results.

### `BigQueryClient.queryStream<T>(SqlQuery<T>, options?): ReadableStream<T>`

Run an SQL Query and get a readable stream of the results. e.g.

```js
for await (const record of db.queryStream(sql`SELECT * FROM massive_table`)) {
  console.log(result);
}
```

You can pass `{emitBatches: true}` to get each page of records as an array, which can be more efficient than processing one record at a time:

```js
for await (const batch of db.queryStream(sql`SELECT * FROM massive_table`, {
  emitBatches: true,
})) {
  console.log(batch); // an array of records
}
```

#### Options

- `pageSize` - how many results to fetch per page (defaults to `1,000`)
- `highWaterMark` - how many records to queue before pausing the stream to wait for the consumer to catch up (defaults to `2 * pageSize`, or `2` if `emitBatches` is `true`)
- `emitBatches` - emit each page as an array of records, rather than emitting individual records (defaults to `false`)

### `BigQueryClient.dataset(name): BigQueryDataSet`

Get a BigQuery API that's scoped to a dataset.
