import {sql, SqlQuery} from '@databases/pg';
import {FieldCondition} from './FieldCondition';

export class WhereCombinedCondition<TRecord> {
  protected readonly __conditions: readonly WhereCondition<TRecord>[];
  protected readonly __combiner: 'AND' | 'OR';
  constructor(
    conditions: readonly WhereCondition<TRecord>[],
    combiner: 'AND' | 'OR',
  ) {
    this.__conditions = conditions;
    this.__combiner = combiner;
  }
  static query<T>(
    recordIdentifier: string | null,
    q: WhereCondition<T>,
    toValue: (columnName: string, value: unknown) => unknown,
    parentType?: 'AND' | 'OR',
  ): SqlQuery | boolean {
    if (q instanceof WhereCombinedCondition) {
      const conditions = q.__conditions.map((c) =>
        WhereCombinedCondition.query(
          recordIdentifier,
          c,
          toValue,
          q.__combiner,
        ),
      );
      const significantConditions: SqlQuery[] = [];
      switch (q.__combiner) {
        case 'AND': {
          for (const c of conditions) {
            if (c === false) return false;
            if (c !== true) significantConditions.push(c);
          }
          if (!significantConditions.length) return true;
          if (significantConditions.length === 1) {
            return significantConditions[0];
          }
          const query = sql.join(significantConditions, sql` AND `);
          return parentType === 'OR' ? sql`(${query})` : query;
        }
        case 'OR': {
          for (const c of conditions) {
            if (c === true) return true;
            if (c !== false) significantConditions.push(c);
          }
          if (!significantConditions.length) return false;
          if (significantConditions.length === 1) {
            return significantConditions[0];
          }
          const query = sql.join(significantConditions, sql` OR `);
          return parentType === 'AND' ? sql`(${query})` : query;
        }
        default:
          q.__combiner satisfies never;
          throw new Error('Invalid SQL combiner type');
      }
    }
    if (typeof sql.isSqlQuery === 'function' && sql.isSqlQuery(q)) {
      return q;
    }

    const entries = Object.entries(q);
    const fieldTests: SqlQuery[] = [];
    for (const [columnName, value] of entries) {
      if (FieldCondition.isTrue(value)) continue;
      if (FieldCondition.isFalse(value)) return false;
      const sqlFieldTest = FieldCondition.query(
        recordIdentifier
          ? sql.ident(recordIdentifier, columnName)
          : sql.ident(columnName),
        value,

        (v) => toValue(columnName, v),
      );
      fieldTests.push(sqlFieldTest);
    }
    if (fieldTests.length === 0) {
      return true;
    }
    if (fieldTests.length === 1) {
      return fieldTests[0];
    }
    const query = sql.join(fieldTests, sql` AND `);
    return parentType === 'OR' ? sql`(${query})` : query;
  }
}

export type WhereCondition<TRecord> =
  | Partial<{
      readonly [key in keyof TRecord]:
        | TRecord[key]
        | FieldCondition<TRecord[key]>;
    }>
  | WhereCombinedCondition<TRecord>
  | SqlQuery;
