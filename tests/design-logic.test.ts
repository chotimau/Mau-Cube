import { describe, expect, it } from 'vitest';

import {
  applyAlgorithm,
  applyMoves,
  areCubesEqual,
  createSolvedCube,
  isSolved,
  serializeCube,
  type FaceLetter,
} from '../src/engine';
import {
  assignSticker,
  clearFaceStickers,
  countStickersByColour,
  createBlankDraft,
  draftFromSavedDesign,
  faceletStringForDraft,
  fillWithSolvedColours,
  hasDraftWork,
} from '../src/renderer/src/features/design/designDraft';
import {
  createSolveSession,
  hasSessionMoves,
  resetSession,
  resolveSessionEdit,
  updateSessionState,
} from '../src/renderer/src/features/design/designSession';
import { validateDraft } from '../src/renderer/src/features/design/designValidation';
import { DESIGN_LIBRARY_LIMIT, type SavedDesign } from '../src/shared/designs';

describe('design draft helpers', () => {
  it('starts blank with fixed centres and every other sticker empty', () => {
    const draft = createBlankDraft();
    expect(draft.stickers).toHaveLength(54);
    expect(draft.stickers.filter((sticker) => sticker !== null)).toEqual([
      'U',
      'R',
      'F',
      'D',
      'L',
      'B',
    ]);
    expect(draft.stickers[4]).toBe('U');
    expect(draft.stickers[13]).toBe('R');
    expect(draft.stickers[22]).toBe('F');
    expect(draft.stickers[31]).toBe('D');
    expect(draft.stickers[40]).toBe('L');
    expect(draft.stickers[49]).toBe('B');
    expect(draft.designId).toBeNull();
    expect(DESIGN_LIBRARY_LIMIT).toBe(12);
    expect(hasDraftWork(draft)).toBe(false);
    expect(hasDraftWork(assignSticker(draft, 0, 'R'))).toBe(true);
    expect(hasDraftWork({ ...draft, name: 'Work in progress' })).toBe(true);
  });

  it('assigns colours to stickers and ignores centre stickers', () => {
    let draft = createBlankDraft();
    draft = assignSticker(draft, 0, 'R');
    expect(draft.stickers[0]).toBe('R');
    expect(assignSticker(draft, 4, 'D').stickers[4]).toBe('U');
    expect(assignSticker(draft, 0, 'R')).toBe(draft);

    draft = assignSticker(draft, 0, 'U');
    expect(draft.stickers[0]).toBe('U');
    const cleared = clearFaceStickers(draft, 'U');
    expect(cleared.stickers[0]).toBeNull();
    expect(cleared.stickers[4]).toBe('U');
  });

  it('fills solved colours and counts all assigned stickers', () => {
    const draft = fillWithSolvedColours(createBlankDraft());
    expect(faceletStringForDraft(draft)).toBe(serializeCube(createSolvedCube()));
    expect(countStickersByColour(draft.stickers)).toEqual({
      U: 9,
      R: 9,
      F: 9,
      D: 9,
      L: 9,
      B: 9,
    });
  });

  it('builds an editing draft from a saved design without losing UI preferences', () => {
    const design: SavedDesign = {
      id: 4,
      name: 'Pattern',
      facelets: serializeCube(applyAlgorithm(createSolvedCube(), 'R U')),
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    };
    const previous = {
      ...createBlankDraft(),
      entryMode: 'face' as const,
      activeFace: 'F' as FaceLetter,
      selectedColour: 'L' as FaceLetter,
    };
    const draft = draftFromSavedDesign(design, previous);
    expect(draft.designId).toBe(4);
    expect(draft.name).toBe('Pattern');
    expect(draft.entryMode).toBe('face');
    expect(draft.activeFace).toBe('F');
    expect(draft.selectedColour).toBe('L');
    expect(faceletStringForDraft(draft)).toBe(design.facelets);
  });
});

describe('design validation integration', () => {
  it('reports an incomplete design as incomplete, not impossible', () => {
    const validation = validateDraft(createBlankDraft());
    expect(validation.status).toBe('incomplete');
    if (validation.status === 'incomplete') {
      expect(validation.missing).toBe(48);
      expect(validation.assigned).toBe(0);
      expect(validation.total).toBe(48);
    }
    expect(validateDraft(assignSticker(createBlankDraft(), 0, 'R')).status).toBe('incomplete');
  });

  it('accepts a complete legal design and returns the cube state', () => {
    const scrambled = applyAlgorithm(createSolvedCube(), "R U R' F2 D");
    const draft = {
      ...createBlankDraft(),
      stickers: [...serializeCube(scrambled)] as FaceLetter[],
    };
    const validation = validateDraft(draft);
    expect(validation.status).toBe('valid');
    if (validation.status === 'valid') {
      expect(areCubesEqual(validation.cube, scrambled)).toBe(true);
      expect(validation.facelets).toBe(serializeCube(scrambled));
    }
  });

  it('reports incorrect colour counts with readable guidance', () => {
    const draft = fillWithSolvedColours(createBlankDraft());
    const broken = assignSticker(draft, 0, 'R');
    const validation = validateDraft(broken);
    expect(validation.status).toBe('invalid');
    if (validation.status === 'invalid') {
      expect(validation.issues.map((issue) => issue.code)).toContain('INVALID_COLOUR_COUNT');
      expect(validation.issues[0]?.title).toBe('Colour counts are wrong');
      expect(validation.issues[0]?.hint.length).toBeGreaterThan(0);
      expect(validation.counts.U).toBe(8);
      expect(validation.counts.R).toBe(10);
      expect(broken.stickers).not.toEqual(draft.stickers);
    }
  });

  it('identifies a corner with an impossible colour set', () => {
    const draft = fillWithSolvedColours(createBlankDraft());
    // Swap one sticker of the URF corner with an edge sticker, keeping colour counts.
    const stickers = [...draft.stickers];
    const first = stickers[8]!;
    stickers[8] = stickers[10]!;
    stickers[10] = first;
    const validation = validateDraft({ ...draft, stickers });
    expect(validation.status).toBe('invalid');
    if (validation.status === 'invalid') {
      const pieces = validation.issues.filter(
        (issue) => issue.code === 'INVALID_CORNER_PIECES' || issue.code === 'INVALID_EDGE_PIECES',
      );
      expect(pieces.length).toBeGreaterThan(0);
      expect(validation.highlightStickers.length).toBeGreaterThan(0);
    }
  });

  it('detects a twisted corner, a flipped edge and parity errors', () => {
    // Twisted corner: swap the first two facelets of corner URF.
    const twisted = fillWithSolvedColours(createBlankDraft());
    const twistedStickers = [...twisted.stickers];
    [twistedStickers[8], twistedStickers[9]] = [twistedStickers[9]!, twistedStickers[8]!];
    const twistedValidation = validateDraft({ ...twisted, stickers: twistedStickers });
    expect(twistedValidation.status).toBe('invalid');
    if (twistedValidation.status === 'invalid') {
      expect(twistedValidation.issues.map((issue) => issue.code)).toContain(
        'IMPOSSIBLE_CORNER_ORIENTATION',
      );
      expect(twistedValidation.issues[0]?.title).toBe('A corner is twisted');
    }

    // Flipped edge: swap the two stickers of edge UR (facelets 5 and 10).
    const flipped = fillWithSolvedColours(createBlankDraft());
    const flippedStickers = [...flipped.stickers];
    [flippedStickers[5], flippedStickers[10]] = [flippedStickers[10]!, flippedStickers[5]!];
    const flippedValidation = validateDraft({ ...flipped, stickers: flippedStickers });
    expect(flippedValidation.status).toBe('invalid');
    if (flippedValidation.status === 'invalid') {
      expect(flippedValidation.issues.map((issue) => issue.code)).toContain(
        'IMPOSSIBLE_EDGE_ORIENTATION',
      );
      expect(flippedValidation.issues[0]?.title).toBe('An edge is flipped');
    }

    // Parity: swap the three stickers of corners URF and UFL.
    const parity = fillWithSolvedColours(createBlankDraft());
    const parityStickers = [...parity.stickers];
    const firstCorner = [8, 9, 20];
    const secondCorner = [6, 18, 38];
    for (let i = 0; i < 3; i += 1) {
      [parityStickers[firstCorner[i]!], parityStickers[secondCorner[i]!]] = [
        parityStickers[secondCorner[i]!]!,
        parityStickers[firstCorner[i]!]!,
      ];
    }
    const parityValidation = validateDraft({ ...parity, stickers: parityStickers });
    expect(parityValidation.status).toBe('invalid');
    if (parityValidation.status === 'invalid') {
      expect(parityValidation.issues.map((issue) => issue.code)).toContain(
        'INVALID_PERMUTATION_PARITY',
      );
      expect(parityValidation.issues[0]?.title).toBe('Two pieces are swapped');
    }
  });
});

describe('solving session editing choices', () => {
  const solved = createSolvedCube();
  const scrambled = applyAlgorithm(solved, 'R U');

  it('starts from the original design and tracks manual moves', () => {
    const draft = { ...fillWithSolvedColours(createBlankDraft()), designId: 7, name: 'Cube 7' };
    let session = createSolveSession(draft, solved);
    expect(hasSessionMoves(session)).toBe(false);
    expect(session.originalFacelets).toBe(serializeCube(solved));

    session = updateSessionState(session, scrambled);
    expect(hasSessionMoves(session)).toBe(true);
    expect(session.current).toEqual(scrambled);

    session = resetSession(session);
    expect(hasSessionMoves(session)).toBe(false);
    expect(session.current).toEqual(solved);
  });

  it('Option A returns to the original design and discards the session moves', () => {
    const draft = {
      ...fillWithSolvedColours(createBlankDraft()),
      designId: 7,
      name: 'Cube 7',
      selectedColour: 'F' as FaceLetter,
    };
    const session = updateSessionState(createSolveSession(draft, solved), scrambled);
    const edited = resolveSessionEdit(draft, session, 'original');
    expect(edited.designId).toBe(7);
    expect(edited.name).toBe('Cube 7');
    expect(edited.selectedColour).toBe('F');
    expect(edited.stickers.join('')).toBe(serializeCube(solved));
    expect(isSolved(applyMoves(solved, []))).toBe(true);
  });

  it('Option B uses the current cube state as the new design configuration', () => {
    const draft = {
      ...fillWithSolvedColours(createBlankDraft()),
      designId: 7,
      name: 'Cube 7',
    };
    const session = updateSessionState(createSolveSession(draft, solved), scrambled);
    const edited = resolveSessionEdit(draft, session, 'current');
    expect(edited.designId).toBe(7);
    expect(edited.name).toBe('Cube 7');
    expect(edited.stickers.join('')).toBe(serializeCube(scrambled));
    expect(validateDraft(edited).status).toBe('valid');
  });
});
