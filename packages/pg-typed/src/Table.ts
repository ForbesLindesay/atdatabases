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
import {createModifyRowsQuery, ModifyRowsQuery} from './ModifyRowsQuery';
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

  private _bulkInsert<
    TColumnsToInsert extends readonly [
      ...(readonly (keyof TInsertParameters)[]),
    ],
  >(
    {
      columnsToInsert,
      records,
    }: {
      readonly columnsToInsert: TColumnsToInsert;
      readonly records: readonly BulkInsertRecord<
        TInsertParameters,
        TColumnsToInsert[number]
      >[];
    },
    onConflict: SqlQuery | null,
  ): ModifyRowsQuery<TRecord> {
    const bulkOperationOptions = this._getBulkOperationOptions();
    if (records.length === 0) {
      return createModifyRowsQuery(this.tableName, [], true);
    }
    const statement = bulkInsertStatement<keyof TInsertParameters>({
      ...bulkOperationOptions,
      // oxlint-disable-next-line typescript/require-array-sort-compare
      columnsToInsert: [
        ...new Set([
          ...columnsToInsert,
          ...bulkOperationOptions.requiredInsertColumnNames,
        ]),
      ].sort(),
      records,
    });
    return createModifyRowsQuery(
      this.tableName,
      onConflict
        ? [...statement.parts, sql.parts.raw` `, ...onConflict.parts]
        : [...statement.parts],
      false,
    );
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
  }): ModifyRowsQuery<TRecord> {
    return this._bulkInsert(options, null);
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
    return this._bulkInsert(options, sql`ON CONFLICT DO NOTHING`);
  }

  bulkInsertOrUpdate<
    TColumnsToInsert extends readonly [
      ...(readonly (keyof TInsertParameters)[]),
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
    return this._bulkInsert(
      options,
      sql`ON CONFLICT (${sql.join(
        columnsThatConflict.map((k) => sql.ident(k)),
        sql`, `,
      )}) DO UPDATE SET ${sql.join(
        columnsToUpdate.map(
          (key) => sql`${sql.ident(key)}=EXCLUDED.${sql.ident(key)}`,
        ),
        sql`, `,
      )}`,
    );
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

  private _insert<TRecordsToInsert extends readonly TInsertParameters[]>(
    onConflict:
      | null
      | ((columnNames: (keyof TRecordsToInsert[number])[]) => SqlQuery),
    ...rows: TRecordsToInsert
  ): ModifyRowsQuery<TRecord> {
    if (rows.length === 0)
      return createModifyRowsQuery(this.tableName, [], true);
    const columnNamesSet = new Set<keyof TRecordsToInsert[number]>();
    for (const row of rows) {
      for (const columnName of Object.keys(row as any)) {
        columnNamesSet.add(columnName as keyof typeof row);
      }
    }
    // oxlint-disable-next-line typescript/require-array-sort-compare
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
              ? sql.value(this._value(columnName as string, row[columnName]))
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
    if (onConflict) {
      parts.push(...onConflict(columnNames).parts);
    }
    return createModifyRowsQuery(this.tableName, parts, false);
  }

  insert<TRecordsToInsert extends readonly TInsertParameters[]>(
    ...rows: keyof TRecordsToInsert[number] extends keyof TInsertParameters
      ? TRecordsToInsert
      : readonly ({
          readonly [key in keyof TInsertParameters]: TInsertParameters[key];
        } & {
          readonly [
            key in Exclude<
              keyof TRecordsToInsert[number],
              keyof TInsertParameters
            >
          ]: never;
        })[]
  ): ModifyRowsQuery<TRecord> {
    return this._insert(null, ...rows) as any;
  }

  insertOrUpdate<TRecordsToInsert extends readonly TInsertParameters[]>(
    options:
      | readonly [keyof TRecord, ...(keyof TRecord)[]]
      | {
          onConflict: readonly [keyof TRecord, ...(keyof TRecord)[]];
          set?: readonly [keyof TRecord, ...(keyof TRecord)[]];
          doNotSet?: undefined;
        }
      | {
          onConflict: readonly [keyof TRecord, ...(keyof TRecord)[]];
          set?: undefined;
          doNotSet?: readonly [keyof TRecord, ...(keyof TRecord)[]];
        },
    ...rows: keyof TRecordsToInsert[number] extends keyof TInsertParameters
      ? TRecordsToInsert
      : readonly ({[key in keyof TInsertParameters]: TInsertParameters[key]} & {
          [
            key in Exclude<
              keyof TRecordsToInsert[number],
              keyof TInsertParameters
            >
          ]: never;
        })[]
  ): ModifyRowsQuery<TRecord> {
    const getOption = (
      k: 'onConflict' | 'set' | 'doNotSet',
    ): readonly (keyof TRecord)[] | undefined => {
      return Array.isArray(options) ? undefined : (options as any)[k];
    };
    const conflictKeys =
      getOption('onConflict') ?? (options as readonly (keyof TRecord)[]);
    const set = getOption('set');
    const doNotSet = getOption('doNotSet');

    return this._insert(
      (columnNames) => {
        let updateKeys: readonly (string | number | symbol)[] = columnNames;
        if (set) {
          updateKeys = set;
        }
        if (doNotSet) {
          const keysNotToSet = new Set<string | number | symbol>(doNotSet);
          updateKeys = updateKeys.filter((key) => !keysNotToSet.has(key));
        }
        return sql`ON CONFLICT (${sql.join(
          conflictKeys.map((k) => sql.ident(k)),
          sql`, `,
        )}) DO UPDATE SET ${sql.join(
          updateKeys.map(
            (key) => sql`${sql.ident(key)}=EXCLUDED.${sql.ident(key)}`,
          ),
          sql`, `,
        )}`;
      },
      ...rows,
    ) as any;
  }

  insertOrIgnore<TRecordsToInsert extends readonly TInsertParameters[]>(
    ...rows: keyof TRecordsToInsert[number] extends keyof TInsertParameters
      ? TRecordsToInsert
      : readonly ({
          readonly [key in keyof TInsertParameters]: TInsertParameters[key];
        } & {
          readonly [
            key in Exclude<
              keyof TRecordsToInsert[number],
              keyof TInsertParameters
            >
          ]: never;
        })[]
  ): ModifyRowsQuery<TRecord> {
    return this._insert(() => sql`ON CONFLICT DO NOTHING`, ...rows);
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
