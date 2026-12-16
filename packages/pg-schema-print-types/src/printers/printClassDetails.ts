import {
  Attribute,
  ClassDetails,
  ClassKind,
  ConstraintType,
} from '@databases/pg-schema-introspect';
import {FileContext, FileExport} from '@databases/shared-print-types';
import PgPrintContext from '../PgPrintContext';

export default function printClassDetails(
  type: ClassDetails,
  context: PgPrintContext,
): {DatabaseRecord: FileExport; InsertParameters: FileExport} {
  if (
    type.kind !== ClassKind.OrdinaryTable &&
    type.kind !== ClassKind.PartitionedTable
  ) {
    throw new Error(
      'printClassDetails only supports ordinary or partitioned tables at the moment.',
    );
  }
  const DatabaseRecord = context.printer.pushTypeDeclaration(
    {type: 'class', name: type.className},
    (identifierName, file) => [
      ...getClassComment(type),
      `interface ${identifierName} {`,
      ...type.attributes.flatMap((attribute) => [
        ...getAttributeComment(attribute),
        `  ${attribute.attributeName}: ${getAttributeType(
          type,
          attribute,
          context,
          file,
        )}`,
      ]),
      `}`,
    ],
  );

  context.printer.pushReExport(
    {type: 're_export', of: {type: 'class', name: type.className}},
    DatabaseRecord,
  );

  const InsertParameters = context.printer.pushTypeDeclaration(
    {type: 'insert_parameters', name: type.className},
    (identifierName, file) => [
      ...getClassComment(type),
      `interface ${identifierName} {`,
      ...type.attributes.flatMap((attribute) => [
        ...getAttributeComment(attribute),
        `  ${attribute.attributeName}${optionalOnInsert(
          attribute,
          context,
        )}: ${getAttributeType(type, attribute, context, file)}`,
      ]),
      `}`,
    ],
  );

  context.printer.pushReExport(
    {type: 're_export', of: {type: 'insert_parameters', name: type.className}},
    InsertParameters,
  );

  return {DatabaseRecord, InsertParameters};
}

function getClassComment(cls: ClassDetails): string[] {
  const commentLines = [];
  if (cls.comment?.trim()) {
    commentLines.push(...cls.comment.trim().split('\n'));
  }
  if (commentLines.length) {
    return [`/**`, ...commentLines.map((l) => ` * ${l}`), ` */`];
  } else {
    return [];
  }
}
function getAttributeComment(attribute: Attribute): string[] {
  const commentLines = [];
  // oxlint-disable-next-line typescript/no-unnecessary-condition
  if (attribute.comment?.trim()) {
    commentLines.push(...attribute.comment.trim().split('\n'));
  }
  if (attribute.default) {
    if (commentLines.length) commentLines.push(``);
    commentLines.push(`@default ${attribute.default}`);
  }
  if (commentLines.length) {
    return [`  /**`, ...commentLines.map((l) => `   * ${l}`), `   */`];
  } else {
    return [];
  }
}

function getAttributeType(
  type: ClassDetails,
  attribute: Attribute,
  context: PgPrintContext,
  file: FileContext,
): string {
  if (!attribute.notNull) {
    return `(${getAttributeType(
      type,
      {...attribute, notNull: true},
      context,
      file,
    )}) | null`;
  }

  const columnTypeOverride =
    context.options.columnTypeOverrides[
      `${type.schemaName}.${type.className}.${attribute.attributeName}`
    ] ||
    context.options.columnTypeOverrides[
      `${type.className}.${attribute.attributeName}`
    ];
  if (columnTypeOverride) {
    return columnTypeOverride;
  }

  const constraints = type.constraints.filter((c) =>
    c.tableAttributeNumbers.includes(attribute.attributeNumber),
  );
  // First check if this attribute is a foreign key. If it is, write the type
  // as a reference to that other table's attribute
  for (const constraint of constraints) {
    if (
      constraint.constraintType === ConstraintType.ForeignKey &&
      constraint.referencedClassID !== type.classID
    ) {
      const referencedClass = context.getClass(constraint.referencedClassID);
      if (referencedClass) {
        const referencedAttributeNumber =
          constraint.referencedAttributeNumbers[
            constraint.tableAttributeNumbers.indexOf(attribute.attributeNumber)
          ];
        const referencedAttribute = referencedClass.attributes.find(
          (a) => a.attributeNumber === referencedAttributeNumber,
        );
        if (referencedAttribute) {
          const {DatabaseRecord} = printClassDetails(referencedClass, context);
          return `${file.getImport(DatabaseRecord)}['${
            referencedAttribute.attributeName
          }']`;
        }
      }
    }
  }
  // If it's not a foreign key, check if it's a primary key.
  // If it is a primary key, we may want to use a branded type.
  for (const constraint of constraints) {
    if (constraint.constraintType === ConstraintType.PrimaryKey) {
      return handleBrand(type.className, attribute, context, file);
    }
  }
  return context.getTypeScriptType(attribute.typeID, file);
}

function optionalOnInsert(
  attribute: Attribute,
  context: PgPrintContext,
): string {
  if (!attribute.notNull) return '?';
  if (
    attribute.hasDefault &&
    (!context.options.requireExplicitDefaults ||
      isDynamicDefault(attribute.default.trim().toLowerCase()))
  ) {
    return '?';
  }
  return '';
}
function isDynamicDefault(defaultValue: string): boolean {
  let inString = false;
  for (const character of defaultValue) {
    if (character === '"' || character === "'") {
      inString = !inString;
    }
    if (!inString && character === '(') {
      return true;
    }
  }
  return defaultValue === 'current_timestamp';
}

function handleBrand(
  className: string,
  attribute: Attribute,
  context: PgPrintContext,
  file: FileContext,
): string {
  switch (context.options.primaryKeyTypeMode) {
    case 'strict_brand':
    case 'loose_brand':
      return file.getImport(
        context.printer.pushTypeDeclaration(
          {
            type: 'primary_key',
            name: className,
            columnName: attribute.attributeName,
          },
          (identifierName, file) => [
            `type ${identifierName} = ${context.getTypeScriptType(
              attribute.typeID,
              file,
            )}${getIdBrand(context, className, attribute)}`,
          ],
        ),
      );
    case 'inline_loose_brand':
    case 'inline_strict_brand':
    case 'inline_no_brand':
      return `${context.getTypeScriptType(attribute.typeID, file)}${getIdBrand(
        context,
        className,
        attribute,
      )}`;
    default:
      return context.options.primaryKeyTypeMode satisfies never;
  }
}

function getIdBrand(
  context: PgPrintContext,
  className: string,
  attribute: Attribute,
): string {
  switch (context.options.primaryKeyTypeMode) {
    case 'inline_loose_brand':
    case 'loose_brand':
      return ` & {readonly __brand?: '${className}_${attribute.attributeName}'}`;
    case 'inline_strict_brand':
    case 'strict_brand':
      return ` & {readonly __brand: '${className}_${attribute.attributeName}'}`;
    case 'inline_no_brand':
      return '';
    default:
      return context.options.primaryKeyTypeMode satisfies never;
  }
}
