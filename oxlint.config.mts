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
    pedantic: 'error',
    perf: 'error',
    restriction: 'error',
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
    'no-unnecessary-condition': [
      'error',
      {allowConstantLoopConditions: 'only-allowed-literals'},
    ],

    // Perf
    'no-await-in-loop': 'off', // TODO: turn this rule on
    'no-map-spread': 'off', // This seems ok to do

    // Suspicious
    'promise/always-return': 'off',
    'no-array-reverse': 'off', // Needed for perf reasons
    'no-array-sort': 'off', // Needed for perf reasons
    'no-named-as-default': 'off', // TODO?
    'no-named-as-default-member': 'off', // Style choice
    'no-shadow': 'off', // I don't like this rule
    'no-underscore-dangle': 'off', // Style choice
    'no-unnecessary-type-parameters': 'off', // TODO: turn this rule on
    'no-unsafe-enum-assignment': 'off', // TODO: enable this rule
    'no-unsafe-enum-comparison': 'off', // TODO: turn this rule on
    'no-unsafe-type-assertion': 'off', // TODO: turn this rule on

    // Pedantic
    'typescript/ban-ts-comment': 'off', // TODO
    'typescript/ban-types': 'off',
    eqeqeq: [
      'error',
      'always',
      {
        null: 'ignore',
      },
    ],
    'unicorn/explicit-length-check': 'off',
    'max-classes-per-file': 'off',
    'import/max-dependencies': 'off',
    'max-depth': 'off',
    'max-lines': 'off',
    'max-lines-per-function': 'off',
    'unicorn/no-array-callback-reference': 'off',
    'typescript/no-confusing-void-expression': [
      'error',
      {
        ignoreArrowShorthand: true,
      },
    ],
    'no-else-return': 'off',
    'no-inline-comments': 'off',
    'no-negated-condition': 'off',
    'unicorn/no-negated-condition': 'off',
    'no-promise-executor-return': 'off',
    'typescript/no-unsafe-argument': 'off',
    'typescript/no-unsafe-assignment': 'off',
    'typescript/no-unsafe-call': 'off',
    'typescript/no-unsafe-member-access': 'off',
    'typescript/no-unsafe-return': 'off',
    'unicorn/no-useless-undefined': 'off', // TODO
    'no-warning-comments': 'off',
    'unicorn/prefer-at': 'off',
    'typescript/prefer-enum-initializers': 'off', // TODO
    'typescript/prefer-nullish-coalescing': ['error', {ignorePrimitives: true}],
    'unicorn/prefer-number-coercion': 'off',
    'typescript/prefer-promise-reject-errors': [
      'error',
      {allowThrowingAny: true, allowThrowingUnknown: true},
    ],
    'typescript/prefer-readonly-parameter-types': 'off',
    'unicorn/prefer-single-call': 'off',
    'require-await': 'off',
    'typescript/require-await': 'off',
    'require-unicode-regexp': 'off',
    'typescript/return-await': 'off',
    'typescript/strict-boolean-expressions': 'off',
    'typescript/strict-void-return': 'off',
    'typescript/switch-exhaustiveness-check': 'off',

    // Restriction
    'promise/catch-or-return': 'off', // TODO
    'class-methods-use-this': 'off', // TODO
    complexity: 'off',
    'typescript/explicit-function-return-type': 'off',
    'typescript/explicit-member-accessibility': 'off', // TODO
    'typescript/explicit-module-boundary-types': 'off',
    'unicorn/import-style': 'off',
    'unicorn/no-array-for-each': 'off',
    'unicorn/no-array-reduce': 'off',
    'oxc/no-async-await': 'off',
    'no-console': [
      'error',
      {
        allow: ['warn', 'error', 'info', 'debug', 'trace'],
      },
    ],
    'import/no-cycle': 'off', // TODO
    'import/no-default-export': 'off',
    'typescript/no-empty-object-type': 'off',
    'no-eq-null': 'off',
    'typescript/no-explicit-any': 'off',
    'typescript/no-invalid-void-type': 'off',
    'typescript/no-non-null-assertion': 'off',
    'oxc/no-optional-chaining': 'off',
    'node/no-path-concat': 'off',
    'no-plusplus': 'off',
    'node/no-process-env': 'off',
    'unicorn/no-process-exit': 'off',
    'import/no-relative-parent-imports': 'off',
    'oxc/no-rest-spread-properties': 'off',
    'node/no-top-level-await': 'off', // Conflicts with unicorn/prefer-top-level-await
    'no-undefined': 'off',
    'no-use-before-define': 'off',
    'no-void': ['error', {allowAsStatement: true}],
    'typescript/prefer-literal-enum-member': 'off', // TODO
    'unicorn/prefer-node-protocol': 'off', // TODO
    'unicorn/prefer-number-properties': 'off',
    'typescript/promise-function-async': [
      'error',
      {
        checkArrowFunctions: false,
      },
    ],
    'typescript/use-unknown-in-catch-callback-variable': 'off', // TODO

    // Style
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
    'typescript/consistent-type-imports': 'off', // TODO?
    'import/consistent-type-specifier-style': 'off',
    curly: 'off',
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
    'unicorn/no-await-expression-member': 'off',
    'no-continue': 'off',
    'typescript/no-empty-interface': 'off',
    'typescript/no-inferrable-types': 'off',
    'no-magic-numbers': 'off',
    'import/no-named-export': 'off',
    'import/no-namespace': 'off', // Maybe consider this rule?
    'no-nested-ternary': 'off',
    'unicorn/no-nested-ternary': 'off',
    'import/no-nodejs-modules': 'off',
    'unicorn/no-null': 'off',
    'node/no-sync': 'off', // Maybe consider this rule?
    'no-ternary': 'off',
    'unicorn/no-unreadable-array-destructuring': 'off',
    'unicorn/number-literal-case': 'off', // Conflicts with oxfmt, which lowercases hex digits
    'unicorn/numeric-separators-style': ['error', {number: {minimumDigits: 4}}],
    'one-var': ['error', 'never'],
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
    'prefer-destructuring': 'off',
    'unicorn/prefer-export-from': 'off', // TODO?
    'prefer-named-capture-group': 'off',
    'unicorn/prefer-string-raw': 'off',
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
  },
  overrides: [
    {
      files: ['**/*.test.*'],
      rules: {
        // Perf
        'no-accumulating-spread': 'off',
        'no-await-in-loop': 'off',

        // Pedantic
        'no-loop-func': 'off',

        // Restriction
        'import/no-commonjs': 'off',
        'no-proto': 'off',
        'typescript/no-require-imports': 'off',
        'typescript/no-var-requires': 'off',
        'unicorn/prefer-module': 'off',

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
