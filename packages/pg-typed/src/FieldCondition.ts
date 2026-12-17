import {sql, SqlQuery} from '@databases/pg';

export type SpecialFieldCondition<T> =
  | {
      type: 'json_path';
      path: readonly string[];
      query: T | FieldCondition<T>;
    }
  | {type: 'case_insensitive'; query: T | FieldCondition<T>}
  | {type: 'not'; query: T | FieldCondition<T>};
export class FieldCondition<T> {
  protected readonly __query: (
    columnName: SqlQuery,
    toValue: (value: unknown) => unknown,
  ) => SqlQuery;
  protected readonly __special: SpecialFieldCondition<T> | undefined;
  constructor(
    query: (
      columnName: SqlQuery,
      toValue: (value: unknown) => unknown,
    ) => SqlQuery,
    special?: SpecialFieldCondition<T>,
  ) {
    this.__query = query;
    this.__special = special;
  }
  protected __checkFieldType(): T {
    throw new Error(
      'This method is only there to help TypeScript interpret the type',
    );
  }
  static query<T>(
    columnName: SqlQuery,
    // oxlint-disable-next-line typescript/no-redundant-type-constituents
    q: FieldCondition<T> | unknown,
    toValue: (value: unknown) => unknown,
  ): SqlQuery {
    if (q === null) {
      return sql`${columnName} IS NULL`;
    }
    if (q && q instanceof FieldCondition) {
      return q.__query(columnName, toValue);
    }

    return sql`${columnName} = ${toValue(q)}`;
  }
  static getSpecial<T>(
    q: T | FieldCondition<T>,
  ): SpecialFieldCondition<T> | undefined {
    if (q && q instanceof FieldCondition) {
      return q.__special;
    } else {
      return undefined;
    }
  }
  static true<T>(): FieldCondition<T> {
    return TRUE_FIELD_CONDITION;
  }
  static false<T>(): FieldCondition<T> {
    return FALSE_FIELD_CONDITION;
  }
  static isConstant<T>(q: T | FieldCondition<T>): boolean {
    return FieldCondition.isTrue(q) || FieldCondition.isFalse(q);
  }
  static isTrue<T>(q: T | FieldCondition<T>): boolean {
    return q === TRUE_FIELD_CONDITION;
  }
  static isFalse<T>(q: T | FieldCondition<T>): boolean {
    return q === FALSE_FIELD_CONDITION;
  }
}
const TRUE_FIELD_CONDITION = new FieldCondition<any>(() => {
  throw new Error('Check for constant before evaluating field conditions');
});
const FALSE_FIELD_CONDITION = new FieldCondition<any>(() => {
  throw new Error('Check for constant before evaluating field conditions');
});
