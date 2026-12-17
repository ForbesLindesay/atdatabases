import {sql, SqlQuery} from '@databases/pg';

type ColumnName = string | number | symbol;
export interface BulkOperationOptions<TColumnName extends ColumnName> {
  readonly tableName: string;
  readonly columnTypes: {readonly [K in TColumnName]: SqlQuery};
  readonly schemaName?: string;
  readonly serializeValue?: (columnName: string, value: unknown) => unknown;
}

export interface BulkInsertOptions<
  TColumnToInsert extends ColumnName,
> extends BulkOperationOptions<TColumnToInsert> {
  readonly columnsToInsert: readonly TColumnToInsert[];
  readonly records: readonly any[];
}

export interface BulkConditionOptions<
  TWhereColumn extends ColumnName,
> extends BulkOperationOptions<TWhereColumn> {
  readonly whereColumnNames: readonly TWhereColumn[];
  readonly whereConditions: readonly any[];
}
export interface BulkSelectOptions<
  TWhereColumn extends ColumnName,
> extends BulkConditionOptions<TWhereColumn> {
  readonly distinctColumnNames?: readonly string[];
  readonly selectColumnNames?: readonly string[];
  readonly orderBy?: readonly {
    readonly columnName: string;
    readonly direction: 'ASC' | 'DESC';
  }[];
  readonly limit?: number;
}

export interface BulkUpdateOptions<
  TWhereColumn extends ColumnName,
  TSetColumn extends ColumnName,
> extends BulkOperationOptions<TWhereColumn | TSetColumn> {
  readonly whereColumnNames: readonly TWhereColumn[];
  readonly setColumnNames: readonly TSetColumn[];
  readonly updates: readonly {readonly where: any; readonly set: any}[];
}

export interface BulkDeleteOptions<
  TWhereColumn extends ColumnName,
> extends BulkConditionOptions<TWhereColumn> {}

function tableId<TColumnName extends ColumnName>(
  options: BulkOperationOptions<TColumnName>,
) {
  return options.schemaName
    ? sql.ident(options.schemaName, options.tableName)
    : sql.ident(options.tableName);
}

function select<TColumnName extends ColumnName>(
  columns: readonly {
    readonly name: TColumnName;
    readonly getValue?: (record: any) => unknown;
  }[],
  records: readonly any[],
  options: BulkOperationOptions<TColumnName>,
) {
  const {columnTypes, serializeValue} = options;
  return sql`SELECT * FROM UNNEST(${sql.join(
    columns.map(({name, getValue}) => {
      const typeName = columnTypes[name];
      if (!typeName) {
        throw new Error(`Missing type name for ${name as string}`);
      }
      return sql`${records.map((r) => {
        const value = getValue ? getValue(r) : r[name];
        return serializeValue ? serializeValue(name as string, value) : value;
      })}::${typeName}[]`;
    }),
    `,`,
  )})`;
}

export function bulkInsertStatement<TColumnToInsert extends ColumnName>(
  options: BulkInsertOptions<TColumnToInsert>,
): SqlQuery {
  const {columnsToInsert, records} = options;
  return sql`INSERT INTO ${tableId(options)} (${sql.join(
    columnsToInsert.map((columnName) => sql.ident(columnName)),
    `,`,
  )}) ${select(
    columnsToInsert.map((name) => ({name})),
    records,
    options,
  )}`;
}

export function bulkCondition<TWhereColumn extends ColumnName>(
  options: BulkConditionOptions<TWhereColumn>,
): SqlQuery {
  const {whereColumnNames, whereConditions} = options;
  return sql`(${sql.join(
    whereColumnNames.map((columnName) => sql.ident(columnName)),
    `,`,
  )}) IN (${select(
    whereColumnNames.map((columnName) => ({name: columnName})),
    whereConditions,
    options,
  )})`;
}

export function bulkUpdateStatement<
  TWhereColumn extends ColumnName,
  TSetColumn extends ColumnName,
>(options: BulkUpdateOptions<TWhereColumn, TSetColumn>): SqlQuery {
  const {tableName, whereColumnNames, setColumnNames, updates} = options;
  return sql`UPDATE ${tableId(options)} SET ${sql.join(
    setColumnNames.map(
      (columnName) =>
        sql`${sql.ident(columnName)} = ${sql.ident(
          `bulk_query`,
          `updated_value_of_${columnName as string}`,
        )}`,
    ),
    `,`,
  )} FROM (${select(
    [
      ...whereColumnNames.map((columnName) => ({
        name: columnName,
        getValue: (u: any) => u.where[columnName],
      })),
      ...setColumnNames.map((columnName) => ({
        name: columnName,
        getValue: (u: any) => u.set[columnName],
      })),
    ],
    updates,
    options,
  )} AS bulk_query(${sql.join(
    [
      ...whereColumnNames.map((columnName) => sql.ident(columnName)),
      ...setColumnNames.map((columnName) =>
        sql.ident(`updated_value_of_${columnName as string}`),
      ),
    ],
    `,`,
  )})) AS bulk_query WHERE ${sql.join(
    whereColumnNames.map(
      (columnName) =>
        sql`${sql.ident(tableName, columnName)} = ${sql.ident(
          `bulk_query`,
          columnName,
        )}`,
    ),
    ` AND `,
  )}`;
}
