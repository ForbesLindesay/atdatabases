import * as t from 'funtypes';
import DataType, {
  DataType_Simple,
  DataType_WithLength,
  DataTypeValues_Simple,
  DataTypeValues_WithLength,
} from './enums/DataType';
import DataTypeAliases from './DataTypeAliases';

const IntegerSchema = t.Number.withConstraint(
  (value) =>
    value !== Math.floor(value) ||
    Number.isNaN(value) ||
    value > Number.MAX_SAFE_INTEGER ||
    value < Number.MIN_SAFE_INTEGER
      ? `Expected an integer but got ${value.toString()}`
      : true,
  {name: `Integer`},
);
export interface SimpleColumnType {
  kind: DataType_Simple;
}
const SimpleColumnTypeSchema: t.Codec<SimpleColumnType> = t.Named(
  `SimpleColumnType`,
  t.Object({
    kind: t.Union(...DataTypeValues_Simple.map((v) => t.Literal(v))),
  }),
);

export interface DecimalType {
  kind: 'decimal';
  /**
   * aka "numeric_precision"
   */
  digits: number;
  /**
   * aka "numeric_scale"
   */
  decimals: number;
}
const DecimalTypeSchema: t.Codec<DecimalType> = t.Named(
  `DecimalType`,
  t.Object({
    kind: t.Literal('decimal'),
    /**
     * aka "numeric_precision"
     */
    digits: IntegerSchema,
    /**
     * aka "numeric_scale"
     */
    decimals: IntegerSchema,
  }),
);

export interface EnumType {
  kind: 'enum';
  values: string[];
}
const EnumTypeSchema: t.Codec<EnumType> = t.Named(
  `Enum`,
  t.Object({
    kind: t.Literal('enum'),
    values: t.Array(t.String),
  }),
);
export interface SetType {
  kind: 'set';
  values: string[];
}
const SetTypeSchema: t.Codec<SetType> = t.Named(
  `Set`,
  t.Object({
    kind: t.Literal('set'),
    values: t.Array(t.String),
  }),
);
export interface ColumnTypeWithLength {
  kind: DataType_WithLength;
  length: number;
}
const ColumnTypeWithLengthSchema: t.Codec<ColumnTypeWithLength> = t.Named(
  `ColumnTypeWithLength`,
  t.Object({
    kind: t.Union(...DataTypeValues_WithLength.map((v) => t.Literal(v))),
    length: IntegerSchema,
  }),
);

export type ColumnType =
  | SimpleColumnType
  | DecimalType
  | EnumType
  | SetType
  | ColumnTypeWithLength;
export const ColumnTypeSchema: t.Codec<ColumnType> = t.Union(
  SimpleColumnTypeSchema,
  DecimalTypeSchema,
  EnumTypeSchema,
  SetTypeSchema,
  ColumnTypeWithLengthSchema,
);

export default function getColumnType(column: {
  data_type: DataType;
  column_type: string;
  character_maximum_length: number;
  numeric_precision: number;
  numeric_scale: number;
}): ColumnType {
  return ColumnTypeSchema.parse(
    getColumnTypeInternal(
      DataTypeAliases.get(column.data_type) ?? column.data_type,
      column,
    ),
  );
}

function getColumnTypeInternal(
  kind: DataType,
  column: {
    column_type: string;
    character_maximum_length: number;
    numeric_precision: number;
    numeric_scale: number;
  },
): ColumnType {
  switch (kind) {
    case 'binary':
    case 'char':
    case 'varbinary':
    case 'varchar':
      if (!IntegerSchema.test(column.character_maximum_length)) {
        throw new Error(`Missing column.character_maximum_length for ${kind}`);
      }
      return {kind, length: column.character_maximum_length};
    case 'bit':
      if (!IntegerSchema.test(column.numeric_precision)) {
        throw new Error(
          `Missing column.numeric_precision for ${
            kind
          }: ${JSON.stringify(column)}`,
        );
      }
      return {
        kind,
        length: column.numeric_precision,
      };

    case 'decimal': {
      const match = /^decimal\((\d+),(\d+)\)/.exec(column.column_type);
      if (!match) {
        throw new Error(
          `Missing precision for ${kind}: ${JSON.stringify(column)}`,
        );
      }
      return {
        kind,
        digits: parseInt(match[1], 10),
        decimals: parseInt(match[2], 10),
      };
    }
    case 'enum':
      return {
        kind,
        values: parseValuesList(column.column_type.slice(`enum`.length)),
      };
    case 'set':
      return {
        kind,
        values: parseValuesList(column.column_type.slice(`set`.length)),
      };

    // case 'bigint':
    // case 'int':
    // case 'mediumint':
    // case 'smallint':
    // case 'tinyint':
    // case 'year':
    //   return {kind: column.data_type};
    default:
      // if (column.data_type !== column.column_type) {
      //   throw new Error(`Unexpected column format: ${JSON.stringify(column)}`);
      // }
      return {kind};
  }
}

function parseValuesList(input: string): string[] {
  const result: string[] = [];
  let rest = input.slice(1);
  let state: 'default' | 'in_string' | 'found_quote' | 'in_list' = 'default';
  let current = '';
  while (rest) {
    switch (state) {
      case 'default':
        if (!rest.startsWith(`'`)) {
          throw new Error(
            `Invalid values list: "${input}", expected "'" but got "${rest}"`,
          );
        }
        rest = rest.slice(1);
        state = 'in_string';
        break;
      case 'in_string':
        if (rest.startsWith(`'`)) {
          state = 'found_quote';
        } else {
          current += rest[0];
        }
        rest = rest.slice(1);
        break;
      case 'found_quote':
        if (rest.startsWith(`'`)) {
          state = 'in_string';
          current += `'`;
          rest = rest.slice(1);
        } else {
          state = 'in_list';
          result.push(current);
          current = '';
        }
        break;
      case 'in_list':
        if (rest.startsWith(`)`)) {
          return result;
        }
        if (!rest.startsWith(`,'`)) {
          throw new Error(`Invalid values list: "${input}"`);
        }
        rest = rest.slice(1);
        state = 'default';
        break;
      default:
        state satisfies never;
        throw new Error(`Invalid values list: "${input}"`);
    }
  }
  throw new Error(`Invalid values list: "${input}"`);
}
