import type { Move } from '../../engine';
import { isMoveToken } from '../../shared/puzzles';
import type { DatabaseConnection } from '../connection';
import { toDatabaseError } from '../errors';

export interface PuzzleProgressRecord {
  puzzleId: string;
  currentFacelets: string;
  moves: Move[];
  completed: boolean;
  updatedAt: string;
}

export interface PuzzleProgressSave {
  puzzleId: string;
  currentFacelets: string;
  moves: readonly Move[];
  completed: boolean;
}

interface PuzzleProgressRow {
  puzzle_id: string;
  current_facelets: string;
  moves: string;
  completed: number;
  updated_at: string;
}

function parseMoves(raw: string): Move[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(isMoveToken)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function toRecord(row: PuzzleProgressRow): PuzzleProgressRecord | null {
  const moves = parseMoves(row.moves);
  if (!moves) {
    return null;
  }
  return {
    puzzleId: row.puzzle_id,
    currentFacelets: row.current_facelets,
    moves,
    completed: row.completed === 1,
    updatedAt: row.updated_at,
  };
}

/**
 * User progress for predefined puzzles. One row per puzzle, keyed by the stable
 * puzzle id. The original puzzle definition lives in the static catalogue and
 * is never stored or changed here.
 */
export class PuzzleProgressRepository {
  private readonly connection: DatabaseConnection;
  private readonly now: () => string;

  constructor(connection: DatabaseConnection, now: () => string = () => new Date().toISOString()) {
    this.connection = connection;
    this.now = now;
  }

  list(): PuzzleProgressRecord[] {
    try {
      const rows = this.connection
        .getHandle()
        .prepare(
          'SELECT puzzle_id, current_facelets, moves, completed, updated_at FROM puzzle_progress ORDER BY updated_at DESC, puzzle_id ASC',
        )
        .all() as unknown as PuzzleProgressRow[];
      return rows.map(toRecord).filter((record): record is PuzzleProgressRecord => record !== null);
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not list puzzle progress', error);
    }
  }

  get(puzzleId: string): PuzzleProgressRecord | null {
    try {
      const row = this.connection
        .getHandle()
        .prepare(
          'SELECT puzzle_id, current_facelets, moves, completed, updated_at FROM puzzle_progress WHERE puzzle_id = ?',
        )
        .get(puzzleId) as unknown as PuzzleProgressRow | undefined;
      return row ? toRecord(row) : null;
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not read puzzle progress', error);
    }
  }

  /** Replaces the saved progress for one puzzle and returns the stored row. */
  save(progress: PuzzleProgressSave): PuzzleProgressRecord {
    const timestamp = this.now();
    try {
      this.connection
        .getHandle()
        .prepare(
          `INSERT INTO puzzle_progress
            (puzzle_id, current_facelets, moves, completed, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(puzzle_id) DO UPDATE SET
             current_facelets = excluded.current_facelets,
             moves = excluded.moves,
             completed = excluded.completed,
             updated_at = excluded.updated_at`,
        )
        .run(
          progress.puzzleId,
          progress.currentFacelets,
          JSON.stringify(progress.moves),
          progress.completed ? 1 : 0,
          timestamp,
        );
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not save puzzle progress', error);
    }
    const saved = this.get(progress.puzzleId);
    if (!saved) {
      throw toDatabaseError('QUERY_FAILED', 'Could not read back saved puzzle progress', null);
    }
    return saved;
  }

  clear(puzzleId: string): boolean {
    try {
      const result = this.connection
        .getHandle()
        .prepare('DELETE FROM puzzle_progress WHERE puzzle_id = ?')
        .run(puzzleId);
      return Number(result.changes) > 0;
    } catch (error) {
      throw toDatabaseError('QUERY_FAILED', 'Could not clear puzzle progress', error);
    }
  }
}
