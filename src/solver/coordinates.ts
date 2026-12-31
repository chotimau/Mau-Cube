/**
 * Coordinate encodings for the Kociemba two-phase algorithm.
 *
 * Phase 1:
 * - corner orientation (twist): 3^7 = 2187
 * - edge orientation (flip):    2^11 = 2048
 * - E-slice edge positions:     C(12, 4) = 495
 *
 * Phase 2:
 * - corner permutation:         8! = 40320
 * - U/D edge permutation:       8! = 40320
 * - E-slice permutation:        4! = 24
 */

import { CORNER_COUNT, EDGE_COUNT, type CubeState } from '../engine';

export const TWIST_COUNT = 2187;
export const FLIP_COUNT = 2048;
export const SLICE_COUNT = 495;
export const PERMUTATION_COUNT = 40320;
export const SLICE_PERMUTATION_COUNT = 24;
export const PHASE1_MOVE_COUNT = 18;
export const PHASE2_MOVE_COUNT = 10;

const FACTORIALS = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

export interface Phase1Coordinates {
  twist: number;
  flip: number;
  slice: number;
}

export interface Phase2Coordinates {
  cornerPermutation: number;
  edgePermutation: number;
  slicePermutation: number;
}

// ---------- Corner orientation (twist) ----------

export function encodeTwist(co: readonly number[]): number {
  let twist = 0;
  for (let i = 0; i < CORNER_COUNT - 1; i += 1) {
    twist = twist * 3 + co[i]!;
  }
  return twist;
}

export function decodeTwist(twist: number): number[] {
  const co = new Array<number>(CORNER_COUNT).fill(0);
  let value = twist;
  let sum = 0;
  for (let i = CORNER_COUNT - 2; i >= 0; i -= 1) {
    const digit = value % 3;
    co[i] = digit;
    sum += digit;
    value = Math.floor(value / 3);
  }
  co[CORNER_COUNT - 1] = (3 - (sum % 3)) % 3;
  return co;
}

// ---------- Edge orientation (flip) ----------

export function encodeFlip(eo: readonly number[]): number {
  let flip = 0;
  for (let i = 0; i < EDGE_COUNT - 1; i += 1) {
    flip = flip * 2 + eo[i]!;
  }
  return flip;
}

export function decodeFlip(flip: number): number[] {
  const eo = new Array<number>(EDGE_COUNT).fill(0);
  let value = flip;
  let sum = 0;
  for (let i = EDGE_COUNT - 2; i >= 0; i -= 1) {
    const digit = value % 2;
    eo[i] = digit;
    sum += digit;
    value = Math.floor(value / 2);
  }
  eo[EDGE_COUNT - 1] = sum % 2;
  return eo;
}

// ---------- E-slice edge positions ----------

function buildSliceCombinations(): number[][] {
  const combinations: number[][] = [];
  for (let a = 0; a < 12; a += 1) {
    for (let b = a + 1; b < 12; b += 1) {
      for (let c = b + 1; c < 12; c += 1) {
        for (let d = c + 1; d < 12; d += 1) {
          combinations.push([a, b, c, d]);
        }
      }
    }
  }
  return combinations;
}

const SLICE_COMBINATIONS = buildSliceCombinations();
const SLICE_INDEX_BY_MASK = new Int16Array(1 << 12).fill(-1);
SLICE_COMBINATIONS.forEach((combination, index) => {
  let mask = 0;
  for (const position of combination) {
    mask |= 1 << position;
  }
  SLICE_INDEX_BY_MASK[mask] = index;
});

/** Slice index of the solved state (E-slice edges at positions 8, 9, 10, 11). */
export const SOLVED_SLICE_INDEX = SLICE_INDEX_BY_MASK[0b1111_0000_0000]!;

export function sliceIndexFromPositions(positions: readonly number[]): number {
  let mask = 0;
  for (const position of positions) {
    mask |= 1 << position;
  }
  return SLICE_INDEX_BY_MASK[mask]!;
}

export function decodeSlicePositions(index: number): number[] {
  return [...SLICE_COMBINATIONS[index]!];
}

/** Encodes the positions of the four E-slice edge pieces (ids 8–11). */
export function encodeSlice(ep: readonly number[]): number {
  let mask = 0;
  for (let position = 0; position < EDGE_COUNT; position += 1) {
    if (ep[position]! >= 8) {
      mask |= 1 << position;
    }
  }
  return SLICE_INDEX_BY_MASK[mask]!;
}

// ---------- Permutations (Lehmer code, lexicographic order) ----------

const POPCOUNT = new Uint8Array(256);
for (let value = 1; value < 256; value += 1) {
  POPCOUNT[value] = POPCOUNT[value >> 1]! + (value & 1);
}

export function encodePermutation(permutation: readonly number[]): number {
  const n = permutation.length;
  let mask = (1 << n) - 1;
  let rank = 0;
  for (let i = 0; i < n; i += 1) {
    const value = permutation[i]!;
    const smaller = POPCOUNT[mask & ((1 << value) - 1)]!;
    rank = rank * (n - i) + smaller;
    mask ^= 1 << value;
  }
  return rank;
}

export function decodePermutation(rank: number, size: number): number[] {
  const available = Array.from({ length: size }, (_, index) => index);
  const result: number[] = [];
  let rest = rank;
  for (let i = 0; i < size; i += 1) {
    const factorial = FACTORIALS[size - 1 - i]!;
    const chosen = Math.floor(rest / factorial);
    rest -= chosen * factorial;
    result.push(available.splice(chosen, 1)[0]!);
  }
  return result;
}

// ---------- Cube state to coordinates ----------

export function phase1Coordinates(cube: CubeState): Phase1Coordinates {
  return {
    twist: encodeTwist(cube.co),
    flip: encodeFlip(cube.eo),
    slice: encodeSlice(cube.ep),
  };
}

/**
 * Phase-2 coordinates require the cube to be in the phase-1 subgroup:
 * orientations solved and all E-slice edges in the middle slice.
 */
export function phase2Coordinates(cube: CubeState): Phase2Coordinates {
  const cornerPermutation = encodePermutation(cube.cp);
  const edgePermutation = encodePermutation(cube.ep.slice(0, 8));
  const slicePermutation = encodePermutation(cube.ep.slice(8, 12).map((piece) => piece - 8));
  return { cornerPermutation, edgePermutation, slicePermutation };
}
