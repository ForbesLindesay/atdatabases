import {defineConfig} from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    setupFiles: ['./vitest/setupStackTraceLimit.ts'],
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
          globalSetup: ['./packages/pg-test/dist/vitest.mjs'],
        },
      },
      {
        test: {
          name: 'mysql',
          include: ['packages/*/src/__tests__/**/*.test.mysql.{ts,tsx}'],
          globalSetup: ['./packages/mysql-test/dist/vitest.mjs'],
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
