import {
  sql,
  SqlPart,
  SqlQuery,
  SqlQueryBuilder,
  SqlQueryBuildResult,
} from '@databases/pg';

export interface ModifyRowsQuery<TRecord> extends SqlQuery<unknown> {
  returning(columns: '*'): SqlQuery<TRecord>;
  returning<
    TColumns extends readonly [keyof TRecord, ...(readonly (keyof TRecord)[])],
  >(
    ...columns: TColumns
  ): SqlQuery<Pick<TRecord, TColumns[number]>>;
}
export function createModifyRowsQuery<TRecord>(
  tableName: string,
  queryParts: SqlPart[],
  isEmpty: boolean,
): ModifyRowsQuery<TRecord> {
  return new ModifyRowsQueryImplementation(tableName, queryParts, isEmpty);
}
class ModifyRowsQueryImplementation extends SqlQueryBuilder<any> {
  public readonly tableName: string;
  private readonly _queryParts: SqlPart[];
  private readonly _isEmpty: boolean;
  constructor(tableName: string, queryParts: SqlPart[], isEmpty: boolean) {
    super();
    this.tableName = tableName;
    this._queryParts = queryParts;
    this._isEmpty = isEmpty;
  }
  protected _build(): SqlQueryBuildResult {
    return {isEmpty: this._isEmpty, parts: this._queryParts};
  }
  returning(...columns: readonly string[]): this {
    this._assertMutable();
    if (columns.length === 1 && columns[0] === `*`) {
      this._queryParts.push(sql.parts.raw` RETURNING *`);
    } else {
      this._queryParts.push(
        sql.parts.raw` RETURNING `,
        ...sql.join(
          columns.map((c) => sql.ident(c)),
          `,`,
        ).parts,
      );
    }
    // Lock in the result so it's no longer mutable
    // oxlint-disable-next-line no-unused-expressions
    this.parts;
    return this;
  }
}
