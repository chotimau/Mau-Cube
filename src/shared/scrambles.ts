import {
  DESIGN_LIBRARY_LIMIT,
  DESIGN_NAME_MAX_LENGTH,
  normaliseDesignName,
  type SavedDesign,
} from './designs';

/**
 * Saved random scramble contracts.
 *
 * A saved scramble is an explicitly saved generated scramble. Its stored
 * facelets are the exact original generated configuration and its `scramble`
 * text is the reproducible notation that produced it. Saved scrambles reuse the
 * saved-design name rules, library limit and permission model.
 */

/** Saved scrambles use the same configurable library limit as saved designs (12). */
export const SCRAMBLE_LIBRARY_LIMIT = DESIGN_LIBRARY_LIMIT;
export const SCRAMBLE_NAME_MAX_LENGTH = DESIGN_NAME_MAX_LENGTH;

export interface SavedScramble extends SavedDesign {
  /** Reproducible standard notation that produced the original facelets. */
  scramble: string;
}

export interface ScrambleLibrary {
  scrambles: SavedScramble[];
  limit: number;
}

export type ScrambleErrorCode =
  | 'ACCESS_DENIED'
  | 'INVALID_NAME'
  | 'INVALID_INPUT'
  | 'INVALID_SCRAMBLE'
  | 'LIBRARY_FULL'
  | 'NOT_FOUND'
  | 'STORAGE_UNAVAILABLE';

export interface ScrambleError {
  code: ScrambleErrorCode;
  message: string;
}

export type ScrambleResult<T> = { ok: true; value: T } | { ok: false; error: ScrambleError };

export { normaliseDesignName as normaliseScrambleName };
