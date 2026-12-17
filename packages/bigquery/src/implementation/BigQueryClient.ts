import sql, {SqlApi, SqlQuery} from '@databases/sql';
import {BigQuery} from '@google-cloud/bigquery';
import BigQueryClient from '../types/BigQueryClient';
import BigQueryDriver from './BigQueryDriver';
import BigQueryDatasetImplementation from './BigQueryDataset';
import BigQueryDataset from '../types/BigQueryDataset';
import BigQueryStreamOptions from '../types/BigQueryStreamOptions';

export default class BigQueryClientImplementation implements BigQueryClient {
  public readonly sql: SqlApi = sql;
  private readonly _client: BigQuery;
  private readonly _driver: BigQueryDriver;
  constructor(client: BigQuery, driver: BigQueryDriver) {
    this._client = client;
    this._driver = driver;
  }
  private readonly _createQueryJob = async (q: {
    query: string;
    params: any;
  }) => {
    const [job] = await this._client.createQueryJob(q);
    return job;
  };

  async query<T>(query: SqlQuery<T>): Promise<T[]> {
    return await this._driver.query(query, this._createQueryJob);
  }

  queryStream<T>(
    query: SqlQuery<T>,
    options: BigQueryStreamOptions = {},
  ): ReadableStream<T> {
    return this._driver.queryStream(query, options, this._createQueryJob);
  }

  dataset(name: string): BigQueryDataset {
    return new BigQueryDatasetImplementation(
      this._client.dataset(name),
      this._driver,
    );
  }
}
