import {defineConfig, type OxlintConfig} from 'oxlint';

const config: OxlintConfig = defineConfig({
  plugins: ['eslint', 'typescript', 'unicorn', 'oxc'],
  categories: {
    correctness: 'error',
  },
  options: {
    typeAware: true,
    reportUnusedDisableDirectives: 'error',
  },
  ignorePatterns: [
    '**/node_modules/**',
    '**/lib/**',
    '**/coverage/**',
    '**/dev/**',
    '**/__generated__/**',
  ],
  rules: {
    'typescript/adjacent-overload-signatures': 'error',
    'typescript/no-unsafe-function-type': 'error',
    'typescript/no-namespace': 'error',
    'no-param-reassign': 'error',
    'typescript/no-unnecessary-type-assertion': 'error',
    'prefer-arrow-callback': [
      'error',
      {
        allowNamedFunctions: true,
      },
    ],
    'typescript/prefer-for-of': 'error',
    'typescript/promise-function-async': [
      'error',
      {
        checkArrowFunctions: false,
      },
    ],
    'typescript/unified-signatures': 'error',
    'no-sequences': 'error',
    'no-bitwise': 'error',
    'no-console': [
      'error',
      {
        allow: ['warn', 'error', 'info', 'debug', 'trace'],
      },
    ],
    'no-new-wrappers': 'error',
    'no-empty': 'error',
    'typescript/no-deprecated': 'error',
    'no-template-curly-in-string': 'error',
    'typescript/consistent-type-assertions': [
      'error',
      {
        assertionStyle: 'as',
        objectLiteralTypeAssertions: 'never',
      },
    ],
    'typescript/dot-notation': 'error',
    'no-fallthrough': 'error',
    'typescript/no-extraneous-class': 'error',
    'no-var': 'error',
    'typescript/no-confusing-void-expression': [
      'error',
      {
        ignoreArrowShorthand: true,
      },
    ],
    radix: 'error',
    'typescript/restrict-plus-operands': 'error',
    eqeqeq: [
      'error',
      'always',
      {
        null: 'ignore',
      },
    ],
    'no-duplicate-imports': 'error',
    'prefer-const': 'error',
    'typescript/prefer-readonly': 'error',
    'typescript/prefer-function-type': 'error',
    'one-var': ['error', 'never'],
    'no-unused-vars': [
      'error',
      {
        ignoreRestSiblings: true,
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
      },
    ],

    // Rules from the `correctness` category that currently have violations.
    // TODO: fix the violations and re-enable these rules.
    'typescript/restrict-template-expressions': 'off',
    'typescript/no-base-to-string': 'off',
    'no-control-regex': 'off',
  },
});
export default config;
