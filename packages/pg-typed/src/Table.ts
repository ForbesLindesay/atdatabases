import {
  bulkCondition,
  bulkInsertStatement,
  BulkOperationOptions,
  bulkUpdateStatement,
} from '@databases/pg-bulk';
import {DatabaseSchemaTable} from './DatabaseSchema';
import {Queryable, sql, SqlQuery} from '@databases/pg';
import {WhereCombinedCondition, WhereCondition} from './WhereCondition';
import {createSelectQuery, UnorderedSelectQuery} from './SelectQuery';
import {
  createModifyRowsQuery,
  InsertRowsQuery,
  ModifyRowsQuery,
} from './ModifyRowsQuery';
import {FieldCondition} from './FieldCondition';
import {inQueryResults} from './QueryUtilities';

type BulkRecord<TParameters, TKey extends keyof TParameters> = {
  readonly [key in TKey]-?: Exclude<TParameters[key], undefined>;
} & {
  readonly [key in Exclude<keyof TParameters, TKey>]?: undefined;
};

type BulkInsertFields<
  TInsertParameters,
  TKey extends keyof TInsertParameters,
> =
  | TKey
  | {
      readonly [
        K in keyof TInsertParameters
      ]: undefined extends TInsertParameters[K] ? never : K;
    }[keyof TInsertParameters];

type BulkInsertRecord<
  TInsertParameters,
  TKey extends keyof TInsertParameters,
> = BulkRecord<TInsertParameters, BulkInsertFields<TInsertParameters, TKey>>;

type BulkOperationOptionsBase<
  TColumnName extends string | number | symbol,
  TInsertColumnName extends string | number | symbol,
> = Omit<BulkOperationOptions<TColumnName>, 'database'> & {
  requiredInsertColumnNames: readonly TInsertColumnName[];
};
export function getBulkOperationOptionsBase<
  TColumnName extends string | number | symbol,
  TInsertColumnName extends string | number | symbol,
>(
  table: DatabaseSchemaTable,
  {
    schemaName,
    serializeValue,
  }: {
    schemaName?: string;
    serializeValue: (column: string, value: unknown) => unknown;
  },
): BulkOperationOptionsBase<TColumnName, TInsertColumnName> {
  return {
    tableName: table.name,
    columnTypes: Object.fromEntries(
      table.columns.map((c) => [
        c.name,
        sql.__dangerous__rawValue(`${c.typeName}`),
      ]),
    ) as any,
    schemaName,
    serializeValue,
    requiredInsertColumnNames: table.columns
      .filter((c) => !c.isNullable && !c.hasDefault)
      .map((c) => c.name as TInsertColumnName),
  };
}
export class Table<TRecord, TInsertParameters> {
  public readonly tableId: SqlQuery;
  public readonly tableName: string;
  private readonly _value: (columnName: string, value: any) => unknown;
  private readonly _bulkOperationOptions:
    | (BulkOperationOptions<keyof TRecord | keyof TInsertParameters> & {
        requiredInsertColumnNames: readonly (keyof TInsertParameters)[];
      })
    | undefined;
  constructor(
    tableId: SqlQuery,
    tableName: string,
    serializeValue: (columnName: string, value: unknown) => unknown,
    bulkOperationOptions:
      | (BulkOperationOptions<keyof TRecord | keyof TInsertParameters> & {
          requiredInsertColumnNames: readonly (keyof TInsertParameters)[];
        })
      | undefined,
  ) {
    this.tableId = tableId;
    this.tableName = tableName;
    this._value = (c, v) => serializeValue(c, v);
    this._bulkOperationOptions = bulkOperationOptions;
  }

  private _getBulkOperationOptions() {
    if (!this._bulkOperationOptions) {
      throw new Error(
        `You must provide a "databaseSchema" when constructing pg-typed to use bulk operations.`,
      );
    }
    return this._bulkOperationOptions;
  }

  conditionToSql(
    condition: WhereCondition<TRecord>,
    tableAlias?: string,
  ): SqlQuery {
    const query = WhereCombinedCondition.query(
      tableAlias ?? this.tableName,
      condition,
      this._value,
    );
    return query === true ? sql`TRUE` : query === false ? sql`FALSE` : query;
  }

  bulkInsert<
    TColumnsToInsert extends readonly [
      ...(readonly (keyof TInsertParameters)[]),
    ],
  >(options: {
    readonly columnsToInsert: TColumnsToInsert;
    readonly records: readonly BulkInsertRecord<
      TInsertParameters,
      TColumnsToInsert[number]
    >[];
  }): InsertRowsQuery<TRecord> {
    const bulkOperationOptions = this._getBulkOperationOptions();
    if (options.records.length === 0) {
      return createModifyRowsQuery(this.tableName, [], true);
    }
    // oxlint-disable-next-line typescript/require-array-sort-compare
    const columnsToInsert = [
      ...new Set([
        ...options.columnsToInsert,
        ...bulkOperationOptions.requiredInsertColumnNames,
      ]),
    ].sort();
    const statement = bulkInsertStatement<keyof TInsertParameters>({
      ...bulkOperationOptions,
      columnsToInsert,
      records: options.records,
    });
    return createModifyRowsQuery(this.tableName, [...statement.parts], false, {
      columnsBeingInserted: columnsToInsert,
    });
  }
  bulkInsertOrIgnore<
    TColumnsToInsert extends readonly [
      ...(readonly (keyof TInsertParameters)[]),
    ],
  >(options: {
    readonly columnsToInsert: TColumnsToInsert;
    readonly records: readonly BulkInsertRecord<
      TInsertParameters,
      TColumnsToInsert[number]
    >[];
  }): ModifyRowsQuery<TRecord> {
    return this.bulkInsert(options).onConflictDoNothing();
  }
  bulkInsertOrUpdate<
    TColumnsToInsert extends readonly [
      ...(readonly (keyof TInsertParameters & keyof TRecord)[]),
    ],
  >({
    columnsThatConflict,
    columnsToUpdate,
    ...options
  }: {
    readonly columnsToInsert: TColumnsToInsert;
    readonly columnsThatConflict: readonly [
      TColumnsToInsert[number],
      ...TColumnsToInsert[number][],
    ];
    readonly columnsToUpdate: readonly [
      TColumnsToInsert[number],
      ...TColumnsToInsert[number][],
    ];
    readonly records: readonly BulkInsertRecord<
      TInsertParameters,
      TColumnsToInsert[number]
    >[];
  }): ModifyRowsQuery<TRecord> {
    return this.bulkInsert(options)
      .onConflict(...columnsThatConflict)
      .doUpdate(...columnsToUpdate);
  }

  bulkFind<TWhereColumns extends readonly [...(readonly (keyof TRecord)[])]>({
    whereColumnNames,
    whereConditions,
  }: {
    readonly whereColumnNames: TWhereColumns;
    readonly whereConditions: readonly BulkRecord<
      TRecord,
      TWhereColumns[number]
    >[];
  }): UnorderedSelectQuery<TRecord> {
    const bulkOperationOptions = this._getBulkOperationOptions();
    return this._findUntyped(
      whereConditions.length
        ? bulkCondition({
            ...bulkOperationOptions,
            whereColumnNames,
            whereConditions,
          })
        : false,
    );
  }

  bulkUpdate<
    TWhereColumns extends readonly [...(readonly (keyof TRecord)[])],
    TSetColumns extends readonly [...(readonly (keyof TRecord)[])],
  >({
    whereColumnNames,
    setColumnNames,
    updates,
  }: {
    readonly whereColumnNames: TWhereColumns;
    readonly setColumnNames: TSetColumns;
    readonly updates: readonly {
      readonly where: BulkRecord<TRecord, TWhereColumns[number]>;
      readonly set: BulkRecord<TRecord, TSetColumns[number]>;
    }[];
  }): ModifyRowsQuery<TRecord> {
    const bulkOperationOptions = this._getBulkOperationOptions();
    if (updates.length === 0) {
      return createModifyRowsQuery(this.tableName, [], true);
    }
    const statement = bulkUpdateStatement<
      TWhereColumns[number],
      TSetColumns[number]
    >({
      ...bulkOperationOptions,
      whereColumnNames,
      setColumnNames,
      updates,
    });
    // The statement is an "UPDATE ... FROM bulk_query", so RETURNING must be
    // qualified with the table name to avoid also returning (or conflicting
    // with) the columns of bulk_query.
    return createModifyRowsQuery(this.tableName, [...statement.parts], false, {
      qualifyReturning: true,
    });
  }

  bulkDelete<TWhereColumns extends readonly [...(readonly (keyof TRecord)[])]>({
    whereColumnNames,
    whereConditions,
  }: {
    readonly whereColumnNames: TWhereColumns;
    readonly whereConditions: readonly BulkRecord<
      TRecord,
      TWhereColumns[number]
    >[];
  }): ModifyRowsQuery<TRecord> {
    const bulkOperationOptions = this._getBulkOperationOptions();
    if (whereConditions.length === 0) {
      return createModifyRowsQuery(this.tableName, [], true);
    }
    const condition = bulkCondition<TWhereColumns[number]>({
      ...bulkOperationOptions,
      whereColumnNames,
      whereConditions,
    });
    return createModifyRowsQuery(
      this.tableName,
      [
        sql.parts.raw`DELETE FROM `,
        ...this.tableId.parts,
        sql.parts.raw` WHERE `,
        ...condition.parts,
      ],
      false,
    );
  }

  insert(...rows: readonly TInsertParameters[]): InsertRowsQuery<TRecord> {
    if (rows.length === 0)
      return createModifyRowsQuery(this.tableName, [], true);
    const columnNamesSet = new Set<string>();
    for (const row of rows) {
      for (const columnName of Object.keys(row as any)) {
        columnNamesSet.add(columnName);
      }
    }
    const columnNames = [...columnNamesSet].sort();
    const columnNamesSql = sql.join(
      columnNames.map((columnName) => sql.ident(columnName)),
      sql`, `,
    );
    const values = rows.map(
      (row) =>
        sql`(${sql.join(
          columnNames.map((columnName) =>
            columnName in (row as any)
              ? sql.value(
                  this._value(columnName, row[columnName as keyof typeof row]),
                )
              : sql`DEFAULT`,
          ),
          `,`,
        )})`,
    );

    const parts = [
      sql.parts.raw`INSERT INTO `,
      ...this.tableId.parts,
      sql.parts.raw` (`,
      ...columnNamesSql.parts,
      sql.parts.raw`) VALUES `,
      ...sql.join(values, `,`).parts,
    ];
    return createModifyRowsQuery(this.tableName, parts, false, {
      columnsBeingInserted: columnNames,
    });
  }
  insertOrUpdate(
    options:
      | readonly [keyof TRecord, ...(keyof TRecord)[]]
      | {
          onConflict: readonly [keyof TRecord, ...(keyof TRecord)[]];
          set?: readonly [keyof TRecord, ...(keyof TRecord)[]];
          doNotSet?: undefined;
        },
    ...rows: readonly TInsertParameters[]
  ): ModifyRowsQuery<TRecord> {
    const onConflict = isReadOnlyNonEmptyArray(options)
      ? options
      : options.onConflict;
    const set = isReadOnlyNonEmptyArray(options) ? [] : (options.set ?? []);
    return this.insert(...rows)
      .onConflict(...onConflict)
      .doUpdate(...set);
  }
  insertOrIgnore(
    ...rows: readonly TInsertParameters[]
  ): ModifyRowsQuery<TRecord> {
    return this.insert(...rows).onConflictDoNothing();
  }

  update(
    whereValues: WhereCondition<TRecord>,
    updateValues: Partial<TRecord>,
  ): ModifyRowsQuery<TRecord> {
    const whereConditions = WhereCombinedCondition.query(
      null,
      whereValues,
      this._value,
    );
    const setClause = sql.join(
      Object.entries(updateValues).map(([columnName, value]) => {
        return sql`${sql.ident(columnName)} = ${this._value(
          columnName,
          value,
        )}`;
      }),
      sql`, `,
    );
    const parts = [
      sql.parts.raw`UPDATE `,
      ...this.tableId.parts,
      sql.parts.raw` SET `,
      ...setClause.parts,
    ];
    if (whereConditions === true) {
      // no condition
    } else if (whereConditions === false) {
      parts.push(sql.parts.raw` WHERE FALSE`);
    } else {
      parts.push(sql.parts.raw` WHERE `, ...whereConditions.parts);
    }
    return createModifyRowsQuery(
      this.tableName,
      parts,
      whereConditions === false,
    );
  }

  delete(whereValues: WhereCondition<TRecord>): ModifyRowsQuery<TRecord> {
    const whereConditions = WhereCombinedCondition.query(
      null,
      whereValues,
      this._value,
    );
    const parts = [sql.parts.raw`DELETE FROM `, ...this.tableId.parts];
    if (whereConditions === true) {
      // no where condition
    } else if (whereConditions === false) {
      parts.push(sql.parts.raw` WHERE FALSE`);
    } else {
      parts.push(sql.parts.raw` WHERE `, ...whereConditions.parts);
    }
    return createModifyRowsQuery(
      this.tableName,
      parts,
      whereConditions === false,
    );
  }

  private _findUntyped(
    whereCondition: SqlQuery | boolean,
  ): UnorderedSelectQuery<TRecord> {
    return createSelectQuery(
      this.tableId,
      this.tableName,
      this._value,
      whereCondition,
    );
  }

  find(
    whereValues: WhereCondition<TRecord> = {},
  ): UnorderedSelectQuery<TRecord> {
    return this._findUntyped(
      WhereCombinedCondition.query(null, whereValues, this._value),
    );
  }

  async count(
    db: Queryable,
    whereValues: WhereCondition<TRecord> = {},
  ): Promise<number> {
    const whereCondition = WhereCombinedCondition.query(
      null,
      whereValues,

      this._value,
    );
    if (whereCondition === false) {
      return 0;
    } else if (whereCondition === true) {
      const [result] = await db.query(
        sql`SELECT count(*) AS count FROM ${this.tableId}`,
      );
      return parseInt(result.count, 10);
    } else {
      const [result] = await db.query(
        sql`SELECT count(*) AS count FROM ${this.tableId} WHERE ${whereCondition}`,
      );
      return parseInt(result.count, 10);
    }
  }

  key<TKey extends keyof TRecord>(
    fieldName: TKey,
    condition: WhereCondition<TRecord> = {},
  ): FieldCondition<TRecord[TKey]> {
    const whereCondition = WhereCombinedCondition.query(
      null,
      condition,
      this._value,
    );
    if (whereCondition === false) {
      return FieldCondition.false();
    }
    const fieldId = sql.ident(fieldName);
    if (whereCondition === true) {
      return inQueryResults(sql`SELECT ${fieldId} FROM ${this.tableId}`);
    } else {
      return inQueryResults(
        sql`SELECT ${fieldId} FROM ${this.tableId} WHERE ${whereCondition}`,
      );
    }
  }
}

// oxlint-disable-next-line typescript/no-unnecessary-type-parameters
function isReadOnlyNonEmptyArray<T, S>(
  value: readonly [T, ...T[]] | S,
): value is readonly [T, ...T[]] {
  return Array.isArray(value);
}
