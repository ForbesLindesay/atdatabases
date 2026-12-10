import {defineConfig, type ViteUserConfig} from 'vitest/config';

const config: ViteUserConfig = defineConfig({
  test: {
    globals: true,
    setupFiles: ['./vitest/setupStackTraceLimit.ts'],
    deps: {interopDefault: false},
    projects: [
      {
        test: {
          name: 'node',
          include: ['packages/*/src/__tests__/**/*.test.{ts,tsx}'],
        },
      },
      {
        test: {
          name: 'pg',
          include: ['packages/*/src/__tests__/**/*.test.pg.{ts,tsx}'],
          globalSetup: ['./packages/pg-test/lib/vitest.js'],
        },
      },
      {
        test: {
          name: 'mysql',
          include: ['packages/*/src/__tests__/**/*.test.mysql.{ts,tsx}'],
          globalSetup: ['./packages/mysql-test/lib/vitest.js'],
        },
      },
      {
        test: {
          name: 'bigquery',
          include: ['packages/*/src/__tests__/**/*.test.bigquery.{ts,tsx}'],
        },
      },
    ],
  },
});

export default config;
