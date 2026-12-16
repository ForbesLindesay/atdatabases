export const POOL_RECORD_IDLE = 0;
export const POOL_RECORD_ACTIVE = 1;
export const POOL_RECORD_DISPOSED = 2;
export type PoolRecordState =
  | typeof POOL_RECORD_IDLE
  | typeof POOL_RECORD_ACTIVE
  | typeof POOL_RECORD_DISPOSED;

export default interface IPoolRecord<T> {
  state: PoolRecordState;
  connection: T | undefined;
  activateCount: number;
  shouldDestroy: boolean;
  idleTimeout: number | undefined;
}

export interface IIdlePoolRecord<T> extends IPoolRecord<T> {
  readonly state: typeof POOL_RECORD_IDLE;
  readonly connection: T;
}

export interface IActivePoolRecord<T> extends IPoolRecord<T> {
  readonly state: typeof POOL_RECORD_ACTIVE;
  readonly connection: T;
}

export interface IDisposedPoolRecord<T> extends IPoolRecord<T> {
  readonly state: typeof POOL_RECORD_DISPOSED;
  readonly connection: undefined;
}

function setRecordState<T>(
  record: IActivePoolRecord<T>,
  state: typeof POOL_RECORD_IDLE,
  onTimeout: (record: IIdlePoolRecord<T>) => void,
  timeoutMilliseconds: number | undefined,
): IIdlePoolRecord<T>;
function setRecordState<T>(
  record: IActivePoolRecord<T> | IIdlePoolRecord<T>,
  state: typeof POOL_RECORD_ACTIVE,
): IActivePoolRecord<T>;
function setRecordState<T>(
  record: IActivePoolRecord<T> | IIdlePoolRecord<T>,
  state: typeof POOL_RECORD_DISPOSED,
): IDisposedPoolRecord<T>;
function setRecordState<T>(
  record: IPoolRecord<T>,
  state: PoolRecordState,
  onTimeout?:
    | ((record: IActivePoolRecord<T>) => void)
    | ((record: IIdlePoolRecord<T>) => void),
  timeoutMilliseconds?: number,
): IPoolRecord<T> {
  if (record.idleTimeout !== undefined) {
    clearTimeout(record.idleTimeout);
  }
  if (onTimeout && timeoutMilliseconds !== Infinity) {
    record.idleTimeout = setTimeout(onTimeout, timeoutMilliseconds, record);
  }
  record.state = state;
  switch (state) {
    case POOL_RECORD_ACTIVE:
      record.activateCount++;
      break;
    case POOL_RECORD_DISPOSED:
      record.connection = undefined;
      break;
    case POOL_RECORD_IDLE:
      break;
    default:
      state satisfies never;
  }
  return record;
}

export {setRecordState};

export function isActivePoolRecord<T>(
  record: IPoolRecord<T>,
): record is IActivePoolRecord<T> {
  return record.state === POOL_RECORD_ACTIVE;
}
export function isIdlePoolRecord<T>(
  record: IPoolRecord<T>,
): record is IIdlePoolRecord<T> {
  return record.state === POOL_RECORD_IDLE;
}
export function isDisposedPoolRecord<T>(
  record: IPoolRecord<T>,
): record is IDisposedPoolRecord<T> {
  return record.state === POOL_RECORD_DISPOSED;
}

class PoolRecord<T> implements IPoolRecord<T> {
  public state: PoolRecordState = POOL_RECORD_IDLE;
  public connection: T | undefined;
  public activateCount = 0;
  public shouldDestroy = false;
  public idleTimeout: number | undefined;
  constructor(connection: T) {
    this.connection = connection;
  }
}

export function getPoolRecord<T>(connection: T): IIdlePoolRecord<T> {
  const record: IPoolRecord<T> = new PoolRecord(connection);
  if (!isIdlePoolRecord(record)) {
    throw new Error('Newly created records should alays be idle');
  }
  return record;
}
