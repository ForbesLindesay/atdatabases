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
export interface InsertRowsQuery<TRecord> extends ModifyRowsQuery<TRecord> {
  onConflictDoNothing(): ModifyRowsQuery<TRecord>;
  onConflict(...columnsThatConflict: readonly (keyof TRecord)[]): {
    doUpdate(
      ...columnsToUpdate: readonly (keyof TRecord)[]
    ): ModifyRowsQuery<TRecord>;
  };
}

export function createModifyRowsQuery<TRecord>(
  tableName: string,
  queryParts: SqlPart[],
  isEmpty: boolean,
  options: {
    columnsBeingInserted?: unknown[];
    /**
     * Qualify the columns in the RETURNING clause with the table name. This
     * is needed for queries that join other tables, e.g. "UPDATE ... FROM".
     */
    readonly qualifyReturning?: boolean;
  } = {},
): InsertRowsQuery<TRecord> {
  return new ModifyRowsQueryImplementation(
    tableName,
    queryParts,
    isEmpty,
    options.columnsBeingInserted,
    options.qualifyReturning ?? false,
  );
}
class ModifyRowsQueryImplementation extends SqlQueryBuilder<any> {
  public readonly tableName: string;
  private readonly _queryParts: SqlPart[];
  private readonly _isEmpty: boolean;
  private readonly _columnsBeingInserted: unknown[] | undefined;
  private readonly _qualifyReturning: boolean;
  constructor(
    tableName: string,
    queryParts: SqlPart[],
    isEmpty: boolean,
    columnsBeingInserted: unknown[] | undefined,
    qualifyReturning: boolean,
  ) {
    super();
    this.tableName = tableName;
    this._queryParts = queryParts;
    this._isEmpty = isEmpty;
    this._columnsBeingInserted = columnsBeingInserted;
    this._qualifyReturning = qualifyReturning;
  }
  protected _build(): SqlQueryBuildResult {
    return {isEmpty: this._isEmpty, parts: this._queryParts};
  }
  onConflictDoNothing() {
    this._assertMutable();
    this._queryParts.push(sql.parts.raw` ON CONFLICT DO NOTHING`);
    return this;
  }
  onConflict(...columnsThatConflict: readonly unknown[]) {
    this._assertMutable();
    this._queryParts.push(
      sql.parts.raw` ON CONFLICT (`,
      ...sql.join(
        columnsThatConflict.map((k) => sql.ident(k)),
        sql`, `,
      ).parts,
      sql.parts.raw`) DO UPDATE SET `,
    );
    return this;
  }
  doUpdate(...columnsToUpdate: readonly unknown[]) {
    this._queryParts.push(
      ...sql.join(
        (columnsToUpdate.length || !this._columnsBeingInserted
          ? columnsToUpdate
          : this._columnsBeingInserted
        ).map((key) => sql`${sql.ident(key)}=EXCLUDED.${sql.ident(key)}`),
        sql`, `,
      ).parts,
    );
    return this;
  }
  returning(...columns: readonly string[]) {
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
