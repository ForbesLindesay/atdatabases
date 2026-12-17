import DataType from './enums/DataType';

// Newer versions of MySQL have renamed some types
const DataTypeAliases: ReadonlyMap<string, DataType> = new Map([
  [`geometrycollection`, `geomcollection`],
]);
export default DataTypeAliases;
