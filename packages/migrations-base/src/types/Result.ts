interface ResultOk<TSuccess> {
  readonly ok: true;
  readonly value: TSuccess;
}
interface ResultFail<TError> {
  readonly ok: false;
  readonly reason: TError;
}
// oxlint-disable-next-line no-redeclare
type Result<TSuccess, TError> = ResultOk<TSuccess> | ResultFail<TError>;

export function ok(): ResultOk<void>;
export function ok<TSuccess>(value: TSuccess): ResultOk<TSuccess>;
export function ok<TSuccess>(value?: TSuccess): ResultOk<TSuccess | void> {
  return {ok: true, value};
}

export function fail<TError>(reason: TError): ResultFail<TError> {
  return {ok: false, reason};
}

const Result: {ok: typeof ok; fail: typeof fail} = {ok, fail};

export default Result;
