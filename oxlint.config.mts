import {defineConfig, type OxlintConfig} from 'oxlint';

const config: OxlintConfig = defineConfig({
  plugins: ['eslint', 'typescript', 'unicorn', 'oxc'],
  categories: {
    correctness: 'off',
  },
  options: {
    typeAware: true,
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
    'typescript/no-wrapper-object-types': 'error',
    'typescript/no-unsafe-function-type': 'error',
    'typescript/no-namespace': 'error',
    'no-param-reassign': 'error',
    'typescript/triple-slash-reference': 'error',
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
    'typescript/await-thenable': 'error',
    'no-sequences': 'error',
    'no-bitwise': 'error',
    'no-cond-assign': 'error',
    'no-console': [
      'error',
      {
        allow: ['warn', 'error', 'info', 'debug', 'trace'],
      },
    ],
    'no-new-wrappers': 'error',
    'no-debugger': 'error',
    'no-dupe-class-members': 'error',
    'no-duplicate-case': 'error',
    'no-empty': 'error',
    'no-eval': 'error',
    'typescript/no-floating-promises': 'error',
    'typescript/no-deprecated': 'error',
    'typescript/unbound-method': 'error',
    'typescript/no-for-in-array': 'error',
    'no-template-curly-in-string': 'error',
    'typescript/no-misused-new': 'error',
    'typescript/consistent-type-assertions': [
      'error',
      {
        assertionStyle: 'as',
        objectLiteralTypeAssertions: 'never',
      },
    ],
    'no-sparse-arrays': 'error',
    'typescript/dot-notation': 'error',
    'no-fallthrough': 'error',
    'typescript/no-this-alias': 'error',
    'typescript/no-extraneous-class': 'error',
    'no-unsafe-finally': 'error',
    'no-unused-expressions': [
      'error',
      {
        allowShortCircuit: true,
      },
    ],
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
    'use-isnan': 'error',
    'no-duplicate-imports': 'error',
    'typescript/no-unsafe-declaration-merging': 'error',
    'prefer-const': 'error',
    'typescript/prefer-readonly': 'error',
    'typescript/prefer-function-type': 'error',
    'one-var': ['error', 'never'],
    'no-shadow-restricted-names': 'error',
  },
});
export default config;
