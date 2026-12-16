import {DomainType} from '@databases/pg-schema-introspect';
import {FileContext} from '@databases/shared-print-types';
import PgPrintContext from '../PgPrintContext';

export default function printDomainType(
  type: DomainType,
  context: PgPrintContext,
  file: FileContext,
): string {
  switch (context.options.domainTypeMode) {
    case 'strict_brand':
    case 'loose_brand':
    case 'alias':
      return file.getImport(
        context.printer.pushTypeDeclaration(
          {type: 'domain', name: type.typeName},
          (identifierName, file) => [
            `type ${identifierName} = ${context.getTypeScriptType(
              type.basetypeID,
              file,
            )}${getBrand(type.typeName, context)};`,
          ],
        ),
      );
    case 'inline':
      return `${context.getTypeScriptType(type.basetypeID, file)}${getBrand(
        type.typeName,
        context,
      )};`;
    default:
      return context.options.domainTypeMode satisfies never;
  }
}

function getBrand(typeName: string, context: PgPrintContext): string {
  switch (context.options.domainTypeMode) {
    case 'strict_brand':
      return ` & {readonly __brand: '${typeName}'}`;
    case 'loose_brand':
      return ` & {readonly __brand?: '${typeName}'}`;
    case 'alias':
    case 'inline':
      return '';
    default:
      return context.options.domainTypeMode satisfies never;
  }
}
