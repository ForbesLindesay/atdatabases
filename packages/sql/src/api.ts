import {SqlPart, SqlPartImplementation, SqlPartType} from './SqlPart';
import SqlQuery, {formatter} from './SqlQuery';

class SimpleQuery extends SqlQuery {
  public readonly isEmpty = false;
  public readonly parts: readonly SqlPart[];
  public readonly tableName = undefined;
  constructor(items: readonly SqlPart[]) {
    super();
    this.parts = items;
  }
}

type LiteralSeparator =
  | ''
  | ','
  | ', '
  | ' AND '
  | ' OR '
  | ') AND ('
  | ') OR ('
  | ';';
const literalSeparators = new Set<LiteralSeparator>([
  '',
  ',',
  ', ',
  ' AND ',
  ' OR ',
  ') AND (',
  ') OR (',
  ';',
]);

/**
 * A template string tag that interpolates literal SQL with placeholder SQL
 * values.
 */
function createQuery(
  strings: TemplateStringsArray,
  ...values: unknown[]
): SqlQuery {
  const items: SqlPart[] = [];

  // Add all of the strings as raw items and values as placeholder values.
  for (let i = 0; i < strings.length; i++) {
    if (strings[i]) {
      items.push(new SqlPartImplementation(SqlPartType.RAW, strings[i]));
    }

    if (i < values.length) {
      const value = values[i];

      // If the value is a `SqlQuery`, add all of its items.
      if (value instanceof SqlQuery) {
        for (const item of value.parts) items.push(item);
      } else {
        const before = strings[i][strings[i].length - 1];
        const after = strings.length > i + 1 ? strings[i + 1][0] : undefined;
        if (
          after &&
          ((before === `'` && after === `'`) ||
            (before === `"` && after === `"`) ||
            (before === '`' && after === '`'))
        ) {
          throw new Error(
            `You do not need to wrap values in 'quotes' when using @databases. Any JavaScript string passed via \${...} syntax is already treated as a string. Please remove the quotes around this value.`,
          );
        }
        if (typeof value === 'bigint') {
          items.push(
            new SqlPartImplementation(SqlPartType.VALUE, value.toString(10)),
          );
        } else {
          items.push(new SqlPartImplementation(SqlPartType.VALUE, value));
        }
      }
    }
  }

  return new SimpleQuery(items);
}

export interface SqlPartsApi {
  readonly __dangerous__raw: (value: string) => SqlPart;
  readonly raw: (strings: TemplateStringsArray) => SqlPart;
  readonly value: (value: unknown) => SqlPart;
  readonly ident: (name: unknown[]) => SqlPart;
}
export interface SqlMethods {
  /**
   * Joins multiple queries together and puts a separator in between if a
   * separator was defined.
   */
  readonly join: (
    queries: readonly SqlQuery[],
    separator?: LiteralSeparator | SqlQuery,
  ) => SqlQuery;
  /**
   * Creates a new query with the raw text.
   */
  readonly __dangerous__rawValue: (text: string) => SqlQuery;
  /**
   * Creates a new query from the array of `SQLItem` parts
   */
  readonly __dangerous__constructFromParts: (
    items: readonly SqlPart[],
  ) => SqlQuery;
  /**
   * Creates a new query with the value. This value will be turned into a
   * placeholder when the query gets compiled.
   */
  readonly value: (value: unknown) => SqlQuery;
  /**
   * Creates an identifier query. Each name will be escaped, and the
   * names will be concatenated with a period (`.`).
   */
  readonly ident: (...names: readonly unknown[]) => SqlQuery;

  readonly registerFormatter: <T>(
    constructor: new (...args: any[]) => T,
    format: (value: T) => SqlQuery,
  ) => void;
  readonly assertSqlQuery: (query: SqlQuery) => void;
  readonly isSqlQuery: (query: unknown) => query is SqlQuery;
  readonly parts: SqlPartsApi;
}
export interface SqlApi extends SqlMethods {
  (strings: TemplateStringsArray, ...values: readonly unknown[]): SqlQuery;
}

const methods: SqlMethods = {
  registerFormatter<T>(
    constructor: new (...args: any[]) => T,
    format: (value: T) => SqlQuery,
  ): void {
    constructor.prototype[formatter] = format;
  },

  join(queries, separator) {
    if (typeof separator === 'string' && !literalSeparators.has(separator)) {
      throw new Error(
        `Please tag your string as an SQL query via "sql.join(..., sql\`${
          separator.includes('`') ? 'your_separator' : separator
        }\`)" or use one of the standard separators: ${[...literalSeparators]
          .map((s) => `"${s}"`)
          .join(', ')}`,
      );
    }
    const items: SqlPart[] = [];
    const separatorItems: readonly SqlPart[] | undefined = separator
      ? typeof separator === 'string'
        ? [new SqlPartImplementation(SqlPartType.RAW, separator)]
        : separator.parts
      : undefined;

    let addedFirst = false;
    // Add the items of all our queries into the `items` array, adding text
    // separator items as necessary.
    for (const query of queries) {
      if (!addedFirst) {
        addedFirst = true;
      } else if (separatorItems) {
        items.push(...separatorItems);
      }
      items.push(...query.parts);
    }

    return new SimpleQuery(items);
  },

  __dangerous__rawValue(text) {
    return new SimpleQuery([new SqlPartImplementation(SqlPartType.RAW, text)]);
  },

  __dangerous__constructFromParts(items) {
    return new SimpleQuery(items);
  },

  value(value) {
    return new SimpleQuery([
      new SqlPartImplementation(SqlPartType.VALUE, value),
    ]);
  },

  ident(...names) {
    return new SimpleQuery([
      new SqlPartImplementation(SqlPartType.IDENTIFIER, names),
    ]);
  },

  assertSqlQuery,
  isSqlQuery,

  parts: {
    __dangerous__raw: (value) =>
      new SqlPartImplementation(SqlPartType.RAW, value),
    raw: (strings) => {
      if (strings.length !== 1)
        throw new Error('Cannot construct items with placeholders');
      return new SqlPartImplementation(SqlPartType.RAW, strings[0]);
    },
    value: (value) => {
      return new SqlPartImplementation(SqlPartType.VALUE, value);
    },
    ident: (name) => {
      return new SqlPartImplementation(SqlPartType.IDENTIFIER, name);
    },
  },
};
// Create the SQL interface we export.
const sql: SqlApi = Object.assign(createQuery, methods);

export default sql;

export function assertSqlQuery(query: SqlQuery): void {
  if (!isSqlQuery(query)) {
    throw new Error(
      'Invalid query, you must use @databases/sql to create your queries.',
    );
  }
}

export function isSqlQuery(query: unknown): query is SqlQuery {
  return query instanceof SqlQuery;
}
