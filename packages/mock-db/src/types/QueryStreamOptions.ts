export default interface QueryStreamOptions {
  /**
   * The high water mark determines how many records we can
   * buffer from the database before attempting to slow down
   * the stream to wait for the consumer to catch up.
   *
   * @default 256
   */
  readonly highWaterMark?: number;
}

export function getStreamHighWaterMark(
  options: QueryStreamOptions | undefined,
): number {
  return options?.highWaterMark ?? 256;
}
