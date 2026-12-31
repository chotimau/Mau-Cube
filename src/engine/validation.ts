/**
 * Cube validation. Used by the solver before it searches, and reusable by
 * later features such as Own Design.
 *
 * Validation checks a cube state or a 54-character facelet string for physical
 * legality: right pieces, right centres, valid orientations and parity.
 */

import { CORNER_DEFINITIONS, EDGE_DEFINITIONS } from './cubies';
import { CORNER_COUNT, EDGE_COUNT, FACELET_COUNT, FACE_ORDER, type FaceLetter } from './faces';
import type { CubeState } from './moves';

export type CubeIssueCode =
  | 'INVALID_INPUT'
  | 'INCOMPLETE_INPUT'
  | 'INVALID_FACELET_COUNT'
  | 'UNKNOWN_COLOUR'
  | 'INVALID_COLOUR_COUNT'
  | 'INVALID_CENTRE'
  | 'INVALID_CORNER_PIECES'
  | 'INVALID_EDGE_PIECES'
  | 'IMPOSSIBLE_CORNER_ORIENTATION'
  | 'IMPOSSIBLE_EDGE_ORIENTATION'
  | 'INVALID_PERMUTATION_PARITY'
  | 'INVALID_STATE';

export interface CubeValidationIssue {
  code: CubeIssueCode;
  message: string;
  details?: Record<string, unknown>;
}

export interface CubeValidationResult {
  valid: boolean;
  issues: CubeValidationIssue[];
  /** Present only when the input is a valid cube. */
  cube?: CubeState;
}

function issue(
  code: CubeIssueCode,
  message: string,
  details?: Record<string, unknown>,
): CubeValidationIssue {
  return details ? { code, message, details } : { code, message };
}

function permutationParity(permutation: readonly number[]): number {
  let parity = 0;
  for (let i = 0; i < permutation.length; i += 1) {
    for (let j = i + 1; j < permutation.length; j += 1) {
      if (permutation[i]! > permutation[j]!) {
        parity ^= 1;
      }
    }
  }
  return parity;
}

/**
 * Validates a CubeState object. Checks shape, piece ids, orientation ranges,
 * orientation sums and permutation parity.
 */
export function validateCubeState(state: CubeState): CubeValidationResult {
  const issues: CubeValidationIssue[] = [];

  const candidate = state as Partial<CubeState> | null | undefined;
  if (
    !candidate ||
    !Array.isArray(candidate.cp) ||
    !Array.isArray(candidate.co) ||
    !Array.isArray(candidate.ep) ||
    !Array.isArray(candidate.eo)
  ) {
    return {
      valid: false,
      issues: [issue('INVALID_STATE', 'Cube state is missing corner or edge arrays.')],
    };
  }

  if (candidate.cp.length !== CORNER_COUNT || candidate.co.length !== CORNER_COUNT) {
    issues.push(
      issue(
        'INVALID_STATE',
        `Corner arrays must have ${CORNER_COUNT} entries; got ${candidate.cp.length} positions and ${candidate.co.length} orientations.`,
      ),
    );
  }
  if (candidate.ep.length !== EDGE_COUNT || candidate.eo.length !== EDGE_COUNT) {
    issues.push(
      issue(
        'INVALID_STATE',
        `Edge arrays must have ${EDGE_COUNT} entries; got ${candidate.ep.length} positions and ${candidate.eo.length} orientations.`,
      ),
    );
  }

  const hasCornerShape =
    candidate.cp.length === CORNER_COUNT && candidate.co.length === CORNER_COUNT;
  const hasEdgeShape = candidate.ep.length === EDGE_COUNT && candidate.eo.length === EDGE_COUNT;

  if (hasCornerShape) {
    if (
      !candidate.cp.every((piece) => Number.isInteger(piece) && piece >= 0 && piece < CORNER_COUNT)
    ) {
      issues.push(issue('INVALID_STATE', 'Corner piece ids must be whole numbers from 0 to 7.'));
    } else if (new Set(candidate.cp).size !== CORNER_COUNT) {
      issues.push(issue('INVALID_STATE', 'Corner pieces must each appear exactly once.'));
    }
    if (
      !candidate.co.every(
        (orientation) => Number.isInteger(orientation) && orientation >= 0 && orientation <= 2,
      )
    ) {
      issues.push(issue('INVALID_STATE', 'Corner orientations must be 0, 1 or 2.'));
    }
  }
  if (hasEdgeShape) {
    if (
      !candidate.ep.every((piece) => Number.isInteger(piece) && piece >= 0 && piece < EDGE_COUNT)
    ) {
      issues.push(issue('INVALID_STATE', 'Edge piece ids must be whole numbers from 0 to 11.'));
    } else if (new Set(candidate.ep).size !== EDGE_COUNT) {
      issues.push(issue('INVALID_STATE', 'Edge pieces must each appear exactly once.'));
    }
    if (
      !candidate.eo.every(
        (orientation) => Number.isInteger(orientation) && orientation >= 0 && orientation <= 1,
      )
    ) {
      issues.push(issue('INVALID_STATE', 'Edge orientations must be 0 or 1.'));
    }
  }

  if (issues.length > 0) {
    return { valid: false, issues };
  }

  const cornerTwistSum = candidate.co!.reduce((sum, orientation) => sum + orientation, 0) % 3;
  if (cornerTwistSum !== 0) {
    issues.push(
      issue(
        'IMPOSSIBLE_CORNER_ORIENTATION',
        `The corner orientations add up to ${cornerTwistSum} instead of 0 modulo 3. At least one corner is twisted.`,
        { sum: cornerTwistSum },
      ),
    );
  }

  const edgeFlipSum = candidate.eo!.reduce((sum, orientation) => sum + orientation, 0) % 2;
  if (edgeFlipSum !== 0) {
    issues.push(
      issue(
        'IMPOSSIBLE_EDGE_ORIENTATION',
        'An odd number of edges are flipped. A legal cube has an even number of flipped edges.',
        { flippedEdges: candidate.eo!.filter((orientation) => orientation === 1).length },
      ),
    );
  }

  const cornerParity = permutationParity(candidate.cp!);
  const edgeParity = permutationParity(candidate.ep!);
  if (cornerParity !== edgeParity) {
    issues.push(
      issue(
        'INVALID_PERMUTATION_PARITY',
        'The corner and edge permutations have different parity. This swap cannot be reached from a solved cube.',
        { cornerParity, edgeParity },
      ),
    );
  }

  if (issues.length > 0) {
    return { valid: false, issues };
  }
  return { valid: true, issues: [], cube: candidate as CubeState };
}

/**
 * Validates a facelet string (54 letters, U R F D L B order) or an array of
 * 54 facelet letters. Returns specific issues for incomplete input, wrong
 * counts, wrong centres, impossible pieces, impossible orientations and parity.
 */
export function validateFacelets(input: string | readonly string[]): CubeValidationResult {
  const issues: CubeValidationIssue[] = [];

  let raw: string[];
  if (typeof input === 'string') {
    raw = [...input.trim()];
  } else if (Array.isArray(input)) {
    raw = input.map((value) => String(value));
  } else {
    return {
      valid: false,
      issues: [
        issue('INVALID_INPUT', 'Cube input must be a facelet string or an array of facelets.'),
      ],
    };
  }

  if (raw.length < FACELET_COUNT) {
    return {
      valid: false,
      issues: [
        issue(
          'INCOMPLETE_INPUT',
          `The cube is incomplete: ${raw.length} facelets were given, but ${FACELET_COUNT} are needed.`,
          { given: raw.length, expected: FACELET_COUNT },
        ),
      ],
    };
  }
  if (raw.length > FACELET_COUNT) {
    return {
      valid: false,
      issues: [
        issue(
          'INVALID_FACELET_COUNT',
          `A cube has ${FACELET_COUNT} facelets, but ${raw.length} were given.`,
          { given: raw.length, expected: FACELET_COUNT },
        ),
      ],
    };
  }

  const unknown = [...new Set(raw.filter((letter) => !FACE_ORDER.includes(letter as FaceLetter)))];
  if (unknown.length > 0) {
    return {
      valid: false,
      issues: [
        issue(
          'UNKNOWN_COLOUR',
          `Unknown cube colour${unknown.length === 1 ? '' : 's'}: ${unknown.map((letter) => `"${letter}"`).join(', ')}. Use U, R, F, D, L, B.`,
          { unknown },
        ),
      ],
    };
  }

  // Colour counts: each face letter must appear nine times.
  const counts = Object.fromEntries(FACE_ORDER.map((face) => [face, 0])) as Record<
    FaceLetter,
    number
  >;
  for (const letter of raw) {
    counts[letter as FaceLetter] += 1;
  }
  const wrongCounts = FACE_ORDER.filter((face) => counts[face] !== 9);
  if (wrongCounts.length > 0) {
    issues.push(
      issue(
        'INVALID_COLOUR_COUNT',
        `Each colour must appear 9 times. Wrong counts: ${wrongCounts
          .map((face) => `${face} = ${counts[face]}`)
          .join(', ')}.`,
        { counts },
      ),
    );
  }

  // Centres: face order U, R, F, D, L, B; centre index is face * 9 + 4.
  const centres = FACE_ORDER.map((_, faceIndex) => raw[faceIndex * 9 + 4]!);
  const expectedCentres = FACE_ORDER;
  if (centres.some((letter, index) => letter !== expectedCentres[index])) {
    issues.push(
      issue(
        'INVALID_CENTRE',
        `The face centres must read ${expectedCentres.join(' ')} (U R F D L B), but they read ${centres.join(' ')}.`,
        { expected: expectedCentres.join(''), actual: centres.join('') },
      ),
    );
  }

  if (wrongCounts.length > 0) {
    // Piece parsing needs the right colour counts; do not add noise from it.
    return { valid: false, issues };
  }

  const cp: number[] = [];
  const co: number[] = [];
  const usedCorners = new Set<number>();
  let cornersOk = true;

  for (let position = 0; position < CORNER_COUNT; position += 1) {
    const definition = CORNER_DEFINITIONS[position]!;
    const colours = definition.facelets.map((index) => raw[index]! as FaceLetter);
    const sorted = [...colours].sort().join('');
    const pieceIndex = CORNER_DEFINITIONS.findIndex(
      (piece) => [...piece.colours].sort().join('') === sorted,
    );
    if (pieceIndex === -1) {
      issues.push(
        issue(
          'INVALID_CORNER_PIECES',
          `Corner ${definition.name} has the colour set ${colours.join('')}, which does not match any corner piece.`,
          { position: definition.name, colours },
        ),
      );
      cornersOk = false;
      continue;
    }
    if (usedCorners.has(pieceIndex)) {
      issues.push(
        issue(
          'INVALID_CORNER_PIECES',
          `Corner piece ${CORNER_DEFINITIONS[pieceIndex]!.name} appears more than once.`,
          { piece: CORNER_DEFINITIONS[pieceIndex]!.name },
        ),
      );
      cornersOk = false;
      continue;
    }
    const twist = colours.findIndex((colour) => colour === 'U' || colour === 'D');
    if (twist === -1) {
      issues.push(
        issue('INVALID_CORNER_PIECES', `Corner ${definition.name} has no U or D sticker.`, {
          position: definition.name,
          colours,
        }),
      );
      cornersOk = false;
      continue;
    }
    usedCorners.add(pieceIndex);
    cp.push(pieceIndex);
    co.push(twist);
  }

  const ep: number[] = [];
  const eo: number[] = [];
  const usedEdges = new Set<number>();
  let edgesOk = true;

  for (let position = 0; position < EDGE_COUNT; position += 1) {
    const definition = EDGE_DEFINITIONS[position]!;
    const colours = definition.facelets.map((index) => raw[index]! as FaceLetter);
    let pieceIndex = -1;
    let flipped = false;
    for (let candidate = 0; candidate < EDGE_DEFINITIONS.length; candidate += 1) {
      const piece = EDGE_DEFINITIONS[candidate]!;
      if (piece.colours[0] === colours[0] && piece.colours[1] === colours[1]) {
        pieceIndex = candidate;
        flipped = false;
        break;
      }
      if (piece.colours[0] === colours[1] && piece.colours[1] === colours[0]) {
        pieceIndex = candidate;
        flipped = true;
        break;
      }
    }
    if (pieceIndex === -1) {
      issues.push(
        issue(
          'INVALID_EDGE_PIECES',
          `Edge ${definition.name} has the colours ${colours.join('')}, which does not match any edge piece.`,
          { position: definition.name, colours },
        ),
      );
      edgesOk = false;
      continue;
    }
    if (usedEdges.has(pieceIndex)) {
      issues.push(
        issue(
          'INVALID_EDGE_PIECES',
          `Edge piece ${EDGE_DEFINITIONS[pieceIndex]!.name} appears more than once.`,
          { piece: EDGE_DEFINITIONS[pieceIndex]!.name },
        ),
      );
      edgesOk = false;
      continue;
    }
    usedEdges.add(pieceIndex);
    ep.push(pieceIndex);
    eo.push(flipped ? 1 : 0);
  }

  if (cornersOk) {
    const twistSum = co.reduce((sum, value) => sum + value, 0) % 3;
    if (twistSum !== 0) {
      issues.push(
        issue(
          'IMPOSSIBLE_CORNER_ORIENTATION',
          `The corner orientations add up to ${twistSum} instead of 0 modulo 3. At least one corner is twisted.`,
          { sum: twistSum },
        ),
      );
    }
  }

  if (edgesOk) {
    const flippedCount = eo.reduce((sum, value) => sum + value, 0);
    if (flippedCount % 2 !== 0) {
      issues.push(
        issue(
          'IMPOSSIBLE_EDGE_ORIENTATION',
          'An odd number of edges are flipped. A legal cube has an even number of flipped edges.',
          { flippedEdges: flippedCount },
        ),
      );
    }
  }

  if (cornersOk && edgesOk) {
    const cornerParity = permutationParity(cp);
    const edgeParity = permutationParity(ep);
    if (cornerParity !== edgeParity) {
      issues.push(
        issue(
          'INVALID_PERMUTATION_PARITY',
          'The corner and edge permutations have different parity. This swap cannot be reached from a solved cube.',
          { cornerParity, edgeParity },
        ),
      );
    }
  }

  if (issues.length > 0) {
    return { valid: false, issues };
  }

  return { valid: true, issues: [], cube: { cp, co, ep, eo } };
}
