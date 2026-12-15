export const SQLItemType = {
  RAW: 0,
  VALUE: 1,
  IDENTIFIER: 2,
} as const;
/**
 * A single, escaped, `SQLQuery` item. These items are assembled into a SQL
 * query through the compile method.
 */
export type SQLItem =
  | {readonly type: typeof SQLItemType.RAW; readonly value: string}
  | {readonly type: typeof SQLItemType.VALUE; readonly value: unknown}
  | {readonly type: typeof SQLItemType.IDENTIFIER; readonly value: unknown[]};

export interface FormatConfig {
  readonly escapeIdentifier: (str: string) => string;
  readonly formatValue: (
    value: unknown,
    index: number,
  ) => {readonly placeholder: string; readonly value: unknown};
}

export interface FormattedQuery {
  readonly text: string;
  readonly values: readonly unknown[];
}

const formatter = Symbol('SQL Query Formatter');

type LiteralSeparator =
  '' | ',' | ', ' | ' AND ' | ' OR ' | ') AND (' | ') OR (' | ';';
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
 * The representation of a SQL query. Call `compile` to turn it into a SQL
 * string with value placeholders.
 *
 * This object is immutable. Instead of changing the object, new `SQLQuery`
 * values will be returned.
 *
 * The constructor for this class is private and may not be called.
 */
abstract class SQLQuery<T = unknown> {
  public static items = {
    raw: (strings: TemplateStringsArray): SQLItem => {
      if (strings.length !== 1)
        throw new Error('Cannot construct items with placeholders');
      return {type: SQLItemType.RAW, value: strings[0]};
    },
    value: (value: unknown): SQLItem => {
      return {type: SQLItemType.VALUE, value};
    },
    ident: (name: unknown[]): SQLItem => {
      return {type: SQLItemType.IDENTIFIER, value: name};
    },
  };
  public static registerFormatter<T>(
    constructor: new (...args: any[]) => T,
    format: (value: T) => SQLQuery,
  ): void {
    constructor.prototype[formatter] = format;
  }
  /**
   * A template string tag that interpolates literal SQL with placeholder SQL
   * values.
   */
  public static query(
    strings: TemplateStringsArray,
    ...values: Array<any>
  ): SQLQuery {
    const items: Array<SQLItem> = [];

    // Add all of the strings as raw items and values as placeholder values.
    for (let i = 0; i < strings.length; i++) {
      if (strings[i]) {
        items.push({type: SQLItemType.RAW, value: strings[i]});
      }

      if (i < values.length) {
        const value = values[i];

        // If the value is a `SQLQuery`, add all of its items.
        if (value instanceof SQLQuery) {
          for (const item of value.parts) items.push(item);
        } else {
          if (value && typeof value === 'object' && formatter in value) {
            const formatted = value[formatter](value);
            if (!(formatted instanceof SQLQuery)) {
              throw new Error(
                'Formatters should always return SQLQuery objects',
              );
            }
            for (const item of formatted.parts) items.push(item);
          } else {
            const before = strings[i][strings[i].length - 1];
            const after =
              strings.length > i + 1 ? strings[i + 1][0] : undefined;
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
              items.push({type: SQLItemType.VALUE, value: value.toString(10)});
            } else {
              items.push({type: SQLItemType.VALUE, value});
            }
          }
        }
      }
    }

    return new SimpleSqlQuery(items);
  }

  /**
   * Joins multiple queries together and puts a separator in between if a
   * separator was defined.
   */
  public static join(
    queries: Array<SQLQuery>,
    separator?: LiteralSeparator | SQLQuery,
  ): SQLQuery {
    if (typeof separator === 'string' && !literalSeparators.has(separator)) {
      throw new Error(
        `Please tag your string as an SQL query via "sql.join(..., sql\`${
          separator.includes('`') ? 'your_separator' : separator
        }\`)" or use one of the standard speparators: ${[...literalSeparators]
          .map((s) => `"${s}"`)
          .join(', ')}`,
      );
    }
    const items: Array<SQLItem> = [];
    const separatorItems: readonly SQLItem[] | undefined = separator
      ? typeof separator === 'string'
        ? [{type: SQLItemType.RAW, value: separator}]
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

    return new SimpleSqlQuery(items);
  }

  /**
   * Creates a new query with the raw text.
   */
  public static __dangerous__rawValue(text: string): SQLQuery {
    return new SimpleSqlQuery([{type: SQLItemType.RAW, value: text}]);
  }

  /**
   * Creates a new query from the array of `SQLItem` parts
   */
  public static __dangerous__constructFromParts(
    items: readonly SQLItem[],
  ): SQLQuery {
    return new SimpleSqlQuery(items);
  }

  /**
   * Creates a new query with the value. This value will be turned into a
   * placeholder when the query gets compiled.
   */
  public static value(value: any): SQLQuery {
    return new SimpleSqlQuery([{type: SQLItemType.VALUE, value}]);
  }

  /**
   * Creates an identifier query. Each name will be escaped, and the
   * names will be concatenated with a period (`.`).
   */
  public static ident(...names: Array<any>): SQLQuery {
    return new SimpleSqlQuery([{type: SQLItemType.IDENTIFIER, value: names}]);
  }

  public static noop(): SQLQuery<never> {
    return NOOP_SQL_QUERY;
  }

  private _lastFormat: FormatConfig | undefined;
  private _cached: FormattedQuery | undefined;

  public readonly isNoOp: boolean;
  public abstract get parts(): readonly SQLItem[];
  constructor(isNoOp: boolean) {
    this.isNoOp = isNoOp;
  }

  public format(formatter: FormatConfig): FormattedQuery {
    if (formatter === this._lastFormat) return this._cached!;
    const result = (this._cached = formatStandard(this.parts, formatter));
    this._lastFormat = formatter;
    return result;
  }
  /**
   * This method only exists to tell TypeScript the type of
   * rows this query returns
   */
  public '~type'(): T[] {
    return [];
  }
}
class SimpleSqlQuery<T = unknown> extends SQLQuery<T> {
  /**
   * The internal array of SQL items. This array is never mutated, only cloned.
   */
  public readonly parts: readonly SQLItem[];
  constructor(items: readonly SQLItem[], isNoOp: boolean = false) {
    super(isNoOp);
    this.parts = items;
  }
}
export {SQLQuery};

function formatStandard(
  items: readonly SQLItem[],
  {escapeIdentifier, formatValue}: FormatConfig,
): {
  text: string;
  values: unknown[];
} {
  // Create an empty query object.
  let text = '';
  const values = [];

  const localIdentifiers = new Map<any, string>();

  for (const item of items) {
    switch (item.type) {
      // If this is just raw text, we add it directly to the query text.
      case SQLItemType.RAW: {
        text += item.value;
        break;
      }

      // If we got a value SQL item, add a placeholder and add the value to our
      // placeholder values array.
      case SQLItemType.VALUE: {
        const {placeholder, value} = formatValue(item.value, values.length);
        text += placeholder;
        values.push(value);
        break;
      }

      // If we got an identifier type, escape the strings and get a local
      // identifier for non-string identifiers.
      case SQLItemType.IDENTIFIER: {
        text += item.value
          .map((name): string => {
            if (typeof name === 'string') return escapeIdentifier(name);

            if (!localIdentifiers.has(name))
              localIdentifiers.set(name, `__local_${localIdentifiers.size}__`);

            return escapeIdentifier(localIdentifiers.get(name)!);
          })
          .join('.');
        break;
      }
    }
  }

  if (text.trim()) {
    const lines = text.split('\n');
    const min = Math.min(
      ...lines
        .filter((l) => l.trim() !== '')
        .map((l) => /^\s*/.exec(l)![0].length),
    );
    if (min) {
      text = lines.map((line) => line.substr(min)).join('\n');
    }
  }
  return {text: text.trim(), values};
}

/**
 * The interface we actually expect people to use.
 */
export type SQL = typeof SQLQuery.query & {
  readonly items: typeof SQLQuery.items;
  readonly noop: () => SQLQuery<never>;
  readonly join: typeof SQLQuery.join;
  readonly __dangerous__rawValue: typeof SQLQuery.__dangerous__rawValue;
  readonly __dangerous__constructFromParts: typeof SQLQuery.__dangerous__constructFromParts;
  readonly value: typeof SQLQuery.value;
  readonly ident: typeof SQLQuery.ident;
  readonly registerFormatter: typeof SQLQuery.registerFormatter;
  readonly isSqlQuery: (query: unknown) => query is SQLQuery;
};

// tslint:disable:no-unbound-method
// Create the SQL interface we export.
const sql: SQL = Object.assign(SQLQuery.query, {
  items: SQLQuery.items,
  noop: SQLQuery.noop,
  join: SQLQuery.join,
  __dangerous__rawValue: SQLQuery.__dangerous__rawValue,
  __dangerous__constructFromParts: SQLQuery.__dangerous__constructFromParts,
  value: SQLQuery.value,
  ident: SQLQuery.ident,
  registerFormatter: SQLQuery.registerFormatter,
  isSqlQuery,
});
// tslint:enable:no-unbound-method

export default sql;

export function isSqlQuery(query: unknown): query is SQLQuery {
  return query instanceof SQLQuery;
}

export function assertSqlQuery(query: SQLQuery): void {
  if (!isSqlQuery(query)) {
    throw new Error(
      'Invalid query, you must use @databases/sql to create your queries.',
    );
  }
}

const NOOP_SQL_QUERY = new SimpleSqlQuery<never>([], true);
