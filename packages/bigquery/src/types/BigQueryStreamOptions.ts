export const DEFAULT_PAGE_SIZE = 1_000;

export default interface BigQueryStreamOptions {
  /**
   * How many results to fetch per page.
   *
   * @default 1,000
   */
  readonly pageSize?: number;
  /**
   * How many records to queue before pausing the reading.
   *
   * @default emitBatches ? 2 : pageSize * 2
   */
  readonly highWaterMark?: number;
  /**
   * Emit an array for each batch, rather than individual records
   *
   * @default false
   */
  readonly emitBatches?: boolean;
}
export function getStreamHighWaterMark(options: BigQueryStreamOptions): number {
  return (
    options.highWaterMark ??
    (options.emitBatches ? 2 : (options.pageSize ?? DEFAULT_PAGE_SIZE) * 2)
  );
}
