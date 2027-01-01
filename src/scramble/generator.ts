/**
 * Random scramble generation.
 *
 * Pure TypeScript, independent of React and Three.js. A scramble is a random
 * sequence of standard face turns applied to the solved cube with the Phase 3
 * engine. The resulting facelet string is therefore always a legally reachable
 * cube state. Difficulty is not classified or filtered: any random result is
 * allowed, including easy or trivial-looking cases.
 */

import {
  MOVE_FACES,
  MOVE_SUFFIXES,
  applyMoves,
  createSolvedCube,
  formatMoves,
  serializeCube,
  type Move,
  type MoveFace,
  type MoveSuffix,
} from '../engine';

/** Default number of face turns in a generated scramble. */
export const SCRAMBLE_DEFAULT_LENGTH = 20;

/** Upper bound for a generated scramble, to keep progress bounded. */
export const SCRAMBLE_MAX_LENGTH = 100;

export interface ScrambleOptions {
  /** Number of moves. Defaults to SCRAMBLE_DEFAULT_LENGTH. */
  length?: number;
  /** Random source returning a number in [0, 1). Defaults to Math.random. */
  random?: () => number;
}

export interface GeneratedScramble {
  /** Moves in application order. */
  readonly moves: readonly Move[];
  /** Standard notation, for example `R U' F2`. */
  readonly notation: string;
  /** 54-character facelet string in U, R, F, D, L, B order. */
  readonly facelets: string;
}

/** Faces grouped by turning axis. Opposite faces share an axis. */
const FACE_AXIS: Readonly<Record<MoveFace, number>> = {
  U: 0,
  D: 0,
  L: 1,
  R: 1,
  F: 2,
  B: 2,
};

function pick<T>(items: readonly T[], random: () => number): T {
  const value = random();
  const safe = Number.isFinite(value) ? value : 0;
  const index = Math.min(items.length - 1, Math.max(0, Math.floor(safe * items.length)));
  return items[index]!;
}

/**
 * Generates a random scramble and the cube state it produces.
 *
 * The generator avoids two consecutive moves on the same axis. This removes
 * obvious canceling patterns such as `R L R'` while still allowing every
 * standard move and turn type in the result.
 */
export function generateScramble(options: ScrambleOptions = {}): GeneratedScramble {
  const length = options.length ?? SCRAMBLE_DEFAULT_LENGTH;
  if (!Number.isInteger(length) || length < 1 || length > SCRAMBLE_MAX_LENGTH) {
    throw new RangeError(
      `Scramble length must be a whole number from 1 to ${SCRAMBLE_MAX_LENGTH}.`,
    );
  }
  const random = options.random ?? Math.random;

  const moves: Move[] = [];
  let previousAxis: number | null = null;
  for (let position = 0; position < length; position += 1) {
    const allowedFaces: readonly MoveFace[] =
      previousAxis === null
        ? MOVE_FACES
        : MOVE_FACES.filter((candidate) => FACE_AXIS[candidate] !== previousAxis);
    const face: MoveFace = pick<MoveFace>(allowedFaces, random);
    const suffix: MoveSuffix = pick<MoveSuffix>(MOVE_SUFFIXES, random);
    moves.push(`${face}${suffix}` as Move);
    previousAxis = FACE_AXIS[face];
  }

  const facelets = serializeCube(applyMoves(createSolvedCube(), moves));
  return { moves, notation: formatMoves(moves), facelets };
}
