import type { DatabaseSync } from 'node:sqlite';

import { DatabaseError, toDatabaseError } from './errors';
import type { DatabaseConnection } from './connection';

export interface Migration {
  /** Positive integer, strictly increasing. Recorded in schema_migrations. */
  version: number;
  /** Short human-readable name. */
  name: string;
  /** Apply the schema change. Runs inside a transaction. */
  up: (db: DatabaseSync) => void;
}

/**
 * Ordered list of schema migrations.
 *
 * Phase 1 only establishes the migration mechanism. Domain tables (accounts,
 * designs, puzzles, progress, preferences) are added here in later phases when
 * their requirements are finalised. Do not invent schemas ahead of time.
 */
export const MIGRATIONS: readonly Migration[] = [];

const MIGRATIONS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )
`;

/**
 * Apply all pending migrations in version order. Each migration runs in its own
 * transaction, so a failure leaves the database at the previous version.
 */
export function runMigrations(
  connection: DatabaseConnection,
  migrations: readonly Migration[] = MIGRATIONS,
): number {
  validateMigrationList(migrations);

  const db = connection.getHandle();
  try {
    db.exec(MIGRATIONS_TABLE_SQL);
  } catch (error) {
    throw toDatabaseError('MIGRATION_FAILED', 'Could not prepare the migrations table', error);
  }

  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all() as Array<{
    version: number;
  }>;
  const applied = new Set(appliedRows.map((row) => row.version));

  for (const migration of migrations) {
    if (applied.has(migration.version)) {
      continue;
    }
    try {
      connection.transaction(() => {
        migration.up(db);
        db.prepare(
          'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        ).run(migration.version, migration.name, new Date().toISOString());
      });
    } catch (error) {
      throw toDatabaseError(
        'MIGRATION_FAILED',
        `Migration ${migration.version} (${migration.name}) failed`,
        error,
      );
    }
  }

  return getSchemaVersion(connection);
}

export function getSchemaVersion(connection: DatabaseConnection): number {
  const db = connection.getHandle();
  try {
    const row = db
      .prepare('SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations')
      .get() as { version: number };
    return row.version;
  } catch (error) {
    throw toDatabaseError('QUERY_FAILED', 'Could not read the schema version', error);
  }
}

function validateMigrationList(migrations: readonly Migration[]): void {
  let previous = 0;
  for (const migration of migrations) {
    if (!Number.isInteger(migration.version) || migration.version <= 0) {
      throw new DatabaseError(
        'MIGRATION_FAILED',
        `Migration version must be a positive integer, got ${String(migration.version)}`,
      );
    }
    if (migration.version <= previous) {
      throw new DatabaseError(
        'MIGRATION_FAILED',
        `Migrations must be in strictly increasing version order (${migration.version} after ${previous})`,
      );
    }
    previous = migration.version;
  }
}
