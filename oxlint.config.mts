import {defineConfig, type OxlintConfig} from 'oxlint';

const config: OxlintConfig = defineConfig({
  plugins: [
    'eslint',
    'import',
    'node',
    'oxc',
    'promise',
    'typescript',
    'unicorn',
  ],
  categories: {
    correctness: 'error',
    nursery: 'error',
    perf: 'error',
    style: 'error',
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
    'promise/always-return': 'off',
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
    'promise/catch-or-return': 'off', // TODO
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
    'promise/avoid-new': 'off',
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
    'import/exports-last': 'off',
    'unicorn/filename-case': 'off',
    'func-style': ['error', 'declaration', {allowArrowFunctions: true}],
    'import/group-exports': 'off',
    'id-length': 'off',
    'init-declarations': 'off',
    'unicorn/max-nested-calls': 'off',
    'max-params': ['error', 6], // TODO: consider a lower number of max params?
    'max-statements': 'off',
    'typescript/method-signature-style': 'off', // TODO: consider this?
    'new-cap': 'off',
    'import/newline-after-import': 'error',
    'unicorn/no-await-expression-member': 'off',
    'no-continue': 'off',
    'no-duplicate-imports': 'error',
    'typescript/no-empty-interface': 'off',
    'no-implicit-coercion': 'error',
    'typescript/no-inferrable-types': 'off',
    'no-magic-numbers': 'off',
    'import/no-named-export': 'off',
    'import/no-namespace': 'off', // Maybe consider this rule?
    'no-nested-ternary': 'off',
    'unicorn/no-nested-ternary': 'off',
    'import/no-nodejs-modules': 'off',
    'unicorn/no-null': 'off',
    'node/no-sync': 'off', // Maybe consider this rule?
    'no-template-curly-in-string': 'error',
    'no-ternary': 'off',
    'unicorn/no-unreadable-array-destructuring': 'off',
    'unicorn/number-literal-case': 'error',
    'unicorn/numeric-separators-style': ['error', {number: {minimumDigits: 4}}],
    'object-shorthand': 'error',
    'one-var': ['error', 'never'],
    'operator-assignment': 'error',
    'promise/param-names': 'off',
    'typescript/parameter-properties': 'off', // TODO: consider this one
    'prefer-arrow-callback': [
      'error',
      {
        allowNamedFunctions: true,
      },
    ],
    'promise/prefer-await-to-callbacks': 'off', // TODO
    'promise/prefer-await-to-then': 'off', // TODO
    'promise/prefer-catch': 'off', // TODO
    'prefer-const': 'error',
    'prefer-destructuring': 'off',
    'prefer-exponentiation-operator': 'error',
    'unicorn/prefer-export-from': 'off', // TODO?
    'typescript/prefer-for-of': 'error',
    'typescript/prefer-function-type': 'error',
    'unicorn/prefer-includes': 'error',
    'unicorn/prefer-logical-operator-over-ternary': 'error',
    'prefer-named-capture-group': 'off',
    'typescript/prefer-readonly': 'error',
    'unicorn/prefer-spread': 'error',
    'unicorn/prefer-string-raw': 'off',
    'typescript/prefer-string-starts-ends-with': 'error',
    'prefer-template': 'off',
    'unicorn/prefer-ternary': 'off',
    'sort-imports': [
      'error',
      {
        ignoreDeclarationSort: true, // TODO?
        ignoreCase: true,
        allowSeparatedGroups: true,
      },
    ],
    'sort-keys': 'off', // TODO: turn on for large objects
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

        // Style
        'node/global-require': 'off',
        'unicorn/prefer-bigint-literals': 'off',
        'prefer-object-has-own': 'off',

        // Suspicious
        'consistent-function-scoping': 'off',
      },
    },
  ],
});
export default config;
