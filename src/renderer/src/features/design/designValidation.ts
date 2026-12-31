import {
  CORNER_DEFINITIONS,
  EDGE_DEFINITIONS,
  validateFacelets,
  type CubeIssueCode,
  type CubeState,
  type FaceLetter,
} from '../../../../engine';
import { DESIGN_MOVABLE_STICKER_COUNT, type DesignDraft } from '../../../../shared/designs';
import { assignedMovableCount, countStickersByColour, faceletStringForDraft } from './designDraft';

export interface DesignIssueView {
  code: CubeIssueCode;
  title: string;
  description: string;
  hint: string;
  /** Sticker indices connected to this issue, when they can be identified. */
  stickers: number[];
}

export interface DesignIncompleteState {
  status: 'incomplete';
  assigned: number;
  total: number;
  missing: number;
  counts: Record<FaceLetter, number>;
}

export interface DesignValidState {
  status: 'valid';
  facelets: string;
  cube: CubeState;
  counts: Record<FaceLetter, number>;
}

export interface DesignInvalidState {
  status: 'invalid';
  issues: DesignIssueView[];
  highlightStickers: number[];
  counts: Record<FaceLetter, number>;
}

export type DesignValidation = DesignIncompleteState | DesignValidState | DesignInvalidState;

function stickersForPiece(name: unknown): number[] {
  if (typeof name !== 'string') {
    return [];
  }
  const corner = CORNER_DEFINITIONS.find((definition) => definition.name === name);
  if (corner) {
    return [...corner.facelets];
  }
  const edge = EDGE_DEFINITIONS.find((definition) => definition.name === name);
  if (edge) {
    return [...edge.facelets];
  }
  return [];
}

function toIssueView(issue: {
  code: CubeIssueCode;
  message: string;
  details?: Record<string, unknown>;
}): DesignIssueView {
  const position = issue.details?.position;
  switch (issue.code) {
    case 'INVALID_COLOUR_COUNT':
      return {
        code: issue.code,
        title: 'Colour counts are wrong',
        description: issue.message,
        hint: 'Each colour must appear exactly 9 times. Change or clear stickers until every colour has 9.',
        stickers: [],
      };
    case 'INVALID_CENTRE':
      return {
        code: issue.code,
        title: 'Centre stickers are wrong',
        description: issue.message,
        hint: 'The six centres are fixed: U white, R red, F green, D yellow, L orange, B blue.',
        stickers: [],
      };
    case 'INVALID_CORNER_PIECES':
      return {
        code: issue.code,
        title: 'A corner has the wrong colours',
        description: issue.message,
        hint: 'Check the three stickers on that corner. Every corner needs a legal set of three colours.',
        stickers: stickersForPiece(position),
      };
    case 'INVALID_EDGE_PIECES':
      return {
        code: issue.code,
        title: 'An edge has the wrong colours',
        description: issue.message,
        hint: 'Check the two stickers on that edge. Every edge needs a legal pair of colours.',
        stickers: stickersForPiece(position),
      };
    case 'IMPOSSIBLE_CORNER_ORIENTATION':
      return {
        code: issue.code,
        title: 'A corner is twisted',
        description:
          'The corner orientations do not add up correctly. One corner has its three colours rotated in place.',
        hint: 'Recheck the corners. Rotate the three stickers of one corner to correct its twist.',
        stickers: [],
      };
    case 'IMPOSSIBLE_EDGE_ORIENTATION':
      return {
        code: issue.code,
        title: 'An edge is flipped',
        description:
          'An odd number of edges have their two colours swapped. A legal cube always has an even number of flipped edges.',
        hint: 'Recheck the edges. Swap the two colours on a flipped edge.',
        stickers: [],
      };
    case 'INVALID_PERMUTATION_PARITY':
      return {
        code: issue.code,
        title: 'Two pieces are swapped',
        description:
          'The corner arrangement and the edge arrangement have different parity. This swap cannot be reached from a solved cube.',
        hint: 'Swap any two corners with each other, or swap any two edges with each other, then check again.',
        stickers: [],
      };
    default:
      return {
        code: issue.code,
        title: 'This layout is not a legal cube',
        description: issue.message,
        hint: 'Check the stickers and try again.',
        stickers: [],
      };
  }
}

/**
 * Validates an Own Design draft. Incomplete work is reported as incomplete,
 * never as mathematically impossible. Complete layouts use the Phase 4
 * validateFacelets function without duplicating any cube logic.
 */
export function validateDraft(draft: DesignDraft): DesignValidation {
  const counts = countStickersByColour(draft.stickers);
  const assigned = assignedMovableCount(draft.stickers);
  const facelets = faceletStringForDraft(draft);

  if (facelets === null) {
    return {
      status: 'incomplete',
      assigned,
      total: DESIGN_MOVABLE_STICKER_COUNT,
      missing: DESIGN_MOVABLE_STICKER_COUNT - assigned,
      counts,
    };
  }

  const result = validateFacelets(facelets);
  if (result.valid && result.cube) {
    return { status: 'valid', facelets, cube: result.cube, counts };
  }

  const issues = result.issues.map(toIssueView);
  const highlightStickers = [...new Set(issues.flatMap((issue) => issue.stickers))].sort(
    (a, b) => a - b,
  );
  return { status: 'invalid', issues, highlightStickers, counts };
}
