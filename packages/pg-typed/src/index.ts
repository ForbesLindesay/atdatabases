import {Queryable, sql} from '@databases/pg';
import {FieldCondition} from './FieldCondition';
import {WhereCombinedCondition, WhereCondition} from './WhereCondition';
import {
  isMultipleResultsFoundError,
  isNoResultFoundError,
  MultipleResultsFoundError,
  NoResultFoundError,
} from './errors';
import {
  PartialSelectQuery,
  SelectQuery,
  SelectQueryMethods,
  UnorderedSelectQuery,
  UnorderedSelectQueryMethods,
} from './SelectQuery';
import {DatabaseSchemaColumn, DatabaseSchemaTable} from './DatabaseSchema';
import {getBulkOperationOptionsBase, Table} from './Table';

export type {
  DatabaseSchemaColumn,
  DatabaseSchemaTable,
  FieldCondition,
  PartialSelectQuery,
  SelectQuery,
  SelectQueryMethods,
  UnorderedSelectQuery,
  UnorderedSelectQueryMethods,
  WhereCombinedCondition,
  WhereCondition,
};
export {
  isMultipleResultsFoundError,
  isNoResultFoundError,
  MultipleResultsFoundError,
  NoResultFoundError,
};

export {
  allOf,
  and,
  anyOf,
  caseInsensitive,
  greaterThan,
  inQueryResults,
  jsonPath,
  lessThan,
  not,
  or,
} from './QueryUtilities';

export type {Table};

function getTable<TRecord, TInsertParameters>(
  tableName: string,
  schemaName: string | undefined,
  serializeValue: (columnName: string, value: unknown) => unknown,
  tableSchema?: DatabaseSchemaTable,
): Table<TRecord, TInsertParameters> {
  const tableId = schemaName
    ? sql.ident(schemaName, tableName)
    : sql.ident(tableName);
  const bulkOperationsBase = tableSchema
    ? getBulkOperationOptionsBase<
        keyof TRecord | keyof TInsertParameters,
        keyof TInsertParameters
      >(tableSchema, {
        schemaName,
        serializeValue,
      })
    : undefined;

  const fresh = new Table<TRecord, TInsertParameters>(
    tableId,
    tableName,
    serializeValue,
    bulkOperationsBase,
  );

  return fresh;
}

type TableHelperFunction<
  TMissingOptions extends keyof PgTypedOptions,
  TResult,
> = 'defaultConnection' extends TMissingOptions
  ? (connectionOrTransaction: Queryable) => TResult
  : (connectionOrTransaction?: Queryable) => TResult;

// type AssertKeyOfTable<TKey extends keyof Table<any, any>> = TKey;
type AssertKeyOfTable<TKey> = TKey;
type PropertiesThatRequireDbSchema = AssertKeyOfTable<
  'bulkDelete' | 'bulkFind' | 'bulkInsert' | 'bulkUpdate'
>;
export type TableHelper<
  TRecord,
  TInsertParameters,
  TMissingOptions extends keyof PgTypedOptions = never,
> = {
  key: <TKey extends keyof TRecord>(
    fieldName: TKey,
    condition?: WhereCondition<TRecord>,
  ) => FieldCondition<TRecord[TKey]>;
} & TableHelperFunction<
  TMissingOptions,
  // 'databaseSchema' extends TMissingOptions
  //   ? Omit<Table<TRecord, TInsertParameters>, PropertiesThatRequireDbSchema>
  //   :
  Table<TRecord, TInsertParameters>
>;

export interface PgTypedOptions {
  schemaName?: string;
  serializeValue?: (
    tableName: string,
    columnName: string,
    value: unknown,
  ) => unknown;
  // TODO: easy aliasing of fields and easy parsing of fields using a similar API to the serializeValue?
  databaseSchema: DatabaseSchemaTable[];
}

// export default function defineTables<TTables>(options: PgTypedOptions): {
//   [TTableName in keyof TTables]: Table<
//     PropertyOf<TTables[TTableName], 'record'>,
//     PropertyOf<TTables[TTableName], 'insert'>
//   >;
// };
// export default function defineTables<TTables>(
//   options: Omit<PgTypedOptions, 'databaseSchema'>,
// ): {
//   [TTableName in keyof TTables]: Table<
//     PropertyOf<TTables[TTableName], 'record'>,
//     PropertyOf<TTables[TTableName], 'insert'>
//   >;
// };
export default function defineTables<TTables>(
  options: Partial<PgTypedOptions> & Pick<PgTypedOptions, 'databaseSchema'>,
): {
  [TTableName in keyof TTables]: Table<
    PropertyOf<TTables[TTableName], 'record'>,
    PropertyOf<TTables[TTableName], 'insert'>
  >;
};
export default function defineTables<TTables>(
  options?: Partial<PgTypedOptions>,
): {
  [TTableName in keyof TTables]: Omit<
    Table<
      PropertyOf<TTables[TTableName], 'record'>,
      PropertyOf<TTables[TTableName], 'insert'>
    >,
    PropertiesThatRequireDbSchema
  >;
};
export default function defineTables<TTables>(
  options: Partial<PgTypedOptions> = {},
): {
  [TTableName in keyof TTables]: Table<
    PropertyOf<TTables[TTableName], 'record'>,
    PropertyOf<TTables[TTableName], 'insert'>
  >;
} {
  if (options.databaseSchema) {
    return Object.fromEntries(
      options.databaseSchema.map((tableSchema) => [
        tableSchema.name,
        getTable(
          tableSchema.name,
          options.schemaName,
          options.serializeValue
            ? (column: string, value: unknown) =>
                options.serializeValue!(tableSchema.name, column, value)
            : getTableSerializeValue(tableSchema),
          tableSchema,
        ),
      ]),
    ) as any;
  }
  return new Proxy(
    {},
    {
      get: (_target, prop, _receiver) => {
        if (prop === 'then') {
          return undefined;
        }
        const tableName = String(prop);
        return getTable(
          tableName,
          options.schemaName,
          options.serializeValue
            ? (column: string, value: unknown) =>
                options.serializeValue!(tableName, column, value)
            : (_column: string, value: unknown) => value,
        );
      },
    },
  ) as any;
}

type PropertyOf<T, TProp extends string> = T extends {
  [k in TProp]: infer TValue;
}
  ? TValue
  : never;

function getTableSerializeValue(
  tableSchema: Pick<DatabaseSchemaTable, 'columns'>,
): (columnName: string, value: unknown) => unknown {
  const jsonColumns = new Set(
    tableSchema.columns
      .filter((c) => c.typeId === 114 || c.typeId === 3_802)
      .map((c) => c.name),
  );
  const jsonArrayColumns = new Set(
    tableSchema.columns
      .filter((c) => c.typeId === 199 || c.typeId === 3_807)
      .map((c) => c.name),
  );
  // oxlint-disable-next-line typescript/no-unnecessary-condition
  return tableSchema
    ? (columnName, value) => {
        if (jsonColumns.has(columnName)) {
          return JSON.stringify(value);
        }
        if (jsonArrayColumns.has(columnName) && Array.isArray(value)) {
          return value.map((v) => JSON.stringify(v));
        }
        return value;
      }
    : (_, value) => value;
}
