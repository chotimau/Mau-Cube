import {
  DesignProgressRepository,
  DesignRepository,
  DesignRepositoryError,
  type DatabaseManager,
} from '../database';
import { validateFacelets, type CubeValidationResult } from '../engine';
import { canUseRegisteredFeatures, type AccountAccess } from '../shared/access';
import type { DesignLibrary } from '../shared/designs';
import {
  DESIGN_LIBRARY_LIMIT,
  DESIGN_NAME_MAX_LENGTH,
  isDesignDraftShape,
  normaliseDesignName,
  type DesignDraft,
  type DesignError,
  type DesignErrorCode,
  type DesignResult,
  type SavedDesign,
} from '../shared/designs';

export interface DesignServiceOptions {
  /** Saved-design capacity. Defaults to DESIGN_LIBRARY_LIMIT (12). */
  limit?: number;
  /** Clock for timestamps; injectable for tests. */
  now?: () => string;
}

function fail<T>(code: DesignErrorCode, message: string, issues?: string[]): DesignResult<T> {
  const error: DesignError = issues ? { code, message, issues } : { code, message };
  return { ok: false, error };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function isDesignId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/**
 * Own Design application service. Runs in the desktop process behind IPC.
 * Checks the session access level, validates designs with the Phase 4
 * validation function and applies the library capacity rule.
 */
export class DesignService {
  private readonly database: DatabaseManager;
  private readonly getAccess: () => AccountAccess;
  private readonly limit: number;
  private readonly now: () => string;

  constructor(
    database: DatabaseManager,
    getAccess: () => AccountAccess,
    options: DesignServiceOptions = {},
  ) {
    this.database = database;
    this.getAccess = getAccess;
    this.limit = options.limit ?? DESIGN_LIBRARY_LIMIT;
    this.now = options.now ?? (() => new Date().toISOString());
  }

  getLibraryLimit(): number {
    return this.limit;
  }

  listDesigns(): DesignResult<DesignLibrary> {
    if (!this.allowed()) {
      return this.denied();
    }
    try {
      const designs = this.designs()
        .list()
        .map((record) => this.toSavedDesign(record));
      return { ok: true, value: { designs, limit: this.limit } };
    } catch (error) {
      return this.storageError(error);
    }
  }

  createDesign(input: unknown): DesignResult<SavedDesign> {
    if (!this.allowed()) {
      return this.denied();
    }
    const record = asRecord(input);
    if (!record) {
      return fail('INVALID_INPUT', 'Design input must include a name and facelets.');
    }
    const nameResult = this.checkName(record.name);
    if (!nameResult.ok) {
      return nameResult;
    }
    const faceletsResult = this.checkFacelets(record.facelets);
    if (!faceletsResult.ok) {
      return faceletsResult;
    }
    try {
      const saved = this.designs().create(nameResult.value, faceletsResult.value, this.limit);
      return { ok: true, value: this.toSavedDesign(saved) };
    } catch (error) {
      return this.storageError(error);
    }
  }

  updateDesign(id: unknown, input: unknown): DesignResult<SavedDesign> {
    if (!this.allowed()) {
      return this.denied();
    }
    if (!isDesignId(id)) {
      return fail('INVALID_INPUT', 'Design id must be a positive whole number.');
    }
    const record = asRecord(input);
    if (!record) {
      return fail('INVALID_INPUT', 'Design update must be an object.');
    }
    const changes: { name?: string; facelets?: string } = {};
    if (record.name !== undefined) {
      const nameResult = this.checkName(record.name);
      if (!nameResult.ok) {
        return nameResult;
      }
      changes.name = nameResult.value;
    }
    if (record.facelets !== undefined) {
      const faceletsResult = this.checkFacelets(record.facelets);
      if (!faceletsResult.ok) {
        return faceletsResult;
      }
      changes.facelets = faceletsResult.value;
    }
    if (changes.name === undefined && changes.facelets === undefined) {
      return fail('INVALID_INPUT', 'Provide a new name or new facelets to update a design.');
    }
    try {
      const saved = this.designs().update(id, changes);
      return { ok: true, value: this.toSavedDesign(saved) };
    } catch (error) {
      return this.storageError(error);
    }
  }

  deleteDesign(id: unknown): DesignResult<{ id: number }> {
    if (!this.allowed()) {
      return this.denied();
    }
    if (!isDesignId(id)) {
      return fail('INVALID_INPUT', 'Design id must be a positive whole number.');
    }
    try {
      const removed = this.designs().remove(id);
      if (!removed) {
        return fail('NOT_FOUND', 'The saved design was not found. It may have been deleted.');
      }
      return { ok: true, value: { id } };
    } catch (error) {
      return this.storageError(error);
    }
  }

  getDesignProgress(): DesignResult<DesignDraft | null> {
    if (!this.allowed()) {
      return this.denied();
    }
    try {
      const record = this.progress().get();
      if (!record) {
        return { ok: true, value: null };
      }
      const draft = record.draft;
      if (!isDesignDraftShape(draft)) {
        return { ok: true, value: null };
      }
      let designId = draft.designId;
      if (designId !== null && !this.designs().get(designId)) {
        designId = null;
      }
      return { ok: true, value: designId === draft.designId ? draft : { ...draft, designId } };
    } catch (error) {
      return this.storageError(error);
    }
  }

  saveDesignProgress(draft: unknown): DesignResult<{ updatedAt: string }> {
    if (!this.allowed()) {
      return this.denied();
    }
    if (!isDesignDraftShape(draft)) {
      return fail(
        'INVALID_INPUT',
        'Design progress must contain 54 stickers, fixed centres and valid editor settings.',
      );
    }
    try {
      const updatedAt = this.progress().save(draft);
      return { ok: true, value: { updatedAt } };
    } catch (error) {
      return this.storageError(error);
    }
  }

  clearDesignProgress(): DesignResult<{ cleared: true }> {
    if (!this.allowed()) {
      return this.denied();
    }
    try {
      this.progress().clear();
      return { ok: true, value: { cleared: true } };
    } catch (error) {
      return this.storageError(error);
    }
  }

  // ---------- Helpers ----------

  private allowed(): boolean {
    return canUseRegisteredFeatures(this.getAccess());
  }

  private denied<T>(): DesignResult<T> {
    return fail(
      'ACCESS_DENIED',
      'Own Design creation, saving and progress need a registered account.',
    );
  }

  private designs(): DesignRepository {
    return new DesignRepository(this.database.getConnection(), this.now);
  }

  private progress(): DesignProgressRepository {
    return new DesignProgressRepository(this.database.getConnection(), this.now);
  }

  private toSavedDesign(record: {
    id: number;
    name: string;
    facelets: string;
    createdAt: string;
    updatedAt: string;
  }): SavedDesign {
    return {
      id: record.id,
      name: record.name,
      facelets: record.facelets,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  private checkName(
    value: unknown,
  ): { ok: true; value: string } | { ok: false; error: DesignError } {
    if (typeof value !== 'string') {
      return { ok: false, error: { code: 'INVALID_NAME', message: 'Design name is required.' } };
    }
    const name = normaliseDesignName(value);
    if (name.length === 0) {
      return { ok: false, error: { code: 'INVALID_NAME', message: 'Design name is required.' } };
    }
    if (name.length > DESIGN_NAME_MAX_LENGTH) {
      return {
        ok: false,
        error: {
          code: 'INVALID_NAME',
          message: `Design name must be ${DESIGN_NAME_MAX_LENGTH} characters or fewer.`,
        },
      };
    }
    return { ok: true, value: name };
  }

  private checkFacelets(
    value: unknown,
  ): { ok: true; value: string } | { ok: false; error: DesignError; issues?: string[] } {
    if (typeof value !== 'string') {
      return {
        ok: false,
        error: { code: 'INVALID_INPUT', message: 'Design facelets must be a 54-character string.' },
      };
    }
    const validation: CubeValidationResult = validateFacelets(value);
    if (!validation.valid) {
      return {
        ok: false,
        error: {
          code: 'INVALID_DESIGN',
          message: "The design is not a physically possible Rubik's Cube configuration.",
          issues: validation.issues.map((issue) => issue.message),
        },
        issues: validation.issues.map((issue) => issue.message),
      };
    }
    return { ok: true, value: value.trim() };
  }

  private storageError<T>(error: unknown): DesignResult<T> {
    if (error instanceof DesignRepositoryError) {
      if (error.code === 'LIBRARY_FULL') {
        return fail(
          'LIBRARY_FULL',
          `The saved design library is full (${this.limit} of ${this.limit}). Delete a saved design before saving a new one.`,
        );
      }
      return fail('NOT_FOUND', 'The saved design was not found. It may have been deleted.');
    }
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`[mau-cube] Design storage operation failed: ${detail}`);
    return fail(
      'STORAGE_UNAVAILABLE',
      'Local storage is not available. Your designs cannot be saved right now.',
    );
  }
}

export { DESIGN_LIBRARY_LIMIT };
