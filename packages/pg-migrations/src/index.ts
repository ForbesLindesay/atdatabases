import {getPublicApi, PublicAPI} from '@databases/migrations-base';
import connect, {
  ConnectionPool,
  Connection,
  Transaction,
  Queryable,
  sql,
} from '@databases/pg';
import PostgresDatabaseEngine, {
  Migration,
  MigrationsConfig,
} from './PostgresDatabaseEngine';
import assertIsDirectory from './assertIsDirectory';

export type {Migration};
export type {ConnectionPool, Connection, Transaction, Queryable};
export {connect, sql};

export interface Parameters extends Partial<MigrationsConfig> {
  connection: ConnectionPool;
  migrationsDirectory: string;
}
const publicApi: PublicAPI<Parameters> = getPublicApi<Migration, Parameters>(
  ({
    connection,
    migrationsDirectory,
    versionTableName = 'atdatabases_migrations_version',
    appliedMigrationsTableName = 'atdatabases_migrations_applied',
  }) =>
    new PostgresDatabaseEngine(connection, {
      versionTableName,
      appliedMigrationsTableName,
      migrationsDirectory: assertIsDirectory(migrationsDirectory, 'throw'),
    }),
);

export const applyMigrations: PublicAPI<Parameters>['applyMigrations'] =
  publicApi.applyMigrations;
export const ignoreError: PublicAPI<Parameters>['ignoreError'] =
  publicApi.ignoreError;
export const markMigrationAsApplied: PublicAPI<Parameters>['markMigrationAsApplied'] =
  publicApi.markMigrationAsApplied;
export const markMigrationAsUnapplied: PublicAPI<Parameters>['markMigrationAsUnapplied'] =
  publicApi.markMigrationAsUnapplied;
export const restoreMigrationFromDatabase: PublicAPI<Parameters>['restoreMigrationFromDatabase'] =
  publicApi.restoreMigrationFromDatabase;
