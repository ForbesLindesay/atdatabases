import {sql, SqlQuery} from '@databases/pg';
import {FieldCondition} from '../FieldCondition';
import {WhereCombinedCondition} from '../WhereCondition';
import {anyOf, not} from '..';

function formatQuery(result: SqlQuery) {
  return result.format({
    formatValue: (value) => ({
      placeholder: `{ ${JSON.stringify(value)} }`,
      value,
    }),
    escapeIdentifier: (name) => `_${name}_`,
  }).text;
}
function fieldCondition(condition: any) {
  if (FieldCondition.isTrue(condition)) return true;
  if (FieldCondition.isFalse(condition)) return false;
  return formatQuery(FieldCondition.query(sql`id`, condition, (v) => v));
}
function whereCondition(condition: any) {
  const result = WhereCombinedCondition.query(
    null,
    condition,
    (_columnName, value) => value,
  );
  if (typeof result === 'boolean') return result;
  return formatQuery(result);
}

test('anyOf', () => {
  expect(fieldCondition(anyOf([]))).toBe(false);
  expect(fieldCondition(anyOf([not(1), not(2)]))).toBe(true);
  expect(fieldCondition(anyOf([1]))).toMatchInlineSnapshot(`"id = { 1 }"`);
  expect(fieldCondition(anyOf([1, 2]))).toMatchInlineSnapshot(
    `"id = ANY({ [1,2] })"`,
  );
  expect(fieldCondition(anyOf([null]))).toMatchInlineSnapshot(`"id IS NULL"`);
  expect(fieldCondition(anyOf([null, 1]))).toMatchInlineSnapshot(
    `"(id IS NULL OR id = { 1 })"`,
  );
  expect(fieldCondition(anyOf([null, 1, 2]))).toMatchInlineSnapshot(
    `"(id IS NULL OR id = ANY({ [1,2] }))"`,
  );
  expect(fieldCondition(anyOf([not(1), 3, 4]))).toMatchInlineSnapshot(
    `"(NOT (id = { 1 }) OR id = ANY({ [3,4] }))"`,
  );
  expect(
    fieldCondition(
      anyOf([1, anyOf([2]), anyOf([3, 4]), anyOf([5, 6]), anyOf([5, 6])]),
    ),
  ).toMatchInlineSnapshot(
    `"(id = ANY({ [3,4] }) OR id = ANY({ [5,6] }) OR id = ANY({ [5,6] }) OR id = ANY({ [1,2] }))"`,
  );

  expect(whereCondition({id: anyOf([])})).toBe(false);
  expect(whereCondition({id: anyOf([])})).toBe(false);
  expect(whereCondition({id: anyOf([not(1), not(2)])})).toBe(true);
  expect(
    whereCondition({id: anyOf([null, 1]), value: anyOf([1, 2])}),
  ).toMatchInlineSnapshot(
    `"(_id_ IS NULL OR _id_ = { 1 }) AND _value_ = ANY({ [1,2] })"`,
  );
});
test('');
