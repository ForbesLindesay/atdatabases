export interface FormattedQuery {
  readonly text: string;
  readonly values: readonly unknown[];
}

export interface FormatConfig {
  readonly escapeIdentifier: (str: string) => string;
  readonly formatValue: (
    value: unknown,
    index: number,
  ) => {readonly placeholder: string; readonly value: unknown};
}
