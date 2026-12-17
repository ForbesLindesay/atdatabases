import {
  Queryable,
  sql,
  SqlPart,
  SqlQuery,
  SqlQueryBuilder,
  SqlQueryBuildResult,
} from '@databases/pg';
import {WhereCombinedCondition, WhereCondition} from './WhereCondition';

export type UnorderedSelectQueryMethods =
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
  first(): PartialSelectQuery<TRecord, Exclude<TMethods, 'first' | 'limit'>>;
  limit(
    count: number,
  ): PartialSelectQuery<TRecord, Exclude<TMethods, 'first' | 'limit'>>;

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
> = Pick<SelectQuery<TRecord, TMethods>, TMethods> & SqlQuery<TRecord>;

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

class SelectQueryImplementation<TRecord>
  extends SqlQueryBuilder<TRecord>
  implements SelectQuery<TRecord, SelectQueryMethods>
{
  private readonly _tableId: SqlQuery;
  public readonly tableName: string;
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
    super();
    this._tableId = tableId;
    this.tableName = tableName;
    this._value = value;
    this._whereCondition = whereCondition;
    this._db = db;
  }

  protected _build(): SqlQueryBuildResult {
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

    const parts: SqlPart[] = [sql.parts.raw`SELECT `];
    if (distinctColumnNames?.length) {
      parts.push(
        ...sql` DISTINCT ON (${sql.join(
          distinctColumnNames.map((f) => sql.ident(f)),
          `,`,
        )}) `.parts,
      );
    } else if (distinctColumnNames) {
      parts.push(sql.parts.raw`DISTINCT `);
    }
    if (selectFields) {
      parts.push(
        ...sql.join(
          selectFields.map((f) => sql.ident(f)),
          ',',
        ).parts,
      );
    } else {
      parts.push(sql.parts.raw`*`);
    }
    parts.push(sql.parts.raw` FROM `);
    parts.push(...this._tableId.parts);
    if (whereCondition === true) {
      // no condition
    } else if (whereCondition === false) {
      parts.push(sql.parts.raw` WHERE FALSE`);
    } else {
      parts.push(sql.parts.raw` WHERE `, ...whereCondition.parts);
    }
    if (orderByQueries.length) {
      parts.push(
        ...sql` ORDER BY ${sql.join(
          orderByQueries.map((q) =>
            q.direction === 'ASC'
              ? sql`${sql.ident(q.columnName)} ASC`
              : sql`${sql.ident(q.columnName)} DESC`,
          ),
          sql`, `,
        )}`.parts,
      );
    }
    if (limitCount) {
      parts.push(sql.parts.raw` LIMIT `, sql.parts.value(limitCount));
    }
    return {isEmpty: whereCondition === false, parts};
  }

  public toSql(): SqlQuery<TRecord> {
    return this;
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
  ): PartialSelectQuery<Pick<TRecord, TKeys[number]>, SelectQueryMethods> {
    if (this._selectFields) {
      throw new Error('Cannot call select fields multiple times on one query');
    }
    this._selectFields = fields as readonly string[];
    return this;
  }
  public limit(count: number) {
    if (!this._orderByQueries.length) {
      throw new Error(
        'You cannot call "limit" until after you call "orderByAsc" or "orderByDesc".',
      );
    }
    this._limitCount = count;
    return this;
  }
  public first() {
    return this.limit(1);
  }
}
