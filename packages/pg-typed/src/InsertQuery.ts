import {sql, SQLItem, SQLQuery} from '@databases/pg';

export default class InsertQueryImplementation<TRecord> extends SQLQuery {
  private readonly _tableId: SQLQuery;
  private readonly _columnNames: readonly string[];
  private readonly _serializeValue: (
    columnName: string,
    value: unknown,
  ) => unknown;
  private readonly _rows: readonly unknown[];
  private _ignoreConflicts: boolean = false;
  constructor(
    tableId: SQLQuery,
    serializeValue: (columnName: string, value: unknown) => unknown,
    rows: readonly unknown[],
  ) {
    super(rows.length === 0);
    this._tableId = tableId;
    this._serializeValue = serializeValue;
    this._rows = rows;

    const columnNamesSet = new Set<string>();
    for (const row of rows) {
      for (const columnName of Object.keys(row as any)) {
        columnNamesSet.add(columnName as keyof typeof row);
      }
    }
    this._columnNames = [...columnNamesSet].sort();
  }
  private _toParts(): SQLItem[] {
    const parts: SQLItem[] = [];
    if (this._rows.length) {
      parts.push(sql.items.raw`INSERT INTO `);
      parts.push(...this._tableId.parts);
      parts.push(sql.items.raw`(`);
      this._columnNames.forEach((c, i) => {
        if (i !== 0) parts.push(sql.items.raw`,`);
        parts.push(sql.items.ident([c]));
      });
      parts.push(sql.items.raw`) VALUES `);
      this._rows.forEach((row, i) => {
        if (i !== 0) parts.push(sql.items.raw`,`);
        parts.push(sql.items.raw`(`);
        this._columnNames.forEach((columnName, i) => {
          if (i !== 0) parts.push(sql.items.raw`,`);
          if (columnName in (row as any)) {
            parts.push(
              sql.items.value(
                this._serializeValue(columnName, (row as any)[columnName]),
              ),
            );
          } else {
            parts.push(sql.items.raw`DEFAULT`);
          }
        });
        parts.push(sql.items.raw`)`);
      });
      if (this._ignoreConflicts) {
        parts.push(sql.items.raw` ON CONFLICT DO NOTHING`);
      }
    }
    return parts;
  }
  private _cachedParts: readonly SQLItem[] | undefined;
  get parts(): readonly SQLItem[] {
    return (this._cachedParts ??= this._toParts());
  }
  onConflictDoNothing(): InsertQueryImplementation<TRecord> {
    this._ignoreConflicts = true;
    return this;
  }
  returning(fields: '*'): SQLQuery<TRecord>;
  returning<
    TKeys extends readonly [keyof TRecord, ...(readonly (keyof TRecord)[])],
  >(...fields: TKeys): SQLQuery<Pick<TRecord, TKeys[number]>>;
  returning(...fields: unknown[]): SQLQuery<any> {
    const newParts = this.isNoOp
      ? [sql.items.raw`SELECT `]
      : [...this.parts, sql.items.raw` RETURNING `];
    if (fields[0] === '*') {
      newParts.push(sql.items.raw`*`);
    } else {
      fields.forEach((f, i) => {
        if (i !== 0) newParts.push(sql.items.raw`,`);
        newParts.push(sql.items.ident([f]));
      });
    }
    if (this.isNoOp) {
      newParts.push(sql.items.raw` FROM `);
      newParts.push(...this._tableId.parts);
      newParts.push(sql.items.raw` WHERE FALSE`);
    }
    return sql.__dangerous__constructFromParts(newParts);
  }
}
