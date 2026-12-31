import { DatabaseConnection } from './connection';
import { DatabaseError, toDatabaseError } from './errors';
import { getSchemaVersion, MIGRATIONS, runMigrations, type Migration } from './migrations';

/**
 * Application-wide database lifecycle: open, migrate, report status, close.
 * A single instance lives in the desktop process.
 */
export class DatabaseManager {
  private connection: DatabaseConnection | null = null;
  private schemaVersion = 0;

  get isOpen(): boolean {
    return this.connection?.isOpen ?? false;
  }

  getSchemaVersion(): number {
    return this.schemaVersion;
  }

  /** Open the database and apply pending migrations. Safe to call once. */
  initialize(location: string, migrations: readonly Migration[] = MIGRATIONS): void {
    if (this.connection?.isOpen) {
      throw new DatabaseError('ALREADY_OPEN', 'Database is already initialised.');
    }
    const connection = new DatabaseConnection(location);
    connection.open();
    try {
      this.schemaVersion = runMigrations(connection, migrations);
      this.connection = connection;
    } catch (error) {
      try {
        connection.close();
      } catch {
        // Keep the original migration error.
      }
      throw error;
    }
  }

  close(): void {
    if (!this.connection) {
      return;
    }
    this.connection.close();
    this.connection = null;
  }

  /** Connection for repositories. Throws when the database is not ready. */
  getConnection(): DatabaseConnection {
    if (!this.connection?.isOpen) {
      throw new DatabaseError('NOT_OPEN', 'Database is not initialised.');
    }
    return this.connection;
  }
}

export { getSchemaVersion, toDatabaseError };
