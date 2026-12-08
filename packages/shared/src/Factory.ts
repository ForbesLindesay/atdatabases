import Driver from './Driver';
import {QueryStreamOptions} from './types/QueryStreamOptions';

export interface TransactionParentContext {
  addPostCommitStep: (fn: () => Promise<void>) => void;
}

export interface Disposable {
  dispose(): Promise<void>;
}
export interface StreamFactory<TDriver extends Driver<any, any>> {
  getStreamHighWaterMark(
    options: QueryStreamOptions<TDriver> | undefined,
  ): number;
}
export interface TransactionFactory<
  TDriver extends Driver<any, any>,
  TTransaction extends Disposable,
> extends StreamFactory<TDriver> {
  createTransaction(
    driver: TDriver,
    ctx: TransactionParentContext,
  ): TTransaction;
}
export interface ConnectionFactory<TDriver, TConnection extends Disposable> {
  createConnection(driver: TDriver): TConnection;
}
export default interface Factory<
  TDriver extends Driver<any, any>,
  TConnection extends Disposable,
  TTransaction extends Disposable,
>
  extends
    ConnectionFactory<TDriver, TConnection>,
    TransactionFactory<TDriver, TTransaction> {}
