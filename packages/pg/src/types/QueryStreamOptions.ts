export const DEFAULT_BATCH_SIZE = 128;
export default interface QueryStreamOptions {
  /**
   * The batch size is the number of records to fetch in each
   * round trip to the backend.
   *
   * @default 128
   */
  readonly batchSize?: number;
  /**
   * The high water mark determines how many records we can
   * buffer from the database before attempting to slow down
   * the stream to wait for the consumer to catch up.
   *
   * @default emitBatches ? 2 : batchSize * 2
   */
  readonly highWaterMark?: number;
  /**
   * Emit an array for each batch, rather than individual records
   *
   * @default false
   */
  readonly emitBatches?: boolean;
}
export function getStreamHighWaterMark(
  options: QueryStreamOptions | undefined,
): number {
  return (
    options?.highWaterMark ??
    (options?.emitBatches ? 2 : (options?.batchSize ?? DEFAULT_BATCH_SIZE) * 2)
  );
}
