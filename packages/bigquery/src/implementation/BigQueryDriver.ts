import {escapeMySqlIdentifier} from '@databases/escape-identifier';
import splitSqlQuery from '@databases/split-sql-query';
import {FormatConfig, isSqlQuery, SQLQuery} from '@databases/sql';
import {Job, QueryResultsOptions} from '@google-cloud/bigquery';
import BigQueryStreamOptions, {
  DEFAULT_PAGE_SIZE,
  getStreamHighWaterMark,
} from '../types/BigQueryStreamOptions';
const {codeFrameColumns} = require('@babel/code-frame');

const bqFormat: FormatConfig = {
  escapeIdentifier: (str) => escapeMySqlIdentifier(str),
  formatValue: (value) => ({placeholder: `?`, value}),
};

export type CreateQueryJob = (q: {query: string; params: any}) => Promise<Job>;

export default class BigQueryDriver {
  private readonly _options: QueryResultsOptions;
  constructor(options: QueryResultsOptions) {
    this._options = options;
  }

  async query(
    query: SQLQuery | SQLQuery[],
    createQueryJob: CreateQueryJob,
  ): Promise<any[]> {
    const executeQuery = async (query: SQLQuery) => {
      const {text, values} = query.format(bqFormat);
      const job = await handleError(
        async () => await createQueryJob({query: text, params: values}),
        text,
      );
      const results = await handleError(
        async () => await job.getQueryResults({...this._options}),
        text,
      );
      return results[0];
    };
    if (Array.isArray(query)) {
      if (!query.every(isSqlQuery)) {
        throw new Error('Expected query to be an SQLQuery');
      }
      const results = new Array(query.length);
      for (let i = 0; i < query.length; i++) {
        results[i] = await executeQuery(query[i]);
      }
      return results;
    }
    if (!isSqlQuery(query)) {
      throw new Error('Expected query to be an SQLQuery');
    }
    const queries = splitSqlQuery(query);
    if (queries.length === 0) {
      return [];
    }
    for (let i = 0; i < queries.length - 1; i++) {
      await executeQuery(queries[i]);
    }
    const results = await executeQuery(queries[queries.length - 1]);
    return results;
  }

  queryStream(
    query: SQLQuery,
    options: BigQueryStreamOptions,
    createQueryJob: CreateQueryJob,
  ): ReadableStream<any> {
    if (!isSqlQuery(query)) {
      throw new Error('Expected query to be an SQLQuery');
    }
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    const highWaterMark = getStreamHighWaterMark(options);
    const {text, values} = query.format(bqFormat);
    let job: Job;
    let currentPage: QueryResultsOptions = {
      ...this._options,
      autoPaginate: false,
      maxResults: pageSize,
    };
    let isCancelled = false;
    return new ReadableStream(
      {
        async start() {
          job = await handleError(
            async () => await createQueryJob({query: text, params: values}),
            text,
          );
        },
        async pull(controller) {
          const results = await handleError(
            async () => await job.getQueryResults(currentPage),
            text,
          );
          if (isCancelled) return;
          const records = results[0];
          if (records.length) {
            if (options.emitBatches) {
              controller.enqueue(records);
            } else {
              for (const record of records) {
                controller.enqueue(record);
              }
            }
          }
          const nextPage = results[1];
          if (nextPage) {
            currentPage = nextPage;
          } else {
            controller.close();
          }
        },
        cancel() {
          isCancelled = true;
        },
      },
      {
        highWaterMark,
      },
    );
  }
}

export async function handleError<T>(
  fn: () => Promise<T>,
  queryText: string,
): Promise<T> {
  try {
    return await fn();
  } catch (ex) {
    return throwError(ex, queryText);
  }
}
export function throwError(err: any, queryText?: string): never {
  if (!err) throw new Error(`unknown error`);
  if (err.name === `PartialFailureError`) {
    for (const rowError of err.errors) {
      for (const fieldError of rowError.errors) {
        if (fieldError.message) {
          throw Object.assign(new Error(fieldError.message), {
            reason: fieldError.reason,
            row: rowError.row,
            errors: err.errors,
          });
        }
      }
    }
  }
  const match =
    queryText &&
    typeof err.message === `string` &&
    /\[(\d+)\:(\d+)\]$/.exec(err.message);

  if (match) {
    const {message, ...rest} = err;
    const line = parseInt(match[1], 10);
    const column = parseInt(match[2], 10) - 1;
    const start = {line, column};

    throw Object.assign(
      new Error(`${err.message}\n\n${codeFrameColumns(queryText, {start})}\n`),
      rest,
    );
  }
  throw err;
}
