export const SqlPartType = {
  RAW: 0,
  VALUE: 1,
  IDENTIFIER: 2,
} as const;

interface ISqlPart<Type, Value> {
  readonly type: Type;
  readonly value: Value;
  readonly tag: () => 'Do not create one of these as an object literal!';
}
/**
 * A single, escaped, `SqlQuery` item. These items are assembled into a SQL
 * query through the compile method.
 */
export type SqlPart =
  | ISqlPart<(typeof SqlPartType)['RAW'], string>
  | ISqlPart<(typeof SqlPartType)['VALUE'], unknown>
  | ISqlPart<(typeof SqlPartType)['IDENTIFIER'], readonly unknown[]>;

export class SqlPartImplementation<Type, Value> implements ISqlPart<
  Type,
  Value
> {
  public readonly type: Type;
  public readonly value: Value;
  constructor(type: Type, value: Value) {
    this.type = type;
    this.value = value;
  }
  tag(): 'Do not create one of these as an object literal!' {
    return 'Do not create one of these as an object literal!';
  }
}
