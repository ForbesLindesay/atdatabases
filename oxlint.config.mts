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
    'import/default': 'off', // This seems to have false positives when the only default export is a type
    'no-unused-vars': [
      'error',
      {
        ignoreRestSiblings: true,
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
      },
    ],
    'typescript/restrict-template-expressions': ['error', {allowNever: true}],

    // Nursery
    'no-undef': 'off', // checked by TypeScript anyway
    'no-unnecessary-condition': 'off', // TODO: turn this rule on

    // Perf
    'no-await-in-loop': 'off', // TODO: turn this rule on
    'no-map-spread': 'off', // This seems ok to do

    // Suspicious
    'consistent-return': 'error', // TODO: turn this rule on
    'no-array-reverse': 'off', // Needed for perf reasons
    'no-array-sort': 'off', // Needed for perf reasons
    'typescript/no-extraneous-class': 'error',
    'no-named-as-default': 'off', // TODO?
    'no-named-as-default-member': 'off', // Style choice
    'no-shadow': 'off', // I don't like this rule
    'no-underscore-dangle': 'off', // Style choice
    'typescript/no-unnecessary-type-assertion': 'error',
    'no-unnecessary-type-parameters': 'off', // TODO: turn this rule on
    'no-unsafe-enum-assignment': 'off', // TODO: enable this rule
    'no-unsafe-enum-comparison': 'off', // TODO: turn this rule on
    'no-unsafe-type-assertion': 'off', // TODO: turn this rule on

    // Pedantic
    eqeqeq: [
      'error',
      'always',
      {
        null: 'ignore',
      },
    ],
    'typescript/no-confusing-void-expression': [
      'error',
      {
        ignoreArrowShorthand: true,
      },
    ],
    'typescript/no-deprecated': 'error',
    'no-fallthrough': 'error',
    'no-new-wrappers': 'error',
    'typescript/no-unsafe-function-type': 'error',
    radix: 'error',
    'typescript/restrict-plus-operands': 'error',

    // Restriction
    'no-bitwise': 'error',
    'no-console': [
      'error',
      {
        allow: ['warn', 'error', 'info', 'debug', 'trace'],
      },
    ],
    'no-empty': 'error',
    'typescript/no-namespace': 'error',
    'no-param-reassign': 'error',
    'no-sequences': 'error',
    'no-var': 'error',
    'typescript/promise-function-async': [
      'error',
      {
        checkArrowFunctions: false,
      },
    ],

    // Style
    'typescript/adjacent-overload-signatures': 'error',
    'typescript/array-type': 'error',
    'arrow-body-style': 'off', // TODO
    'capitalized-comments': 'off',
    'catch-error-name': 'off',
    'typescript/consistent-indexed-object-style': 'off', // TODO'
    'typescript/consistent-type-assertions': [
      'error',
      {
        assertionStyle: 'as',
        objectLiteralTypeAssertions: 'never',
      },
    ],
    'typescript/consistent-type-definitions': 'error',
    'typescript/consistent-type-imports': 'off', // TODO?
    'import/consistent-type-specifier-style': 'off',
    curly: 'off',
    'typescript/dot-notation': 'error',
    'import/newline-after-import': 'error',
    'unicorn/no-await-expression-member': 'off',
    'no-duplicate-imports': 'error',
    'no-implicit-coercion': 'error',
    'typescript/no-inferrable-types': 'off',
    'unicorn/no-nested-ternary': 'off',
    'unicorn/no-null': 'off',
    'no-template-curly-in-string': 'error',
    'unicorn/number-literal-case': 'error',
    'unicorn/numeric-separators-style': ['error', {number: {minimumDigits: 4}}],
    'object-shorthand': 'error',
    'operator-assignment': 'error',
    'one-var': ['error', 'never'],
    'prefer-arrow-callback': [
      'error',
      {
        allowNamedFunctions: true,
      },
    ],
    'prefer-const': 'error',
    'prefer-destructuring': 'off',
    'prefer-exponentiation-operator': 'error',
    'unicorn/prefer-export-from': 'off', // TODO?
    'typescript/prefer-for-of': 'error',
    'typescript/prefer-function-type': 'error',
    'unicorn/prefer-includes': 'error',
    'unicorn/prefer-logical-operator-over-ternary': 'error',
    'typescript/prefer-readonly': 'error',
    'unicorn/prefer-spread': 'error',
    'typescript/prefer-string-starts-ends-with': 'error',
    'sort-imports': [
      'error',
      {
        ignoreDeclarationSort: true, // TODO?
        ignoreCase: true,
        allowSeparatedGroups: true,
      },
    ],
    'unicorn/switch-case-braces': 'off',
    'typescript/unified-signatures': 'error',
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
