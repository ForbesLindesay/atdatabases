export type DataType_Simple =
  | 'bigint'
  | 'blob'
  | 'date'
  | 'datetime'
  | 'double'
  | 'float'
  | 'geomcollection'
  | 'geometry'
  | 'int'
  | 'json'
  | 'linestring'
  | 'longblob'
  | 'longtext'
  | 'mediumblob'
  | 'mediumint'
  | 'mediumtext'
  | 'multilinestring'
  | 'multipoint'
  | 'multipolygon'
  | 'point'
  | 'polygon'
  | 'smallint'
  | 'text'
  | 'time'
  | 'timestamp'
  | 'tinyblob'
  | 'tinyint'
  | 'tinytext'
  | 'year';

export const DataTypeValues_Simple: readonly DataType_Simple[] = [
  'bigint',
  'blob',
  'date',
  'datetime',
  'double',
  'float',
  'geomcollection',
  'geometry',
  'int',
  'json',
  'linestring',
  'longblob',
  'longtext',
  'mediumblob',
  'mediumint',
  'mediumtext',
  'multilinestring',
  'multipoint',
  'multipolygon',
  'point',
  'polygon',
  'smallint',
  'text',
  'time',
  'timestamp',
  'tinyblob',
  'tinyint',
  'tinytext',
  'year',
];

export type DataType_WithLength =
  | 'binary'
  | 'bit'
  | 'char'
  | 'varbinary'
  | 'varchar';

export const DataTypeValues_WithLength: readonly DataType_WithLength[] = [
  'binary',
  'bit',
  'char',
  'varbinary',
  'varchar',
];

type DataType =
  | DataType_Simple
  | DataType_WithLength
  | 'decimal'
  | 'enum'
  | 'set';
export default DataType;
