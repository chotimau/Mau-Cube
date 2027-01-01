import {
  FACE_COLOURS,
  SOLVED_FACELETS,
  type CubeColour,
  type FaceLetter,
} from '../../../../engine';
import {
  DESIGN_FACE_ORDER,
  DESIGN_STICKER_COUNT,
  centreStickerIndex,
  type DesignDraft,
  type DraftSticker,
  type SavedDesign,
} from '../../../../shared/designs';

export const FACE_NAMES: Record<FaceLetter, string> = {
  U: 'Up',
  R: 'Right',
  F: 'Front',
  D: 'Down',
  L: 'Left',
  B: 'Back',
};

/** Position of each face in the unfolded cube net. */
export type NetFacePosition = 'up' | 'left' | 'front' | 'right' | 'back' | 'down';

export const NET_POSITION_BY_FACE: Record<FaceLetter, NetFacePosition> = {
  U: 'up',
  L: 'left',
  F: 'front',
  R: 'right',
  B: 'back',
  D: 'down',
};

export interface ColourOption {
  /** Face letter that carries this colour at its fixed centre. */
  face: FaceLetter;
  colour: CubeColour;
  label: string;
}

/** The six existing Mau Cube sticker colours, in face order U, R, F, D, L, B. */
export const COLOUR_OPTIONS: readonly ColourOption[] = DESIGN_FACE_ORDER.map((face) => ({
  face,
  colour: FACE_COLOURS[face],
  label: FACE_COLOURS[face].charAt(0).toUpperCase() + FACE_COLOURS[face].slice(1),
}));

/** Blank design: fixed centres hold their face colour; all other stickers are empty. */
export function createBlankStickers(): DraftSticker[] {
  const stickers = new Array<DraftSticker>(DESIGN_STICKER_COUNT).fill(null);
  for (const face of DESIGN_FACE_ORDER) {
    stickers[centreStickerIndex(face)] = face;
  }
  return stickers;
}

export function createBlankDraft(): DesignDraft {
  return {
    stickers: createBlankStickers(),
    entryMode: 'face',
    activeFace: 'U',
    selectedColour: 'U',
    designId: null,
    name: '',
  };
}

export function stickersFromFacelets(facelets: string): DraftSticker[] {
  const stickers = [...facelets] as FaceLetter[];
  if (stickers.length !== DESIGN_STICKER_COUNT) {
    return createBlankStickers();
  }
  return stickers;
}

export function draftFromSavedDesign(design: SavedDesign, previous?: DesignDraft): DesignDraft {
  return {
    stickers: stickersFromFacelets(design.facelets),
    entryMode: previous?.entryMode ?? 'net',
    activeFace: previous?.activeFace ?? 'U',
    selectedColour: previous?.selectedColour ?? 'U',
    designId: design.id,
    name: design.name,
  };
}

export function isCentreSticker(index: number): boolean {
  return index >= 0 && index < DESIGN_STICKER_COUNT && index % 9 === 4;
}

/** Assigns one sticker colour. Centre stickers and the six face colours stay fixed. */
export function assignSticker(draft: DesignDraft, index: number, colour: FaceLetter): DesignDraft {
  if (
    index < 0 ||
    index >= DESIGN_STICKER_COUNT ||
    isCentreSticker(index) ||
    draft.stickers[index] === colour
  ) {
    return draft;
  }
  const stickers = [...draft.stickers];
  stickers[index] = colour;
  return { ...draft, stickers };
}

export function clearFaceStickers(draft: DesignDraft, face: FaceLetter): DesignDraft {
  const start = DESIGN_FACE_ORDER.indexOf(face) * 9;
  const stickers = [...draft.stickers];
  let changed = false;
  for (let offset = 0; offset < 9; offset += 1) {
    const index = start + offset;
    if (isCentreSticker(index)) {
      continue;
    }
    if (stickers[index] !== null) {
      stickers[index] = null;
      changed = true;
    }
  }
  return changed ? { ...draft, stickers } : draft;
}

/** Explicit quick action: fill every sticker from the solved colour arrangement. */
export function fillWithSolvedColours(draft: DesignDraft): DesignDraft {
  return { ...draft, stickers: [...SOLVED_FACELETS] as DraftSticker[] };
}

export function assignedMovableCount(stickers: readonly DraftSticker[]): number {
  let count = 0;
  for (let index = 0; index < stickers.length; index += 1) {
    if (!isCentreSticker(index) && stickers[index] !== null) {
      count += 1;
    }
  }
  return count;
}

/** True when the draft holds actual design work worth keeping as unfinished progress. */
export function hasDraftWork(draft: DesignDraft): boolean {
  return (
    draft.designId !== null ||
    draft.name.trim().length > 0 ||
    assignedMovableCount(draft.stickers) > 0
  );
}

/** Counts every assigned sticker of each colour, including fixed centres. */
export function countStickersByColour(
  stickers: readonly DraftSticker[],
): Record<FaceLetter, number> {
  const counts: Record<FaceLetter, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const sticker of stickers) {
    if (sticker !== null) {
      counts[sticker] += 1;
    }
  }
  return counts;
}

/** Full 54-character facelet string, or null when any sticker is still empty. */
export function faceletStringForDraft(draft: DesignDraft): string | null {
  if (draft.stickers.some((sticker) => sticker === null)) {
    return null;
  }
  return draft.stickers.join('');
}

export function faceLetterForName(index: number): FaceLetter {
  return DESIGN_FACE_ORDER[Math.floor(index / 9)]!;
}

export function stickerAriaLabel(index: number, sticker: DraftSticker): string {
  const face = faceLetterForName(index);
  const row = Math.floor((index % 9) / 3) + 1;
  const column = (index % 3) + 1;
  const colourName = sticker
    ? COLOUR_OPTIONS.find((option) => option.face === sticker)?.label
    : null;
  return `${FACE_NAMES[face]} face, row ${row}, column ${column}: ${colourName ?? 'empty'}`;
}

export function colourNameForFace(face: FaceLetter): string {
  const option = COLOUR_OPTIONS.find((candidate) => candidate.face === face);
  return option?.label ?? 'Colour';
}
