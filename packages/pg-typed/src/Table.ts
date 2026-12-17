import {
  bulkCondition,
  bulkDelete,
  bulkInsertStatement,
  BulkOperationOptions,
  bulkUpdate,
} from '@databases/pg-bulk';
import {DatabaseSchemaTable} from './DatabaseSchema';
import {Queryable, sql, SqlQuery} from '@databases/pg';
import {WhereCombinedCondition, WhereCondition} from './WhereCondition';
import {createSelectQuery, UnorderedSelectQuery} from './SelectQuery';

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
  private readonly _underlyingDb: Queryable;
  public readonly tableId: SqlQuery;
  public readonly tableName: string;
  private readonly _value: (columnName: string, value: any) => unknown;
  private readonly _bulkOperationOptions:
    | (BulkOperationOptions<keyof TRecord | keyof TInsertParameters> & {
        requiredInsertColumnNames: readonly (keyof TInsertParameters)[];
      })
    | undefined;
  constructor(
    underlyingDb: Queryable,
    tableId: SqlQuery,
    tableName: string,
    serializeValue: (columnName: string, value: unknown) => unknown,
    bulkOperationOptions:
      | (BulkOperationOptions<keyof TRecord | keyof TInsertParameters> & {
          requiredInsertColumnNames: readonly (keyof TInsertParameters)[];
        })
      | undefined,
  ) {
    this._underlyingDb = underlyingDb;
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

  async bulkInsert<
    TColumnsToInsert extends readonly [
      ...(readonly (keyof TInsertParameters)[]),
    ],
  >({
    columnsToInsert,
    records,
  }: {
    readonly columnsToInsert: TColumnsToInsert;
    readonly records: readonly BulkInsertRecord<
      TInsertParameters,
      TColumnsToInsert[number]
    >[];
  }): Promise<TRecord[]> {
    if (records.length === 0) {
      return [];
    }
    return await this._underlyingDb.query(
      sql`${bulkInsertStatement<keyof TInsertParameters>({
        ...this._getBulkOperationOptions(),
        // oxlint-disable-next-line typescript/require-array-sort-compare
        columnsToInsert: [
          ...new Set([
            ...columnsToInsert,
            ...this._getBulkOperationOptions().requiredInsertColumnNames,
          ]),
        ].sort(),
        records,
      })} RETURNING ${this.tableId}.*`,
    );
  }

  async bulkInsertOrIgnore<
    TColumnsToInsert extends readonly [
      ...(readonly (keyof TInsertParameters)[]),
    ],
  >({
    columnsToInsert,
    records,
  }: {
    readonly columnsToInsert: TColumnsToInsert;
    readonly records: readonly BulkInsertRecord<
      TInsertParameters,
      TColumnsToInsert[number]
    >[];
  }): Promise<TRecord[]> {
    if (records.length === 0) {
      return [];
    }
    return await this._underlyingDb.query(
      sql`${bulkInsertStatement<keyof TInsertParameters>({
        ...this._getBulkOperationOptions(),
        // oxlint-disable-next-line typescript/require-array-sort-compare
        columnsToInsert: [
          ...new Set([
            ...columnsToInsert,
            ...this._getBulkOperationOptions().requiredInsertColumnNames,
          ]),
        ].sort(),
        records,
      })} ON CONFLICT DO NOTHING RETURNING ${this.tableId}.*`,
    );
  }

  async bulkInsertOrUpdate<
    TColumnsToInsert extends readonly [
      ...(readonly (keyof TInsertParameters)[]),
    ],
  >({
    columnsToInsert,
    columnsThatConflict,
    columnsToUpdate,
    records,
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
  }): Promise<TRecord[]> {
    if (records.length === 0) {
      return [];
    }
    return await this._underlyingDb.query(
      sql`${bulkInsertStatement<keyof TInsertParameters>({
        ...this._getBulkOperationOptions(),
        // oxlint-disable-next-line typescript/require-array-sort-compare
        columnsToInsert: [
          ...new Set([
            ...columnsToInsert,
            ...this._getBulkOperationOptions().requiredInsertColumnNames,
          ]),
        ].sort(),
        records,
      })} ON CONFLICT (${sql.join(
        columnsThatConflict.map((k) => sql.ident(k)),
        sql`, `,
      )}) DO UPDATE SET ${sql.join(
        columnsToUpdate.map(
          (key) => sql`${sql.ident(key)}=EXCLUDED.${sql.ident(key)}`,
        ),
        sql`, `,
      )} RETURNING ${this.tableId}.*`,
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

  async bulkUpdate<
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
  }): Promise<TRecord[]> {
    if (updates.length === 0) {
      return [];
    }
    return await bulkUpdate<TWhereColumns[number], TSetColumns[number]>({
      ...this._getBulkOperationOptions(),
      whereColumnNames,
      setColumnNames,
      updates,
      returning: sql`${this.tableId}.*`,
    });
  }

  async bulkDelete<
    TWhereColumns extends readonly [...(readonly (keyof TRecord)[])],
  >({
    whereColumnNames,
    whereConditions,
  }: {
    readonly whereColumnNames: TWhereColumns;
    readonly whereConditions: readonly BulkRecord<
      TRecord,
      TWhereColumns[number]
    >[];
  }): Promise<void> {
    if (whereConditions.length === 0) {
      return;
    }
    await bulkDelete<TWhereColumns[number]>({
      ...this._getBulkOperationOptions(),
      whereColumnNames,
      whereConditions,
    });
  }

  private async _insert<TRecordsToInsert extends readonly TInsertParameters[]>(
    onConflict:
      | null
      | ((columnNames: (keyof TRecordsToInsert[number])[]) => SqlQuery),
    ...rows: TRecordsToInsert
  ): Promise<TRecord[]> {
    if (rows.length === 0) return [];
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

    const results = await this._underlyingDb.query(
      onConflict
        ? sql`INSERT INTO ${this.tableId} (${columnNamesSql}) VALUES ${sql.join(
            values,
            `,`,
          )} ${onConflict(columnNames)} RETURNING *`
        : sql`INSERT INTO ${this.tableId} (${columnNamesSql}) VALUES ${sql.join(
            values,
            `,`,
          )} RETURNING *`,
    );
    return results;
  }

  async insert<TRecordsToInsert extends readonly TInsertParameters[]>(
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
  ): Promise<{
    -readonly [key in keyof TRecordsToInsert]: TRecord;
  }> {
    return this._insert(null, ...rows) as any;
  }

  async insertOrUpdate<TRecordsToInsert extends readonly TInsertParameters[]>(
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
  ): Promise<{-readonly [key in keyof TRecordsToInsert]: TRecord}> {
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

  async insertOrIgnore<TRecordsToInsert extends readonly TInsertParameters[]>(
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
  ): Promise<TRecord[]> {
    return await this._insert(() => sql`ON CONFLICT DO NOTHING`, ...rows);
  }

  async update(
    whereValues: WhereCondition<TRecord>,
    updateValues: Partial<TRecord>,
  ): Promise<TRecord[]> {
    const whereConditions = WhereCombinedCondition.query(
      null,
      whereValues,
      this._value,
    );
    if (whereConditions === false) return [];
    const setClause = sql.join(
      Object.entries(updateValues).map(([columnName, value]) => {
        return sql`${sql.ident(columnName)} = ${this._value(
          columnName,
          value,
        )}`;
      }),
      sql`, `,
    );
    if (whereConditions === true) {
      return await this.untypedQuery(
        sql`UPDATE ${this.tableId} SET ${setClause} RETURNING *`,
      );
    } else {
      return await this.untypedQuery(
        sql`UPDATE ${this.tableId} SET ${setClause} WHERE ${whereConditions} RETURNING *`,
      );
    }
  }

  async delete(whereValues: WhereCondition<TRecord>): Promise<void> {
    const whereConditions = WhereCombinedCondition.query(
      null,
      whereValues,

      this._value,
    );
    if (whereConditions === true) {
      await this.untypedQuery(sql`DELETE FROM ${this.tableId}`);
    } else if (whereConditions !== false) {
      await this.untypedQuery(
        sql`DELETE FROM ${this.tableId} WHERE ${whereConditions}`,
      );
    }
  }

  private _findUntyped(
    whereCondition: SqlQuery | boolean,
  ): UnorderedSelectQuery<TRecord> {
    return createSelectQuery(
      this.tableId,
      this.tableName,
      this._value,
      whereCondition,
      this._underlyingDb,
    );
  }

  find(
    whereValues: WhereCondition<TRecord> = {},
  ): UnorderedSelectQuery<TRecord> {
    return this._findUntyped(
      WhereCombinedCondition.query(null, whereValues, this._value),
    );
  }

  // throws if > 1 row matches
  async findOne(
    whereValues: WhereCondition<TRecord>,
  ): Promise<TRecord | undefined> {
    return await this._underlyingDb.queryOne(this.find(whereValues));
  }
  async findOneRequired(
    whereValues: WhereCondition<TRecord>,
  ): Promise<TRecord> {
    return await this._underlyingDb.queryOneRequired(this.find(whereValues));
  }

  async count(whereValues: WhereCondition<TRecord> = {}): Promise<number> {
    const whereCondition = WhereCombinedCondition.query(
      null,
      whereValues,

      this._value,
    );
    if (whereCondition === false) {
      return 0;
    } else if (whereCondition === true) {
      const [result] = await this._underlyingDb.query(
        sql`SELECT count(*) AS count FROM ${this.tableId}`,
      );
      return parseInt(result.count, 10);
    } else {
      const [result] = await this._underlyingDb.query(
        sql`SELECT count(*) AS count FROM ${this.tableId} WHERE ${whereCondition}`,
      );
      return parseInt(result.count, 10);
    }
  }

  async untypedQuery(query: SqlQuery): Promise<TRecord[]> {
    return await this._underlyingDb.query(query);
  }
}
