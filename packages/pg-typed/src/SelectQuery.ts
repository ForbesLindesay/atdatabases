import {NoResultFoundError, Queryable, sql, SqlQuery} from '@databases/pg';
import {WhereCombinedCondition, WhereCondition} from './WhereCondition';

export type UnorderedSelectQueryMethods =
  | 'toSql'
  | 'one'
  | 'oneRequired'
  | 'all'
  | 'select'
  | 'distinct'
  | 'orderByAscDistinct'
  | 'orderByDescDistinct'
  | 'orderByAsc'
  | 'orderByDesc'
  | 'andWhere';
export type SelectQueryMethods =
  | UnorderedSelectQueryMethods
  | 'first'
  | 'limit';
export interface SelectQuery<TRecord, TMethods extends SelectQueryMethods> {
  toSql(): SqlQuery<TRecord>;

  one(): Promise<TRecord | undefined>;
  oneRequired(): Promise<TRecord>;
  all(): Promise<TRecord[]>;
  first(): Promise<TRecord | undefined>;
  limit(count: number): Promise<TRecord[]>;

  select<
    TKeys extends readonly [keyof TRecord, ...(readonly (keyof TRecord)[])],
  >(
    ...fields: TKeys
  ): PartialSelectQuery<
    Pick<TRecord, TKeys[number]>,
    Exclude<TMethods, 'select'>
  >;
  distinct(
    ...columns: readonly (keyof TRecord)[]
  ): PartialSelectQuery<
    TRecord,
    Exclude<
      TMethods,
      | 'distinct'
      | 'orderByAscDistinct'
      | 'orderByDescDistinct'
      | 'orderByAsc'
      | 'orderByDesc'
    >
  >;
  orderByAscDistinct(
    key: keyof TRecord,
  ): PartialSelectQuery<
    TRecord,
    Exclude<TMethods, 'distinct'> | 'first' | 'limit'
  >;
  orderByDescDistinct(
    key: keyof TRecord,
  ): PartialSelectQuery<
    TRecord,
    Exclude<TMethods, 'distinct'> | 'first' | 'limit'
  >;
  orderByAsc(
    key: keyof TRecord,
  ): PartialSelectQuery<
    TRecord,
    | Exclude<
        TMethods,
        'distinct' | 'orderByAscDistinct' | 'orderByDescDistinct'
      >
    | 'first'
    | 'limit'
  >;
  orderByDesc(
    key: keyof TRecord,
  ): PartialSelectQuery<
    TRecord,
    | Exclude<
        TMethods,
        'distinct' | 'orderByAscDistinct' | 'orderByDescDistinct'
      >
    | 'first'
    | 'limit'
  >;
  andWhere(condition: WhereCondition<TRecord>): this;
}
export type PartialSelectQuery<
  TRecord,
  TMethods extends SelectQueryMethods,
> = Pick<SelectQuery<TRecord, TMethods>, TMethods>;

export type UnorderedSelectQuery<TRecord> = PartialSelectQuery<
  TRecord,
  UnorderedSelectQueryMethods
>;

export function createSelectQuery<TRecord>(
  tableId: SqlQuery,
  tableName: string,
  value: (columnName: string, value: any) => unknown,
  whereCondition: SqlQuery | boolean,
  db: Queryable,
): UnorderedSelectQuery<TRecord> {
  return new SelectQueryImplementation<TRecord>(
    tableId,
    tableName,
    value,
    whereCondition,
    db,
  );
}

class SelectQueryImplementation<TRecord> implements SelectQuery<
  TRecord,
  SelectQueryMethods
> {
  private readonly _tableId: SqlQuery;
  private readonly _tableName: string;
  private readonly _value: (columnName: string, value: any) => unknown;
  private readonly _whereCondition: SqlQuery | boolean;
  public readonly _db: Queryable;

  private _distinctColumnNames: string[] | undefined;
  private readonly _orderByQueries: {
    columnName: string;
    direction: 'ASC' | 'DESC';
  }[] = [];
  private _limitCount: number | undefined;
  private _selectFields: readonly string[] | undefined;
  private readonly _whereAnd: WhereCondition<TRecord>[] = [];

  constructor(
    tableId: SqlQuery,
    tableName: string,
    value: (columnName: string, value: any) => unknown,
    whereCondition: SqlQuery | boolean,
    db: Queryable,
  ) {
    this._tableId = tableId;
    this._tableName = tableName;
    this._value = value;
    this._whereCondition = whereCondition;
    this._db = db;
  }

  private _methodCalled: string | undefined;
  private async _getResults(methodName: string): Promise<TRecord[]> {
    const query = this._toSql(false, methodName);
    if (!query) return [];
    return this._db.query(query);
  }

  private _toSql(required: boolean, methodName: string): SqlQuery<TRecord> | undefined {
    if (this._methodCalled) {
      throw new Error(
        `You cannot use the same query multiple times. ${this._methodCalled} has already been called on this query.`,
      );
    }
    this._methodCalled = methodName;
    const selectFields = this._selectFields;
    const orderByQueries = this._orderByQueries;
    const limitCount = this._limitCount;
    const distinctColumnNames = this._distinctColumnNames;

    const whereCondition =
      this._whereCondition === false
        ? false
        : WhereCombinedCondition.query(
            null,
            new WhereCombinedCondition(
              this._whereCondition === true
                ? this._whereAnd
                : [this._whereCondition, ...this._whereAnd],
              'AND',
            ),

            this._value,
          );

    if (whereCondition === false && !required) return undefined;

    return sql
      .join(
        [
          sql`SELECT`,
          distinctColumnNames?.length
            ? sql`DISTINCT ON (${sql.join(
                distinctColumnNames.map((f) => sql.ident(f)),
                `,`,
              )})`
            : distinctColumnNames
              ? sql`DISTINCT`
              : null,
          selectFields
            ? sql.join(
                selectFields.map((f) => sql.ident(f)),
                ',',
              )
            : sql`*`,
          sql`FROM ${this._tableId}`,
          whereCondition === true
            ? null
            : whereCondition === false
              ? sql`WHERE FALSE`
              : sql`WHERE ${whereCondition}`,
          orderByQueries.length
            ? sql`ORDER BY ${sql.join(
                orderByQueries.map((q) =>
                  q.direction === 'ASC'
                    ? sql`${sql.ident(q.columnName)} ASC`
                    : sql`${sql.ident(q.columnName)} DESC`,
                ),
                sql`, `,
              )}`
            : null,
          limitCount ? sql`LIMIT ${limitCount}` : null,
        ].filter(<T>(v: T): v is Exclude<T, null> => v !== null),
        sql` `,
      )
      .setTableName(this._tableName);
  }

  public toSql(): SqlQuery {
    return this._toSql(true, `toSql`)!;
  }

  public distinct(...columnNames: readonly (keyof TRecord)[]) {
    if (this._distinctColumnNames || this._orderByQueries.length) {
      throw new Error(
        `Cannot add distinct field after adding order by field or add distinct multiple times without ordering`,
      );
    }
    this._distinctColumnNames = [...columnNames] as string[];
    return this;
  }
  private _orderByDistinct(columnName: string, direction: 'ASC' | 'DESC') {
    if (this._distinctColumnNames && !this._distinctColumnNames.length) {
      throw new Error(
        `Cannot call orderByAscDistinct or orderByDescDistinct after calling distinct`,
      );
    }
    this._distinctColumnNames ??= [];
    if (this._distinctColumnNames.length !== this._orderByQueries.length) {
      throw new Error(
        `Cannot call orderByAscDistinct or orderByDescDistinct after calling orderByAscDistinct or orderByDescDistinct`,
      );
    }
    this._distinctColumnNames.push(columnName);
    return this._orderBy(columnName, direction);
  }
  public orderByAscDistinct(columnName: keyof TRecord) {
    return this._orderByDistinct(columnName as string, `ASC`);
  }
  public orderByDescDistinct(columnName: keyof TRecord) {
    return this._orderByDistinct(columnName as string, `DESC`);
  }
  private _orderBy(columnName: string, direction: 'ASC' | 'DESC') {
    this._orderByQueries.push({columnName, direction});
    return this;
  }
  public orderByAsc(columnName: keyof TRecord) {
    return this._orderBy(columnName as string, `ASC`);
  }
  public orderByDesc(columnName: keyof TRecord) {
    return this._orderBy(columnName as string, `DESC`);
  }

  public andWhere(condition: WhereCondition<TRecord>) {
    this._whereAnd.push(condition);
    return this;
  }

  public select<
    TKeys extends readonly [keyof TRecord, ...(readonly (keyof TRecord)[])],
  >(
    ...fields: TKeys
  ): SelectQuery<Pick<TRecord, TKeys[number]>, SelectQueryMethods> {
    if (this._selectFields) {
      throw new Error('Cannot call select fields multiple times on one query');
    }
    this._selectFields = fields as readonly string[];
    return this;
  }

  public async all() {
    return await this._getResults('all');
  }
  public async limit(count: number) {
    if (!this._orderByQueries.length) {
      throw new Error(
        'You cannot call "limit" until after you call "orderByAsc" or "orderByDesc".',
      );
    }
    this._limitCount = count;
    return await this._getResults('limit');
  }
  public async first() {
    if (!this._orderByQueries.length) {
      throw new Error(
        'You cannot call "first" until after you call "orderByAsc" or "orderByDesc".',
      );
    }
    this._limitCount = 1;
    const sql = this._toSql(false, 'first');
    if (!sql) return undefined;
    return this._db.queryOne(sql);
  }
  public async one() {
    const sql = this._toSql(false, 'one');
    if (!sql) return undefined;
    return this._db.queryOne(sql);
  }
  public async oneRequired() {
    const query = this._toSql(false, 'oneRequired');
    if (!query)
      throw new NoResultFoundError(sql``.setTableName(this._tableName));
    return this._db.queryOneRequired(query);
  }
}
