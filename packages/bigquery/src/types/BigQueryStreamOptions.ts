export default interface BigQueryStreamOptions {
  /**
   * How many results to fetch per page.
   *
   * @default 1,000
   */
  pageSize?: number;
  /**
   * How many records to queue before pausing the reading.
   *
   * @default pageSize + 1
   */
  highWaterMark?: number;
}
