/**
 * Cube state and standard move notation.
 *
 * Cubie representation:
 * - cp[position] = corner piece id at that position; co[position] = its orientation (0–2)
 * - ep[position] = edge piece id at that position;   eo[position] = its orientation (0–1)
 *
 * Centres never move, so they are described by FACE_COLOURS in faces.ts.
 */

import { CORNER_COUNT, EDGE_COUNT } from './faces';
import {
  CORNER_DEFINITIONS,
  EDGE_DEFINITIONS,
  type CornerPieceDefinition,
  type EdgePieceDefinition,
} from './cubies';
import { CubeEngineError } from './errors';

export interface CubeState {
  /** Corner piece id at each corner position, length 8. */
  readonly cp: readonly number[];
  /** Corner orientation (0–2) at each corner position, length 8. */
  readonly co: readonly number[];
  /** Edge piece id at each edge position, length 12. */
  readonly ep: readonly number[];
  /** Edge orientation (0–1) at each edge position, length 12. */
  readonly eo: readonly number[];
}

export type MoveFace = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';
export type MoveSuffix = '' | "'" | '2';
export type Move = `${MoveFace}${MoveSuffix}`;

export const MOVE_FACES: readonly MoveFace[] = ['U', 'D', 'L', 'R', 'F', 'B'];
export const MOVE_SUFFIXES: readonly MoveSuffix[] = ['', "'", '2'];

/** All 18 standard face turns: U, U', U2, ... B2. */
export const ALL_MOVES: readonly Move[] = MOVE_FACES.flatMap((face) =>
  MOVE_SUFFIXES.map((suffix) => `${face}${suffix}` as Move),
);

/** A move expressed as cubie permutation and orientation deltas. */
export interface CubieMoveDefinition {
  readonly cp: readonly number[];
  readonly co: readonly number[];
  readonly ep: readonly number[];
  readonly eo: readonly number[];
}

export { CORNER_DEFINITIONS, EDGE_DEFINITIONS };
export type { CornerPieceDefinition, EdgePieceDefinition };

const ZERO_CO = (): number[] => Array<number>(CORNER_COUNT).fill(0);
const ZERO_EO = (): number[] => Array<number>(EDGE_COUNT).fill(0);

/** Clockwise quarter turns as seen from outside the named face. */
const QUARTER_TURNS: Record<MoveFace, CubieMoveDefinition> = {
  U: {
    cp: [3, 0, 1, 2, 4, 5, 6, 7],
    co: ZERO_CO(),
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: ZERO_EO(),
  },
  D: {
    cp: [0, 1, 2, 3, 5, 6, 7, 4],
    co: ZERO_CO(),
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
    eo: ZERO_EO(),
  },
  L: {
    cp: [0, 2, 6, 3, 4, 1, 5, 7],
    co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
    eo: ZERO_EO(),
  },
  R: {
    cp: [4, 1, 2, 0, 7, 5, 6, 3],
    co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
    eo: ZERO_EO(),
  },
  F: {
    cp: [1, 5, 2, 3, 0, 4, 6, 7],
    co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
    eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  },
  B: {
    cp: [0, 1, 3, 7, 4, 5, 2, 6],
    co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
    eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
  },
};

/** Compose two move definitions: apply `first`, then `second`. */
function composeMoves(
  first: CubieMoveDefinition,
  second: CubieMoveDefinition,
): CubieMoveDefinition {
  const cp: number[] = [];
  const co: number[] = [];
  const ep: number[] = [];
  const eo: number[] = [];

  for (let i = 0; i < CORNER_COUNT; i += 1) {
    const source = second.cp[i]!;
    cp.push(first.cp[source]!);
    co.push((first.co[source]! + second.co[i]!) % 3);
  }
  for (let i = 0; i < EDGE_COUNT; i += 1) {
    const source = second.ep[i]!;
    ep.push(first.ep[source]!);
    eo.push((first.eo[source]! + second.eo[i]!) % 2);
  }

  return { cp, co, ep, eo };
}

function buildMoveDefinitions(): Record<Move, CubieMoveDefinition> {
  const definitions = {} as Record<Move, CubieMoveDefinition>;
  for (const face of MOVE_FACES) {
    const quarter = QUARTER_TURNS[face];
    const half = composeMoves(quarter, quarter);
    const inverse = composeMoves(quarter, half);
    definitions[face] = quarter;
    definitions[`${face}2`] = half;
    definitions[`${face}'`] = inverse;
  }
  return definitions;
}

/** Precomputed tables for all 18 moves. */
export const MOVE_DEFINITIONS: Record<Move, CubieMoveDefinition> = buildMoveDefinitions();

const MOVE_PATTERN = /^([UDLRFB])(['2])?$/;

/** Parses one move token, for example `R`, `R'` or `R2`. */
export function parseMove(text: string): Move {
  const token = text.trim();
  if (!MOVE_PATTERN.test(token)) {
    throw new CubeEngineError('INVALID_MOVE', `Invalid cube move: "${text}".`);
  }
  return token as Move;
}

/** Parses a whitespace- or comma-separated move sequence. Empty text gives []. */
export function parseMoves(notation: string): Move[] {
  const trimmed = notation.trim();
  if (trimmed === '') {
    return [];
  }
  return trimmed.split(/[\s,]+/).map(parseMove);
}

export function formatMoves(moves: readonly Move[]): string {
  return moves.join(' ');
}

export function invertMove(move: Move): Move {
  const face = move[0] as MoveFace;
  const suffix = move.slice(1);
  if (suffix === "'") {
    return face;
  }
  if (suffix === '2') {
    return `${face}2`;
  }
  return `${face}'`;
}

/** Reverses a move sequence: last move first, each move inverted. */
export function reverseMoves(moves: readonly Move[]): Move[] {
  return [...moves].reverse().map(invertMove);
}

/** Applies a move definition to a cube state and returns a new state. */
export function applyCubieMove(state: CubeState, move: CubieMoveDefinition): CubeState {
  const cp: number[] = [];
  const co: number[] = [];
  const ep: number[] = [];
  const eo: number[] = [];

  for (let i = 0; i < CORNER_COUNT; i += 1) {
    const source = move.cp[i]!;
    cp.push(state.cp[source]!);
    co.push((state.co[source]! + move.co[i]!) % 3);
  }
  for (let i = 0; i < EDGE_COUNT; i += 1) {
    const source = move.ep[i]!;
    ep.push(state.ep[source]!);
    eo.push((state.eo[source]! + move.eo[i]!) % 2);
  }

  return { cp, co, ep, eo };
}

export function getMoveDefinition(move: Move): CubieMoveDefinition {
  const definition = MOVE_DEFINITIONS[move];
  if (!definition) {
    throw new CubeEngineError('INVALID_MOVE', `Invalid cube move: "${String(move)}".`);
  }
  return definition;
}
