import {PrintOptions} from '@databases/shared-print-types';
import PgConfig, {
  DEFAULT_CONFIG,
  PgTypesDomainTypeMode,
  PgTypesEnumTypeMode,
  PgTypesPrimaryKeyTypeMode,
} from '@databases/pg-config';
import TypeID from './TypeID';

export default class PgPrintOptions implements PrintOptions<TypeID> {
  private readonly _config: Partial<PgConfig['types']>;
  constructor(config: Partial<PgConfig['types']>) {
    this._config = config;
  }

  private _v<const TKey extends keyof PgConfig['types']>(
    key: TKey,
  ): PgConfig['types'][TKey] {
    return (this._config as any)[key] ?? DEFAULT_CONFIG.types[key];
  }
  public getSchemaJsonFileName(): string | null {
    if (this._config.schemaJsonFileName !== undefined) {
      return this._config.schemaJsonFileName;
    } else {
      return DEFAULT_CONFIG.types.schemaJsonFileName;
    }
  }
  public get domainTypeMode(): PgTypesDomainTypeMode {
    return this._v('domainTypeMode');
  }
  public get enumTypeMode(): PgTypesEnumTypeMode {
    return this._v('enumTypeMode');
  }
  public get primaryKeyTypeMode(): PgTypesPrimaryKeyTypeMode {
    return this._v('primaryKeyTypeMode');
  }

  public get columnTypeOverrides(): Record<string, string | undefined> {
    return this._v('columnTypeOverrides');
  }
  public get typeOverrides(): Record<string, string | undefined> {
    return this._v('typeOverrides');
  }
  public get requireExplicitDefaults(): boolean {
    return this._v('requireExplicitDefaults');
  }

  getExportPriority(id: TypeID): number {
    switch (id.type) {
      case 'schema':
        return 0;
      case 'class':
        return 2;
      case 'insert_parameters':
      case 'primary_key':
      case 'enum':
      case 'domain':
        return 3;
      case 'serializeValue':
        return 4;
      case 're_export':
        return 5;
      default:
        return id satisfies never;
    }
  }
  getExportNameTemplate(id: TypeID): string {
    switch (id.type) {
      case 'schema':
        return this._v('schemaTypeName');
      case 'class':
        return this._v('tableTypeName');
      case 'insert_parameters':
        return this._v('tableInsertParametersTypeName');
      case 'primary_key':
        return this._v('primaryKeyTypeName');
      case 'enum':
        return this._v('enumTypeName');
      case 'domain':
        return this._v('domainTypeName');
      case 'serializeValue':
        return this._v('serializeValueTypeName');
      case 're_export':
        return this.getExportNameTemplate(id.of);
      default:
        return id satisfies never;
    }
  }
  getFilenameTemplate(id: TypeID): string {
    switch (id.type) {
      case 'schema':
        return this._v('schemaFileName');
      case 'class':
        return this._v('tableFileName');
      case 'insert_parameters':
        return this._v('tableInsertParametersFileName');
      case 'primary_key':
        return this._v('primaryKeyFileName');
      case 'enum':
        return this._v('enumFileName');
      case 'domain':
        return this._v('domainFileName');
      case 'serializeValue':
        return this._v('serializeValueFileName');
      case 're_export':
        switch (id.of.type) {
          case 'class': {
            if (this._config.tableReExportFileName === null) {
              return this.getFilenameTemplate(id.of);
            }
            return (
              this._v('tableReExportFileName') ??
              this.getFilenameTemplate(id.of)
            );
          }
          case 'insert_parameters':
            if (this._config.tableInsertParametersReExportFileName === null) {
              return this.getFilenameTemplate(id.of);
            }
            return (
              this._v('tableInsertParametersReExportFileName') ??
              this.getFilenameTemplate(id.of)
            );
          default:
            id.of satisfies never;
            throw new Error('Invalid generated type kind');
        }
      default:
        return id satisfies never;
    }
  }
  getTemplateValues(id: TypeID): Record<string, string> {
    switch (id.type) {
      case 'schema':
      case 'serializeValue':
        return {};
      case 'class':
      case 'insert_parameters':
        return {TABLE_NAME: id.name};
      case 'primary_key':
        return {
          TABLE_NAME: id.name,
          COLUMN_NAME: id.columnName,
        };
      case 'enum':
      case 'domain':
        return {TYPE_NAME: id.name};
      case 're_export':
        return this.getTemplateValues(id.of);
      default:
        return id satisfies never;
    }
  }
}
