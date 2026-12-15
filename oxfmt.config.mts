import {defineConfig, type OxfmtConfig} from 'oxfmt';

const config: OxfmtConfig = defineConfig({
  bracketSpacing: false,
  singleQuote: true,
  trailingComma: 'all',
  printWidth: 80,
  sortPackageJson: false,
});
export default config;
