import {SqlPart} from './SqlPart';
import SqlQuery from './SqlQuery';

export interface SqlQueryBuildResult {
  readonly isEmpty: boolean;
  readonly parts: readonly SqlPart[];
}
export default abstract class SqlQueryBuilder<T> extends SqlQuery<T> {
  private _built: undefined | SqlQueryBuildResult;
  protected abstract _build(): SqlQueryBuildResult;
  protected _assertMutable(): void {
    if (this._built !== undefined) {
      throw new Error('Cannot mutate the query after it has already been used');
    }
  }
  public get isEmpty(): boolean {
    return (this._built ??= this._build()).isEmpty;
  }
  public get parts(): readonly SqlPart[] {
    return (this._built ??= this._build()).parts;
  }
}
