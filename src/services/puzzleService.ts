import { PuzzleProgressRepository, type DatabaseManager } from '../database';
import { applyMoves, deserializeCube, isSolved, serializeCube, validateFacelets } from '../engine';
import { canUseRegisteredFeatures, type AccountAccess } from '../shared/access';
import {
  getPuzzle,
  isPuzzleProgressDraftShape,
  type PuzzleError,
  type PuzzleErrorCode,
  type PuzzleProgress,
  type PuzzleResult,
} from '../shared/puzzles';

export interface PuzzleServiceOptions {
  /** Clock for timestamps; injectable for tests. */
  now?: () => string;
}

function fail<T>(code: PuzzleErrorCode, message: string): PuzzleResult<T> {
  const error: PuzzleError = { code, message };
  return { ok: false, error };
}

/**
 * Puzzles application service. Runs in the desktop process behind IPC.
 *
 * The puzzle catalogue itself is static shared data, so browsing, playing and
 * solving need no service call. Saving, restoring and clearing progress are
 * registered-user operations and are checked here, not only in the interface.
 */
export class PuzzleService {
  private readonly database: DatabaseManager;
  private readonly getAccess: () => AccountAccess;
  private readonly now: () => string;

  constructor(
    database: DatabaseManager,
    getAccess: () => AccountAccess,
    options: PuzzleServiceOptions = {},
  ) {
    this.database = database;
    this.getAccess = getAccess;
    this.now = options.now ?? (() => new Date().toISOString());
  }

  listPuzzleProgress(): PuzzleResult<PuzzleProgress[]> {
    if (!this.allowed()) {
      return this.denied();
    }
    try {
      return {
        ok: true,
        value: this.progress()
          .list()
          .map((record) => this.toProgress(record)),
      };
    } catch (error) {
      return this.storageError(error);
    }
  }

  getPuzzleProgress(puzzleId: unknown): PuzzleResult<PuzzleProgress | null> {
    if (!this.allowed()) {
      return this.denied();
    }
    if (typeof puzzleId !== 'string' || !getPuzzle(puzzleId)) {
      return fail('NOT_FOUND', 'That puzzle is not in the catalogue.');
    }
    try {
      const record = this.progress().get(puzzleId);
      return { ok: true, value: record ? this.toProgress(record) : null };
    } catch (error) {
      return this.storageError(error);
    }
  }

  savePuzzleProgress(draft: unknown): PuzzleResult<PuzzleProgress> {
    if (!this.allowed()) {
      return this.denied();
    }
    if (!isPuzzleProgressDraftShape(draft)) {
      return fail(
        'INVALID_INPUT',
        'Puzzle progress needs a puzzle id, 54 facelets and a valid move list.',
      );
    }
    const puzzle = getPuzzle(draft.puzzleId);
    if (!puzzle) {
      return fail('NOT_FOUND', 'That puzzle is not in the catalogue.');
    }
    const validation = validateFacelets(draft.currentFacelets);
    if (!validation.valid || !validation.cube) {
      return fail('INVALID_STATE', 'Puzzle progress must hold a physically possible cube.');
    }

    // Progress stores facelets and moves only. Rebuild the state from the
    // fixed original puzzle and the move history, so no conflicting state can
    // be stored and the original definition is never changed.
    let currentCube;
    try {
      const original = deserializeCube(puzzle.facelets);
      currentCube = applyMoves(original, draft.moves);
    } catch {
      return fail('INVALID_STATE', 'Puzzle progress does not match its move history.');
    }
    if (serializeCube(currentCube) !== draft.currentFacelets) {
      return fail('INVALID_STATE', 'Puzzle progress does not match its move history.');
    }

    try {
      const saved = this.progress().save({
        puzzleId: puzzle.id,
        currentFacelets: draft.currentFacelets,
        moves: draft.moves,
        completed: isSolved(currentCube),
      });
      return { ok: true, value: this.toProgress(saved) };
    } catch (error) {
      return this.storageError(error);
    }
  }

  clearPuzzleProgress(puzzleId: unknown): PuzzleResult<{ cleared: boolean }> {
    if (!this.allowed()) {
      return this.denied();
    }
    if (typeof puzzleId !== 'string' || !getPuzzle(puzzleId)) {
      return fail('NOT_FOUND', 'That puzzle is not in the catalogue.');
    }
    try {
      return { ok: true, value: { cleared: this.progress().clear(puzzleId) } };
    } catch (error) {
      return this.storageError(error);
    }
  }

  // ---------- Helpers ----------

  private allowed(): boolean {
    return canUseRegisteredFeatures(this.getAccess());
  }

  private denied<T>(): PuzzleResult<T> {
    return fail(
      'ACCESS_DENIED',
      'Saving puzzle progress needs a registered account. Guests can still play puzzles, but their unfinished sessions end when they leave.',
    );
  }

  private progress(): PuzzleProgressRepository {
    return new PuzzleProgressRepository(this.database.getConnection(), this.now);
  }

  private toProgress(record: {
    puzzleId: string;
    currentFacelets: string;
    moves: PuzzleProgress['moves'];
    completed: boolean;
    updatedAt: string;
  }): PuzzleProgress {
    return {
      puzzleId: record.puzzleId,
      currentFacelets: record.currentFacelets,
      moves: [...record.moves],
      completed: record.completed,
      updatedAt: record.updatedAt,
    };
  }

  private storageError<T>(error: unknown): PuzzleResult<T> {
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`[mau-cube] Puzzle storage operation failed: ${detail}`);
    return fail(
      'STORAGE_UNAVAILABLE',
      'Local storage is not available. Your puzzle progress cannot be saved right now.',
    );
  }
}
