import {sql, SqlQuery} from '@databases/pg';
import {FieldCondition} from './FieldCondition';
import {WhereCombinedCondition, WhereCondition} from './WhereCondition';

export function anyOf<T>(
  values: Iterable<T | FieldCondition<T>>,
): T | FieldCondition<T> {
  const valuesSet = new Set<T>();
  const parts: (T | FieldCondition<T>)[] = [];
  const caseInsensitiveParts: (T | FieldCondition<T>)[] = [];
  const negatedParts: (T | FieldCondition<T>)[] = [];
  for (const value of values) {
    if (value === null) {
      parts.push(
        new FieldCondition<T>((columnName, toValue) =>
          FieldCondition.query(columnName, null, toValue),
        ),
      );
    } else if (value instanceof FieldCondition) {
      const special = FieldCondition.getSpecial(value);
      if (special?.type === 'case_insensitive') {
        caseInsensitiveParts.push(special.query);
      } else if (special?.type === 'not') {
        negatedParts.push(special.query);
      } else if (FieldCondition.isTrue(value)) {
        return FieldCondition.true();
      } else if (!FieldCondition.isFalse(value)) {
        parts.push(value);
      }
    } else {
      valuesSet.add(value);
    }
  }
  if (caseInsensitiveParts.length) {
    parts.push(caseInsensitive(anyOf(caseInsensitiveParts) as any) as any);
  }
  if (negatedParts.length) {
    const negated = not(allOf(negatedParts));
    if (FieldCondition.isFalse(negated)) {
      // ignore
    } else if (FieldCondition.isTrue(negated)) {
      return FieldCondition.true();
    } else if (negated && negated instanceof FieldCondition) {
      parts.push(negated);
    } else {
      valuesSet.add(negated);
    }
  }
  if (valuesSet.size) {
    if (valuesSet.size === 1) {
      parts.push([...valuesSet][0]);
    } else {
      parts.push(
        new FieldCondition<T>(
          (columnName, toValue) =>
            sql`${columnName} = ANY(${[...valuesSet].map((v) => toValue(v))})`,
        ),
      );
    }
  }
  if (parts.length === 0) return FieldCondition.false();
  if (parts.length === 1) return parts[0];
  return new FieldCondition<T>((columnName, toValue) => {
    const sqlParts = parts.map((p) =>
      FieldCondition.query(columnName, p, toValue),
    );
    return sql`(${sql.join(sqlParts, ' OR ')})`;
  });
}

export function allOf<T>(
  values: Iterable<T | FieldCondition<T>>,
): T | FieldCondition<T> {
  const valuesSet = new Set<T>();
  const parts: (T | FieldCondition<T>)[] = [];
  const negated: (T | FieldCondition<T>)[] = [];
  for (const q of values) {
    if (q && q instanceof FieldCondition) {
      const special = FieldCondition.getSpecial(q);
      if (special?.type === 'not') {
        negated.push(special.query);
      } else if (FieldCondition.isFalse(q)) {
        return q;
      } else if (!FieldCondition.isTrue(q)) {
        parts.push(q);
      }
    } else {
      valuesSet.add(q);
    }
  }
  if (negated.length) {
    const n = not(anyOf(negated));
    if (FieldCondition.isTrue(n)) {
      // ignore
    } else if (FieldCondition.isFalse(n)) {
      return n;
    } else if (n instanceof FieldCondition) {
      parts.push(n);
    } else {
      valuesSet.add(n);
    }
  }
  if (valuesSet.size > 1) {
    return FieldCondition.false();
  } else if (valuesSet.size) {
    parts.push([...valuesSet][0]);
  }
  if (parts.length === 0) return FieldCondition.true();
  if (parts.length === 1) return parts[0];
  return new FieldCondition<T>((columnName, toValue) => {
    const sqlParts = parts.map((p) =>
      FieldCondition.query(columnName, p, toValue),
    );
    return sql`(${sql.join(sqlParts, ' AND ')})`;
  });
}

export function not<T>(value: T | FieldCondition<T>): T | FieldCondition<T> {
  const special = FieldCondition.getSpecial(value);
  if (special?.type === 'not') {
    return special.query;
  }
  if (FieldCondition.isFalse(value)) return FieldCondition.true();
  if (FieldCondition.isTrue(value)) return FieldCondition.false();
  return new FieldCondition<T>(
    (columnName, toValue) => {
      const subQuery = FieldCondition.query(columnName, value, toValue);
      return sql`NOT (${subQuery})`;
    },
    {type: 'not', query: value},
  );
}

export function inQueryResults(query: SqlQuery): FieldCondition<any> {
  return new FieldCondition<any>(
    (columnName) => sql`${columnName} IN (${query})`,
  );
}

export function lessThan<T>(value: T): FieldCondition<T> {
  return new FieldCondition<T>(
    (columnName, toValue) => sql`${columnName} < ${toValue(value)}`,
  );
}

export function greaterThan<T>(value: T): FieldCondition<T> {
  return new FieldCondition<T>(
    (columnName, toValue) => sql`${columnName} > ${toValue(value)}`,
  );
}

export function jsonPath(
  path: readonly string[],
  // oxlint-disable-next-line typescript/no-redundant-type-constituents
  query: FieldCondition<unknown> | unknown,
): FieldCondition<any> {
  if (FieldCondition.isConstant(query)) return query as FieldCondition<unknown>;
  return new FieldCondition<any>(
    (columnName, toValue) =>
      FieldCondition.query(sql`${columnName}#>${path}`, query, toValue),
    {type: 'json_path', path, query},
  );
}

export function caseInsensitive(
  query: string | FieldCondition<string>,
): FieldCondition<string> {
  const special = FieldCondition.getSpecial(query);
  if (special?.type === 'json_path') {
    return jsonPath(special.path, caseInsensitive(special.query));
  }
  if (FieldCondition.isConstant(query)) return query as FieldCondition<string>;
  return new FieldCondition<string>(
    (columnName, toValue) =>
      FieldCondition.query(
        sql`LOWER(CAST(${columnName} AS TEXT))`,
        query,
        (v) => String(toValue(v)).toLowerCase(),
      ),
    {type: 'case_insensitive', query},
  );
}

export function and<TRecord>(
  ...conditions: readonly WhereCondition<TRecord>[]
): WhereCondition<TRecord> {
  return new WhereCombinedCondition(conditions, 'AND');
}
export function or<TRecord>(
  ...conditions: readonly WhereCondition<TRecord>[]
): WhereCondition<TRecord> {
  return new WhereCombinedCondition(conditions, 'OR');
}
