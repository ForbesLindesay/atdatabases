import {SqlPart, SqlPartType} from './SqlPart';
import {FormatConfig, FormattedQuery} from './types';

export const formatter: unique symbol = Symbol('SQL Query Formatter');

/**
 * The representation of a SQL query. Call `compile` to turn it into a SQL
 * string with value placeholders.
 *
 * This object is immutable. Instead of changing the object, new `SqlQuery`
 * values will be returned.
 */
export default abstract class SqlQuery<T = any> {
  public abstract get isEmpty(): boolean;
  public abstract get parts(): readonly SqlPart[];
  public abstract get tableName(): string | undefined;

  private _cachedFormatter: FormatConfig | undefined;
  private _cachedFormatResult: FormattedQuery | undefined;

  public setTableName(tableName: string): SqlQuery<T> {
    return new SimpleQuery(this.parts, this.isEmpty, tableName);
  }
  public format(formatter: FormatConfig): FormattedQuery {
    if (this._cachedFormatter === formatter) return this._cachedFormatResult!;
    const result = format(this.parts, formatter);
    this._cachedFormatter = formatter;
    this._cachedFormatResult = result;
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
function format(
  items: readonly SqlPart[],
  format: FormatConfig,
): FormattedQuery {
  const values: unknown[] = [];
  const localIdentifiers = new Map<any, string>();
  return {
    text: formatInternal(items, format, values, localIdentifiers).trim(),
    values,
  };
}

function formatInternal(
  items: readonly SqlPart[],
  {escapeIdentifier, formatValue}: FormatConfig,
  values: unknown[],
  localIdentifiers: Map<any, string>,
): string {
  // Create an empty query object.
  let text = '';

  for (const item of items) {
    switch (item.type) {
      // If this is just raw text, we add it directly to the query text.
      case SqlPartType.RAW: {
        text += item.value;
        break;
      }

      // If we got a value SQL item, add a placeholder and add the value to our
      // placeholder values array.
      case SqlPartType.VALUE: {
        if (
          item.value &&
          typeof item.value === 'object' &&
          formatter in item.value
        ) {
          const formatted = (item.value as any)[formatter](item.value);
          if (!(formatted instanceof SqlQuery)) {
            throw new TypeError(
              'Formatters should always return SqlQuery objects',
            );
          }
          text += formatInternal(
            formatted.parts,
            {escapeIdentifier, formatValue},
            values,
            localIdentifiers,
          );
        } else {
          const {placeholder, value} = formatValue(item.value, values.length);
          text += placeholder;
          values.push(value);
        }
        break;
      }

      // If we got an identifier type, escape the strings and get a local
      // identifier for non-string identifiers.
      case SqlPartType.IDENTIFIER: {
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

      default:
        item satisfies never;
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
      text = lines.map((line) => line.slice(min)).join('\n');
    }
  }
  return text;
}

export class SimpleQuery extends SqlQuery {
  public readonly isEmpty: boolean;
  public readonly parts: readonly SqlPart[];
  public readonly tableName: string | undefined;
  constructor(
    items: readonly SqlPart[],
    isEmpty?: boolean,
    tableName?: string,
  ) {
    super();
    this.isEmpty = isEmpty ?? false;
    this.parts = items;
    this.tableName = tableName;
  }
}
