import type { DatabaseConnection } from '../connection';
import { toDatabaseError } from '../errors';

export interface SavedScrambleRecord {
  id: number;
  name: string;
  scramble: string;
  facelets: string;
  createdAt: string;
  updatedAt: string;
}

export type ScrambleRepositoryErrorCode = 'LIBRARY_FULL' | 'NOT_FOUND';

export class ScrambleRepositoryError extends Error {
  readonly code: ScrambleRepositoryErrorCode;

  constructor(code: ScrambleRepositoryErrorCode, message: string) {
    super(message);
    this.name = 'ScrambleRepositoryError';
    this.code = code;
  }
}

interface ScrambleRow {
  id: number;
  name: string;
  scramble: string;
  facelets: string;
  created_at: string;
  updated_at: string;
}

function toRecord(row: ScrambleRow): SavedScrambleRecord {
  return {
    id: row.id,
    name: row.name,
    scramble: row.scramble,
    facelets: row.facelets,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Saved random scrambles. Stores the reproducible scramble notation and the
 * exact 54-character original facelets; cube state is derived with the engine.
 */
export class ScrambleRepository {
  private readonly connection: DatabaseConnection;
  private readonly now: () => string;

  constructor(connection: DatabaseConnection, now: () => string = () => new Date().toISOString()) {
    this.connection = connection;
    this.now = now;
  }

  list(): SavedScrambleRecord[] {
    try {
      const rows = this.connection
        .getHandle()
        .prepare(
          'SELECT id, name, scramble, facelets, created_at, updated_at FROM saved_scrambles ORDER BY updated_at DESC, id DESC',
        )
        .all() as unknown as ScrambleRow[];
      return rows.map(toRecord);
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not list saved scrambles', error);
    }
  }

  get(id: number): SavedScrambleRecord | null {
    try {
      const row = this.connection
        .getHandle()
        .prepare(
          'SELECT id, name, scramble, facelets, created_at, updated_at FROM saved_scrambles WHERE id = ?',
        )
        .get(id) as unknown as ScrambleRow | undefined;
      return row ? toRecord(row) : null;
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not read saved scramble', error);
    }
  }

  count(): number {
    try {
      const row = this.connection
        .getHandle()
        .prepare('SELECT COUNT(*) AS count FROM saved_scrambles')
        .get() as { count: number };
      return row.count;
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not count saved scrambles', error);
    }
  }

  /** Saves a new scramble. Refuses with LIBRARY_FULL when the limit is reached. */
  create(input: {
    name: string;
    scramble: string;
    facelets: string;
    limit: number;
  }): SavedScrambleRecord {
    return this.connection.transaction(() => {
      if (this.count() >= input.limit) {
        throw new ScrambleRepositoryError(
          'LIBRARY_FULL',
          `The saved scramble library is full (${input.limit} of ${input.limit}).`,
        );
      }
      const timestamp = this.now();
      let insertedId: number;
      try {
        const result = this.connection
          .getHandle()
          .prepare(
            'INSERT INTO saved_scrambles (name, scramble, facelets, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
          )
          .run(input.name, input.scramble, input.facelets, timestamp, timestamp);
        insertedId = Number(result.lastInsertRowid);
      } catch (error) {
        throw toDatabaseError('QUERY_FAILED', 'Could not save scramble', error);
      }
      const saved = this.get(insertedId);
      if (!saved) {
        throw new ScrambleRepositoryError('NOT_FOUND', 'The new scramble could not be read back.');
      }
      return saved;
    });
  }

  /** Updates the name and/or configuration of one saved scramble. */
  update(
    id: number,
    changes: { name?: string; scramble?: string; facelets?: string },
  ): SavedScrambleRecord {
    return this.connection.transaction(() => {
      const existing = this.get(id);
      if (!existing) {
        throw new ScrambleRepositoryError('NOT_FOUND', 'The saved scramble was not found.');
      }
      const name = changes.name ?? existing.name;
      const scramble = changes.scramble ?? existing.scramble;
      const facelets = changes.facelets ?? existing.facelets;
      const updatedAt = this.now();
      try {
        this.connection
          .getHandle()
          .prepare(
            'UPDATE saved_scrambles SET name = ?, scramble = ?, facelets = ?, updated_at = ? WHERE id = ?',
          )
          .run(name, scramble, facelets, updatedAt, id);
      } catch (error) {
        throw toDatabaseError('QUERY_FAILED', 'Could not update saved scramble', error);
      }
      const updated = this.get(id);
      if (!updated) {
        throw new ScrambleRepositoryError(
          'NOT_FOUND',
          'The updated scramble could not be read back.',
        );
      }
      return updated;
    });
  }

  remove(id: number): boolean {
    try {
      const result = this.connection
        .getHandle()
        .prepare('DELETE FROM saved_scrambles WHERE id = ?')
        .run(id);
      return Number(result.changes) > 0;
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not delete saved scramble', error);
    }
  }
}
