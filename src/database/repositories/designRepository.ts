import type { DesignDraft, DesignEntryMode, DraftSticker } from '../../shared/designs';
import type { DatabaseConnection } from '../connection';
import { toDatabaseError } from '../errors';

export interface SavedDesignRecord {
  id: number;
  name: string;
  facelets: string;
  createdAt: string;
  updatedAt: string;
}

export interface DesignProgressRecord {
  draft: DesignDraft;
  updatedAt: string;
}

export type DesignRepositoryErrorCode = 'LIBRARY_FULL' | 'NOT_FOUND';

export class DesignRepositoryError extends Error {
  readonly code: DesignRepositoryErrorCode;

  constructor(code: DesignRepositoryErrorCode, message: string) {
    super(message);
    this.name = 'DesignRepositoryError';
    this.code = code;
  }
}

interface DesignRow {
  id: number;
  name: string;
  facelets: string;
  created_at: string;
  updated_at: string;
}

interface ProgressRow {
  stickers: string;
  entry_mode: string;
  active_face: string;
  selected_colour: string;
  design_id: number | null;
  name: string;
  updated_at: string;
}

function toRecord(row: DesignRow): SavedDesignRecord {
  return {
    id: row.id,
    name: row.name,
    facelets: row.facelets,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Saved Own Design configurations. Stores facelets only; cube state is derived. */
export class DesignRepository {
  private readonly connection: DatabaseConnection;
  private readonly now: () => string;

  constructor(connection: DatabaseConnection, now: () => string = () => new Date().toISOString()) {
    this.connection = connection;
    this.now = now;
  }

  list(): SavedDesignRecord[] {
    try {
      const rows = this.connection
        .getHandle()
        .prepare(
          'SELECT id, name, facelets, created_at, updated_at FROM designs ORDER BY updated_at DESC, id DESC',
        )
        .all() as unknown as DesignRow[];
      return rows.map(toRecord);
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not list saved designs', error);
    }
  }

  get(id: number): SavedDesignRecord | null {
    try {
      const row = this.connection
        .getHandle()
        .prepare('SELECT id, name, facelets, created_at, updated_at FROM designs WHERE id = ?')
        .get(id) as unknown as DesignRow | undefined;
      return row ? toRecord(row) : null;
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not read saved design', error);
    }
  }

  count(): number {
    try {
      const row = this.connection
        .getHandle()
        .prepare('SELECT COUNT(*) AS count FROM designs')
        .get() as { count: number };
      return row.count;
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not count saved designs', error);
    }
  }

  /** Saves a new design. Refuses with LIBRARY_FULL when the limit is reached. */
  create(name: string, facelets: string, limit: number): SavedDesignRecord {
    return this.connection.transaction(() => {
      if (this.count() >= limit) {
        throw new DesignRepositoryError(
          'LIBRARY_FULL',
          `The saved design library is full (${limit} of ${limit}).`,
        );
      }
      const timestamp = this.now();
      let insertedId: number;
      try {
        const result = this.connection
          .getHandle()
          .prepare(
            'INSERT INTO designs (name, facelets, created_at, updated_at) VALUES (?, ?, ?, ?)',
          )
          .run(name, facelets, timestamp, timestamp);
        insertedId = Number(result.lastInsertRowid);
      } catch (error) {
        throw toDatabaseError('QUERY_FAILED', 'Could not save design', error);
      }
      const saved = this.get(insertedId);
      if (!saved) {
        throw new DesignRepositoryError('NOT_FOUND', 'The new design could not be read back.');
      }
      return saved;
    });
  }

  /** Updates name and/or facelets of one design, keeping its identifier. */
  update(id: number, changes: { name?: string; facelets?: string }): SavedDesignRecord {
    return this.connection.transaction(() => {
      const existing = this.get(id);
      if (!existing) {
        throw new DesignRepositoryError('NOT_FOUND', 'The saved design was not found.');
      }
      const name = changes.name ?? existing.name;
      const facelets = changes.facelets ?? existing.facelets;
      const updatedAt = this.now();
      try {
        this.connection
          .getHandle()
          .prepare('UPDATE designs SET name = ?, facelets = ?, updated_at = ? WHERE id = ?')
          .run(name, facelets, updatedAt, id);
      } catch (error) {
        throw toDatabaseError('QUERY_FAILED', 'Could not update design', error);
      }
      const updated = this.get(id);
      if (!updated) {
        throw new DesignRepositoryError('NOT_FOUND', 'The updated design could not be read back.');
      }
      return updated;
    });
  }

  remove(id: number): boolean {
    try {
      const result = this.connection
        .getHandle()
        .prepare('DELETE FROM designs WHERE id = ?')
        .run(id);
      return Number(result.changes) > 0;
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not delete design', error);
    }
  }
}

/** Unfinished Own Design work. One row only, stored separately from saved designs. */
export class DesignProgressRepository {
  private readonly connection: DatabaseConnection;
  private readonly now: () => string;

  constructor(connection: DatabaseConnection, now: () => string = () => new Date().toISOString()) {
    this.connection = connection;
    this.now = now;
  }

  get(): DesignProgressRecord | null {
    try {
      const row = this.connection
        .getHandle()
        .prepare(
          'SELECT stickers, entry_mode, active_face, selected_colour, design_id, name, updated_at FROM design_progress WHERE id = 1',
        )
        .get() as unknown as ProgressRow | undefined;
      if (!row) {
        return null;
      }
      const stickers = JSON.parse(row.stickers) as DraftSticker[];
      return {
        draft: {
          stickers,
          entryMode: row.entry_mode as DesignEntryMode,
          activeFace: row.active_face as DesignDraft['activeFace'],
          selectedColour: row.selected_colour as DesignDraft['selectedColour'],
          designId: row.design_id,
          name: row.name,
        },
        updatedAt: row.updated_at,
      };
    } catch {
      // Corrupted or unreadable progress must not stop the interface.
      return null;
    }
  }

  /** Replaces the previous progress row and returns its timestamp. */
  save(draft: DesignDraft): string {
    const timestamp = this.now();
    try {
      this.connection
        .getHandle()
        .prepare(
          `INSERT INTO design_progress
            (id, stickers, entry_mode, active_face, selected_colour, design_id, name, updated_at)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             stickers = excluded.stickers,
             entry_mode = excluded.entry_mode,
             active_face = excluded.active_face,
             selected_colour = excluded.selected_colour,
             design_id = excluded.design_id,
             name = excluded.name,
             updated_at = excluded.updated_at`,
        )
        .run(
          JSON.stringify(draft.stickers),
          draft.entryMode,
          draft.activeFace,
          draft.selectedColour,
          draft.designId,
          draft.name,
          timestamp,
        );
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not save design progress', error);
    }
    return timestamp;
  }

  clear(): void {
    try {
      this.connection.getHandle().prepare('DELETE FROM design_progress WHERE id = 1').run();
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not clear design progress', error);
    }
  }
}
