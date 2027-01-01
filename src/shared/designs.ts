import type { FaceLetter } from '../engine';

/** Initial saved-design limit. Change this value to adjust library capacity. */
export const DESIGN_LIBRARY_LIMIT = 12;
export const DESIGN_NAME_MAX_LENGTH = 60;
export const DESIGN_STICKER_COUNT = 54;
export const DESIGN_MOVABLE_STICKER_COUNT = 48;

/** Face order used for the 54-sticker facelet string: U, R, F, D, L, B. */
export const DESIGN_FACE_ORDER: readonly FaceLetter[] = ['U', 'R', 'F', 'D', 'L', 'B'];

export type DraftSticker = FaceLetter | null;
export type DesignEntryMode = 'face' | 'net';

/** Unfinished Own Design work saved automatically and kept apart from saved designs. */
export interface DesignDraft {
  /** 54 stickers in U, R, F, D, L, B order. Centres always hold their fixed face letter. */
  stickers: DraftSticker[];
  entryMode: DesignEntryMode;
  activeFace: FaceLetter;
  selectedColour: FaceLetter;
  /** Saved design being edited, or null for a new design. */
  designId: number | null;
  name: string;
}

export interface SavedDesign {
  id: number;
  name: string;
  /** 54-character facelet string in U, R, F, D, L, B order. */
  facelets: string;
  createdAt: string;
  updatedAt: string;
}

export interface DesignLibrary {
  designs: SavedDesign[];
  limit: number;
}

export type DesignErrorCode =
  | 'ACCESS_DENIED'
  | 'INVALID_DESIGN'
  | 'INVALID_NAME'
  | 'INVALID_INPUT'
  | 'LIBRARY_FULL'
  | 'NOT_FOUND'
  | 'STORAGE_UNAVAILABLE';

export interface DesignError {
  code: DesignErrorCode;
  message: string;
  /** Validation issue messages, when the design itself was rejected. */
  issues?: string[];
}

export type DesignResult<T> = { ok: true; value: T } | { ok: false; error: DesignError };

export function isFaceLetter(value: unknown): value is FaceLetter {
  return typeof value === 'string' && (DESIGN_FACE_ORDER as readonly string[]).includes(value);
}

export function centreStickerIndex(face: FaceLetter): number {
  return DESIGN_FACE_ORDER.indexOf(face) * 9 + 4;
}

export function normaliseDesignName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

/** Checks the 54-sticker layout and the fixed centre stickers. */
export function isDraftStickerShape(value: unknown): value is DraftSticker[] {
  if (!Array.isArray(value) || value.length !== DESIGN_STICKER_COUNT) {
    return false;
  }
  for (const sticker of value) {
    if (sticker !== null && !isFaceLetter(sticker)) {
      return false;
    }
  }
  for (const face of DESIGN_FACE_ORDER) {
    if (value[centreStickerIndex(face)] !== face) {
      return false;
    }
  }
  return true;
}

/** Runtime check for progress received from the database or the desktop bridge. */
export function isDesignDraftShape(value: unknown): value is DesignDraft {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const draft = value as Partial<DesignDraft>;
  return (
    isDraftStickerShape(draft.stickers) &&
    (draft.entryMode === 'face' || draft.entryMode === 'net') &&
    isFaceLetter(draft.activeFace) &&
    isFaceLetter(draft.selectedColour) &&
    (draft.designId === null ||
      (typeof draft.designId === 'number' &&
        Number.isInteger(draft.designId) &&
        draft.designId >= 1)) &&
    typeof draft.name === 'string' &&
    draft.name.length <= DESIGN_NAME_MAX_LENGTH
  );
}
