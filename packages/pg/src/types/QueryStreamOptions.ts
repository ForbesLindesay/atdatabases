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
   * @default batchSize * 2
   */
  readonly highWaterMark?: number;
}
export function getStreamHighWaterMark(
  options: QueryStreamOptions | undefined,
) {
  return (
    options?.highWaterMark ?? (options?.batchSize ?? DEFAULT_BATCH_SIZE) * 2
  );
}
