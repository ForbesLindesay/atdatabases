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
    // Correctness
    'typescript/restrict-template-expressions': ['error', {allowNever: true}],
    'no-unused-vars': [
      'error',
      {
        ignoreRestSiblings: true,
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
      },
    ],
    'import/default': 'off', // This seems to have false positives when the only default export is a type

    // Nursery
    'no-undef': 'off', // checked by TypeScript anyway
    'no-unnecessary-condition': 'off', // TODO: turn this rule on

    // Perf
    'no-await-in-loop': 'off', // TODO: turn this rule on
    'no-map-spread': 'off', // This seems ok to do

    // Suspicious
    'typescript/no-unnecessary-type-assertion': 'error',
    'typescript/no-extraneous-class': 'error',
    'no-unsafe-type-assertion': 'off', // TODO: turn this rule on
    'no-unsafe-enum-comparison': 'off', // TODO: turn this rule on
    'no-shadow': 'off', // I don't like this rule
    'no-unnecessary-type-parameters': 'off', // TODO: turn this rule on
    'consistent-return': 'error', // TODO: turn this rule on
    'no-array-reverse': 'off', // Needed for perf reasons
    'no-array-sort': 'off', // Needed for perf reasons
    'no-named-as-default': 'off', // TODO?
    'no-named-as-default-member': 'off', // Style choice
    'no-underscore-dangle': 'off', // Style choice
    'no-unsafe-enum-assignment': 'off', // TODO: enable this rule

    // Pedantic
    'typescript/no-unsafe-function-type': 'error',
    'no-new-wrappers': 'error',
    'typescript/no-deprecated': 'error',
    'no-fallthrough': 'error',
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

    // Restriction
    'typescript/no-namespace': 'error',
    'no-param-reassign': 'error',
    'typescript/promise-function-async': [
      'error',
      {
        checkArrowFunctions: false,
      },
    ],
    'no-sequences': 'error',
    'no-bitwise': 'error',
    'no-console': [
      'error',
      {
        allow: ['warn', 'error', 'info', 'debug', 'trace'],
      },
    ],
    'no-empty': 'error',
    'no-var': 'error',

    // Style
    'typescript/array-type': 'error',
    'arrow-body-style': 'off', // TODO
    'capitalized-comments': 'off',
    'catch-error-name': 'off',
    'typescript/consistent-indexed-object-style': 'off', // TODO'
    'typescript/consistent-type-definitions': 'error',
    'typescript/consistent-type-imports': 'off', // TODO?
    'import/consistent-type-specifier-style': 'off',
    curly: 'off',
    'import/newline-after-import': 'error',
    'unicorn/no-await-expression-member': 'off',
    'no-implicit-coercion': 'error',
    'typescript/no-inferrable-types': 'off',
    'no-nested-ternary': 'off',
    'unicorn/no-null': 'off',
    'unicorn/number-literal-case': 'error',
    'typescript/adjacent-overload-signatures': 'error',
    'prefer-arrow-callback': [
      'error',
      {
        allowNamedFunctions: true,
      },
    ],
    'typescript/prefer-for-of': 'error',
    'typescript/unified-signatures': 'error',
    'no-template-curly-in-string': 'error',
    'typescript/consistent-type-assertions': [
      'error',
      {
        assertionStyle: 'as',
        objectLiteralTypeAssertions: 'never',
      },
    ],
    'typescript/dot-notation': 'error',
    'no-duplicate-imports': 'error',
    'prefer-const': 'error',
    'typescript/prefer-readonly': 'error',
    'typescript/prefer-function-type': 'error',
    'one-var': ['error', 'never'],
  },
  overrides: [
    {
      files: ['**/*.test.*'],
      rules: {
        // Perf
        'no-accumulating-spread': 'off',
        'no-await-in-loop': 'off',

        // Suspicious
        'consistent-function-scoping': 'off',
      },
    },
  ],
});
export default config;
