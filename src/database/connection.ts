import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { DatabaseError, toDatabaseError } from './errors';

/**
 * Owns one SQLite connection. Only the desktop (main) process uses this class;
 * the frontend never receives the connection object.
 */
export class DatabaseConnection {
  private readonly location: string;
  private db: DatabaseSync | null = null;

  constructor(location: string) {
    this.location = location;
  }

  get isOpen(): boolean {
    return this.db !== null;
  }

  open(): void {
    if (this.db !== null) {
      throw new DatabaseError('ALREADY_OPEN', 'Database connection is already open.');
    }

    try {
      if (this.location !== ':memory:') {
        mkdirSync(path.dirname(this.location), { recursive: true });
      }
      const db = new DatabaseSync(this.location);
      // WAL keeps reads and writes from blocking the interface. Foreign keys
      // protect data integrity once domain tables exist.
      db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
      this.db = db;
    } catch (error) {
      throw toDatabaseError('OPEN_FAILED', `Could not open database at ${this.location}`, error);
    }
  }

  close(): void {
    if (this.db === null) {
      return;
    }
    try {
      this.db.close();
      this.db = null;
    } catch (error) {
      throw toDatabaseError('CLOSE_FAILED', 'Could not close the database', error);
    }
  }

  /** Raw handle for migrations and repositories. Throws when the database is closed. */
  getHandle(): DatabaseSync {
    if (this.db === null) {
      throw new DatabaseError('NOT_OPEN', 'Database connection is not open.');
    }
    return this.db;
  }

  exec(sql: string): void {
    try {
      this.getHandle().exec(sql);
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Database statement failed', error);
    }
  }

  /** Run `work` inside a transaction. Rolls back when `work` throws. */
  transaction<T>(work: () => T): T {
    const db = this.getHandle();
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Keep the original error; rollback failure is secondary.
      }
      throw error;
    }
  }
}
