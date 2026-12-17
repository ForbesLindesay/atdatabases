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
  options: {
    /**
     * Qualify the columns in the RETURNING clause with the table name. This
     * is needed for queries that join other tables, e.g. "UPDATE ... FROM".
     */
    readonly qualifyReturning?: boolean;
  } = {},
): ModifyRowsQuery<TRecord> {
  return new ModifyRowsQueryImplementation(
    tableName,
    queryParts,
    isEmpty,
    options.qualifyReturning ?? false,
  );
}
class ModifyRowsQueryImplementation extends SqlQueryBuilder<any> {
  public readonly tableName: string;
  private readonly _queryParts: SqlPart[];
  private readonly _isEmpty: boolean;
  private readonly _qualifyReturning: boolean;
  constructor(
    tableName: string,
    queryParts: SqlPart[],
    isEmpty: boolean,
    qualifyReturning: boolean,
  ) {
    super();
    this.tableName = tableName;
    this._queryParts = queryParts;
    this._isEmpty = isEmpty;
    this._qualifyReturning = qualifyReturning;
  }
  protected _build(): SqlQueryBuildResult {
    return {isEmpty: this._isEmpty, parts: this._queryParts};
  }
  returning(...columns: readonly string[]): this {
    this._assertMutable();
    if (columns.length === 1 && columns[0] === `*`) {
      if (this._qualifyReturning) {
        this._queryParts.push(
          sql.parts.raw` RETURNING `,
          ...sql.ident(this.tableName).parts,
          sql.parts.raw`.*`,
        );
      } else {
        this._queryParts.push(sql.parts.raw` RETURNING *`);
      }
    } else {
      this._queryParts.push(
        sql.parts.raw` RETURNING `,
        ...sql.join(
          columns.map((c) =>
            this._qualifyReturning
              ? sql.ident(this.tableName, c)
              : sql.ident(c),
          ),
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
