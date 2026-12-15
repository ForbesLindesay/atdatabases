import {defineConfig, type OxlintConfig} from 'oxlint';

const config: OxlintConfig = defineConfig({
  plugins: ['eslint', 'typescript', 'unicorn', 'oxc', 'node', 'import'],
  categories: {
    correctness: 'error',
    nursery: 'error',
    perf: 'error',
    suspicious: 'error',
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
    'typescript/restrict-template-expressions': ['error', {allowNever: true}],
    'no-unused-vars': [
      'error',
      {
        ignoreRestSiblings: true,
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
      },
    ],
    'no-undef': 'off', // checked by TypeScript anyway
    'no-unnecessary-condition': 'off', // TODO: turn this rule on
    'no-await-in-loop': 'off', // TODO: turn this rule on
    'no-map-spread': 'off', // This seems ok to do
    'no-unsafe-type-assertion': 'off', // TODO: turn this rule on
    'no-unsafe-enum-comparison': 'off', // TODO: turn this rule on
    'no-shadow': 'off', // I don't like this rule
    'no-unnecessary-type-parameters': 'off', // TODO: turn this rule on
    'consistent-return': 'error', // TODO: turn this rule on

    // Correctness
    'import/default': 'off', // This seems to have false positives when the only default export is a type

    // Suspicious
    'no-array-reverse': 'off', // Needed for perf reasons
    'no-array-sort': 'off', // Needed for perf reasons
    'no-named-as-default': 'off', // TODO?
    'no-named-as-default-member': 'off', // Style choice
    'no-underscore-dangle': 'off', // Style choice
    'no-unsafe-enum-assignment': 'off', // TODO: enable this rule
  },
  overrides: [
    {
      files: ['**/*.test.*'],
      rules: {
        'no-accumulating-spread': 'off',
        'no-await-in-loop': 'off',
        // Suspicious
        'consistent-function-scoping': 'off',
      },
    },
  ],
});
export default config;
