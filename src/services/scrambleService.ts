import { ScrambleRepository, ScrambleRepositoryError, type DatabaseManager } from '../database';
import {
  applyMoves,
  createSolvedCube,
  parseMoves,
  serializeCube,
  validateFacelets,
} from '../engine';
import { canUseRegisteredFeatures, type AccountAccess } from '../shared/access';
import {
  SCRAMBLE_LIBRARY_LIMIT,
  SCRAMBLE_NAME_MAX_LENGTH,
  normaliseScrambleName,
  type SavedScramble,
  type ScrambleError,
  type ScrambleErrorCode,
  type ScrambleLibrary,
  type ScrambleResult,
} from '../shared/scrambles';

export interface ScrambleServiceOptions {
  /** Saved-scramble capacity. Defaults to SCRAMBLE_LIBRARY_LIMIT (12). */
  limit?: number;
  /** Clock for timestamps; injectable for tests. */
  now?: () => string;
}

function fail<T>(code: ScrambleErrorCode, message: string): ScrambleResult<T> {
  const error: ScrambleError = { code, message };
  return { ok: false, error };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function isScrambleId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/**
 * Saved random scramble application service. Runs in the desktop process behind
 * IPC and follows the saved-design service conventions: registered access is
 * enforced here, names use the shared rules, the library limit is enforced in a
 * transaction, and cube configurations are validated with the Phase 4
 * validation function.
 */
export class ScrambleService {
  private readonly database: DatabaseManager;
  private readonly getAccess: () => AccountAccess;
  private readonly limit: number;
  private readonly now: () => string;

  constructor(
    database: DatabaseManager,
    getAccess: () => AccountAccess,
    options: ScrambleServiceOptions = {},
  ) {
    this.database = database;
    this.getAccess = getAccess;
    this.limit = options.limit ?? SCRAMBLE_LIBRARY_LIMIT;
    this.now = options.now ?? (() => new Date().toISOString());
  }

  listSavedScrambles(): ScrambleResult<ScrambleLibrary> {
    if (!this.allowed()) {
      return this.denied();
    }
    try {
      const scrambles = this.scrambles()
        .list()
        .map((record) => this.toSavedScramble(record));
      return { ok: true, value: { scrambles, limit: this.limit } };
    } catch (error) {
      return this.storageError(error);
    }
  }

  createSavedScramble(input: unknown): ScrambleResult<SavedScramble> {
    if (!this.allowed()) {
      return this.denied();
    }
    const record = asRecord(input);
    if (!record) {
      return fail('INVALID_INPUT', 'Scramble input must include a name, facelets and notation.');
    }
    const nameResult = this.checkName(record.name);
    if (!nameResult.ok) {
      return nameResult;
    }
    const configurationResult = this.checkConfiguration(record.facelets, record.scramble);
    if (!configurationResult.ok) {
      return configurationResult;
    }
    try {
      const saved = this.scrambles().create({
        name: nameResult.value,
        scramble: configurationResult.value.scramble,
        facelets: configurationResult.value.facelets,
        limit: this.limit,
      });
      return { ok: true, value: this.toSavedScramble(saved) };
    } catch (error) {
      return this.storageError(error);
    }
  }

  updateSavedScramble(id: unknown, input: unknown): ScrambleResult<SavedScramble> {
    if (!this.allowed()) {
      return this.denied();
    }
    if (!isScrambleId(id)) {
      return fail('INVALID_INPUT', 'Scramble id must be a positive whole number.');
    }
    const record = asRecord(input);
    if (!record) {
      return fail('INVALID_INPUT', 'Scramble update must be an object.');
    }
    const changes: { name?: string; scramble?: string; facelets?: string } = {};
    if (record.name !== undefined) {
      const nameResult = this.checkName(record.name);
      if (!nameResult.ok) {
        return nameResult;
      }
      changes.name = nameResult.value;
    }
    if (record.facelets !== undefined || record.scramble !== undefined) {
      const configurationResult = this.checkConfiguration(record.facelets, record.scramble);
      if (!configurationResult.ok) {
        return configurationResult;
      }
      changes.scramble = configurationResult.value.scramble;
      changes.facelets = configurationResult.value.facelets;
    }
    if (
      changes.name === undefined &&
      changes.facelets === undefined &&
      changes.scramble === undefined
    ) {
      return fail('INVALID_INPUT', 'Provide a new name or new scramble configuration to update.');
    }
    try {
      const saved = this.scrambles().update(id, changes);
      return { ok: true, value: this.toSavedScramble(saved) };
    } catch (error) {
      return this.storageError(error);
    }
  }

  deleteSavedScramble(id: unknown): ScrambleResult<{ id: number }> {
    if (!this.allowed()) {
      return this.denied();
    }
    if (!isScrambleId(id)) {
      return fail('INVALID_INPUT', 'Scramble id must be a positive whole number.');
    }
    try {
      const removed = this.scrambles().remove(id);
      if (!removed) {
        return fail('NOT_FOUND', 'The saved scramble was not found. It may have been deleted.');
      }
      return { ok: true, value: { id } };
    } catch (error) {
      return this.storageError(error);
    }
  }

  // ---------- Helpers ----------

  private allowed(): boolean {
    return canUseRegisteredFeatures(this.getAccess());
  }

  private denied<T>(): ScrambleResult<T> {
    return fail(
      'ACCESS_DENIED',
      'Saving scrambles needs a registered account. Guests can still generate, solve and reset scrambles.',
    );
  }

  private scrambles(): ScrambleRepository {
    return new ScrambleRepository(this.database.getConnection(), this.now);
  }

  private toSavedScramble(record: {
    id: number;
    name: string;
    scramble: string;
    facelets: string;
    createdAt: string;
    updatedAt: string;
  }): SavedScramble {
    return {
      id: record.id,
      name: record.name,
      scramble: record.scramble,
      facelets: record.facelets,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  private checkName(
    value: unknown,
  ): { ok: true; value: string } | { ok: false; error: ScrambleError } {
    if (typeof value !== 'string') {
      return { ok: false, error: { code: 'INVALID_NAME', message: 'Scramble name is required.' } };
    }
    const name = normaliseScrambleName(value);
    if (name.length === 0) {
      return { ok: false, error: { code: 'INVALID_NAME', message: 'Scramble name is required.' } };
    }
    if (name.length > SCRAMBLE_NAME_MAX_LENGTH) {
      return {
        ok: false,
        error: {
          code: 'INVALID_NAME',
          message: `Scramble name must be ${SCRAMBLE_NAME_MAX_LENGTH} characters or fewer.`,
        },
      };
    }
    return { ok: true, value: name };
  }

  private checkConfiguration(
    faceletsValue: unknown,
    scrambleValue: unknown,
  ):
    | { ok: true; value: { facelets: string; scramble: string } }
    | { ok: false; error: ScrambleError } {
    if (typeof faceletsValue !== 'string' || typeof scrambleValue !== 'string') {
      return {
        ok: false,
        error: {
          code: 'INVALID_INPUT',
          message: 'Saved scrambles need both 54 facelets and scramble notation.',
        },
      };
    }
    const facelets = faceletsValue.trim();
    const scramble = scrambleValue.trim();
    const validation = validateFacelets(facelets);
    if (!validation.valid) {
      return {
        ok: false,
        error: {
          code: 'INVALID_SCRAMBLE',
          message: "The saved scramble is not a physically possible Rubik's Cube configuration.",
        },
      };
    }
    try {
      const moves = parseMoves(scramble);
      const produced = serializeCube(applyMoves(createSolvedCube(), moves));
      if (produced !== facelets) {
        return {
          ok: false,
          error: {
            code: 'INVALID_SCRAMBLE',
            message: 'The scramble notation does not produce the saved cube configuration.',
          },
        };
      }
    } catch {
      return {
        ok: false,
        error: {
          code: 'INVALID_SCRAMBLE',
          message: 'The scramble notation is not valid standard cube notation.',
        },
      };
    }
    return { ok: true, value: { facelets, scramble } };
  }

  private storageError<T>(error: unknown): ScrambleResult<T> {
    if (error instanceof ScrambleRepositoryError) {
      if (error.code === 'LIBRARY_FULL') {
        return fail(
          'LIBRARY_FULL',
          `The saved scramble library is full (${this.limit} of ${this.limit}). Delete a saved scramble before saving a new one.`,
        );
      }
      return fail('NOT_FOUND', 'The saved scramble was not found. It may have been deleted.');
    }
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`[mau-cube] Scramble storage operation failed: ${detail}`);
    return fail(
      'STORAGE_UNAVAILABLE',
      'Local storage is not available. Your scrambles cannot be saved right now.',
    );
  }
}

export { SCRAMBLE_LIBRARY_LIMIT };
