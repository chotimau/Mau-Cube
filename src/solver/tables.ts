/**
 * Move coordinate tables and pruning tables for the Kociemba two-phase solver.
 *
 * All tables are built once, lazily, and kept in memory for the lifetime of
 * the process. Memory use is about 6 MB. First build takes roughly a second
 * on a typical desktop; see docs/phase-4-report.md for measurements.
 */

import { ALL_MOVES, MOVE_DEFINITIONS, type CubieMoveDefinition, type Move } from '../engine';
import {
  FLIP_COUNT,
  PERMUTATION_COUNT,
  PHASE1_MOVE_COUNT,
  PHASE2_MOVE_COUNT,
  SLICE_COUNT,
  SLICE_PERMUTATION_COUNT,
  SOLVED_SLICE_INDEX,
  TWIST_COUNT,
  decodeFlip,
  decodePermutation,
  decodeSlicePositions,
  decodeTwist,
  encodeFlip,
  encodePermutation,
  encodeTwist,
  sliceIndexFromPositions,
} from './coordinates';

/** Moves allowed in phase 2: U and D quarter/half turns and the four side half turns. */
export const PHASE2_MOVES: readonly Move[] = [
  'U',
  'U2',
  "U'",
  'D',
  'D2',
  "D'",
  'R2',
  'L2',
  'F2',
  'B2',
];

/** Indices of the phase-2 moves in ALL_MOVES (phase-1 table columns). */
export const PHASE2_MOVE_INDICES: readonly number[] = PHASE2_MOVES.map((move) =>
  ALL_MOVES.indexOf(move),
);

/** Face order used for pruning: U, D, L, R, F, B. Opposites differ by 1. */
export const MOVE_FACE_INDEX: readonly number[] = ALL_MOVES.map((move) =>
  'UDLRFB'.indexOf(move[0]!),
);

export const PHASE2_MOVE_FACE_INDEX: readonly number[] = PHASE2_MOVE_INDICES.map(
  (index) => MOVE_FACE_INDEX[index]!,
);

const MOVE_DEFS: readonly CubieMoveDefinition[] = ALL_MOVES.map((move) => MOVE_DEFINITIONS[move]);

export interface SolverTables {
  /** 2187 × 18: corner orientation after each move. */
  twistMove: Uint16Array;
  /** 2048 × 18: edge orientation after each move. */
  flipMove: Uint16Array;
  /** 495 × 18: E-slice edge positions after each move. */
  sliceMove: Uint16Array;
  /** 40320 × 10: corner permutation after each phase-2 move. */
  cornerPermutationMove: Uint16Array;
  /** 40320 × 10: U/D edge permutation after each phase-2 move. */
  edgePermutationMove: Uint16Array;
  /** 24 × 10: E-slice edge permutation after each phase-2 move. */
  slicePermutationMove: Uint8Array;
  /** 2187 × 495: phase-1 pruning distances for twist and slice. */
  twistSlicePrune: Uint8Array;
  /** 2048 × 495: phase-1 pruning distances for flip and slice. */
  flipSlicePrune: Uint8Array;
  /** 40320 × 24: phase-2 pruning distances for corner permutation and slice permutation. */
  cornerSlicePrune: Uint8Array;
  /** 40320 × 24: phase-2 pruning distances for edge permutation and slice permutation. */
  edgeSlicePrune: Uint8Array;
  /** Slice index of the solved E-slice arrangement. */
  solvedSliceIndex: number;
}

// ---------- Move table builders ----------

function buildTwistMoveTable(): Uint16Array {
  const table = new Uint16Array(TWIST_COUNT * PHASE1_MOVE_COUNT);
  for (let twist = 0; twist < TWIST_COUNT; twist += 1) {
    const co = decodeTwist(twist);
    for (let move = 0; move < PHASE1_MOVE_COUNT; move += 1) {
      const definition = MOVE_DEFS[move]!;
      const next = new Array<number>(8);
      for (let i = 0; i < 8; i += 1) {
        next[i] = (co[definition.cp[i]!]! + definition.co[i]!) % 3;
      }
      table[twist * PHASE1_MOVE_COUNT + move] = encodeTwist(next);
    }
  }
  return table;
}

function buildFlipMoveTable(): Uint16Array {
  const table = new Uint16Array(FLIP_COUNT * PHASE1_MOVE_COUNT);
  for (let flip = 0; flip < FLIP_COUNT; flip += 1) {
    const eo = decodeFlip(flip);
    for (let move = 0; move < PHASE1_MOVE_COUNT; move += 1) {
      const definition = MOVE_DEFS[move]!;
      const next = new Array<number>(12);
      for (let i = 0; i < 12; i += 1) {
        next[i] = (eo[definition.ep[i]!]! + definition.eo[i]!) % 2;
      }
      table[flip * PHASE1_MOVE_COUNT + move] = encodeFlip(next);
    }
  }
  return table;
}

function buildSliceMoveTable(): Uint16Array {
  const table = new Uint16Array(SLICE_COUNT * PHASE1_MOVE_COUNT);
  for (let slice = 0; slice < SLICE_COUNT; slice += 1) {
    const positions = decodeSlicePositions(slice);
    // Representative arrangement: slice pieces 8–11 in the selected positions,
    // the other edges 0–7 in the remaining positions in order.
    const ep = new Array<number>(12);
    let slicePiece = 8;
    let otherPiece = 0;
    for (let position = 0; position < 12; position += 1) {
      if (positions.includes(position)) {
        ep[position] = slicePiece;
        slicePiece += 1;
      } else {
        ep[position] = otherPiece;
        otherPiece += 1;
      }
    }
    for (let move = 0; move < PHASE1_MOVE_COUNT; move += 1) {
      const definition = MOVE_DEFS[move]!;
      const next = new Array<number>(12);
      for (let i = 0; i < 12; i += 1) {
        next[i] = ep[definition.ep[i]!]!;
      }
      const movedPositions: number[] = [];
      for (let i = 0; i < 12; i += 1) {
        if (next[i]! >= 8) {
          movedPositions.push(i);
        }
      }
      table[slice * PHASE1_MOVE_COUNT + move] = sliceIndexFromPositions(movedPositions);
    }
  }
  return table;
}

function buildCornerPermutationMoveTable(): Uint16Array {
  const table = new Uint16Array(PERMUTATION_COUNT * PHASE2_MOVE_COUNT);
  for (let permutation = 0; permutation < PERMUTATION_COUNT; permutation += 1) {
    const cp = decodePermutation(permutation, 8);
    for (let move = 0; move < PHASE2_MOVE_COUNT; move += 1) {
      const definition = MOVE_DEFS[PHASE2_MOVE_INDICES[move]!]!;
      const next = new Array<number>(8);
      for (let i = 0; i < 8; i += 1) {
        next[i] = cp[definition.cp[i]!]!;
      }
      table[permutation * PHASE2_MOVE_COUNT + move] = encodePermutation(next);
    }
  }
  return table;
}

function buildEdgePermutationMoveTable(): Uint16Array {
  const table = new Uint16Array(PERMUTATION_COUNT * PHASE2_MOVE_COUNT);
  for (let permutation = 0; permutation < PERMUTATION_COUNT; permutation += 1) {
    const udEdges = decodePermutation(permutation, 8);
    const ep = [...udEdges, 8, 9, 10, 11];
    for (let move = 0; move < PHASE2_MOVE_COUNT; move += 1) {
      const definition = MOVE_DEFS[PHASE2_MOVE_INDICES[move]!]!;
      const next = new Array<number>(8);
      for (let i = 0; i < 8; i += 1) {
        next[i] = ep[definition.ep[i]!]!;
      }
      table[permutation * PHASE2_MOVE_COUNT + move] = encodePermutation(next);
    }
  }
  return table;
}

function buildSlicePermutationMoveTable(): Uint8Array {
  const table = new Uint8Array(SLICE_PERMUTATION_COUNT * PHASE2_MOVE_COUNT);
  for (let permutation = 0; permutation < SLICE_PERMUTATION_COUNT; permutation += 1) {
    const sliceEdges = decodePermutation(permutation, 4).map((piece) => piece + 8);
    const ep = [0, 1, 2, 3, 4, 5, 6, 7, ...sliceEdges];
    for (let move = 0; move < PHASE2_MOVE_COUNT; move += 1) {
      const definition = MOVE_DEFS[PHASE2_MOVE_INDICES[move]!]!;
      const next = new Array<number>(4);
      for (let i = 0; i < 4; i += 1) {
        next[i] = ep[definition.ep[8 + i]!]! - 8;
      }
      table[permutation * PHASE2_MOVE_COUNT + move] = encodePermutation(next);
    }
  }
  return table;
}

// ---------- Pruning table builders ----------

const UNVISITED = 255;

function buildTwistSlicePruning(twistMove: Uint16Array, sliceMove: Uint16Array): Uint8Array {
  const size = TWIST_COUNT * SLICE_COUNT;
  const distances = new Uint8Array(size).fill(UNVISITED);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  const start = SOLVED_SLICE_INDEX;
  distances[start] = 0;
  queue[tail++] = start;

  while (head < tail) {
    const current = queue[head++]!;
    const nextDistance = distances[current]! + 1;
    const twist = (current / SLICE_COUNT) | 0;
    const slice = current - twist * SLICE_COUNT;
    const twistBase = twist * PHASE1_MOVE_COUNT;
    const sliceBase = slice * PHASE1_MOVE_COUNT;
    for (let move = 0; move < PHASE1_MOVE_COUNT; move += 1) {
      const next = twistMove[twistBase + move]! * SLICE_COUNT + sliceMove[sliceBase + move]!;
      if (distances[next] === UNVISITED) {
        distances[next] = nextDistance;
        queue[tail++] = next;
      }
    }
  }
  return distances;
}

function buildFlipSlicePruning(flipMove: Uint16Array, sliceMove: Uint16Array): Uint8Array {
  const size = FLIP_COUNT * SLICE_COUNT;
  const distances = new Uint8Array(size).fill(UNVISITED);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  const start = SOLVED_SLICE_INDEX;
  distances[start] = 0;
  queue[tail++] = start;

  while (head < tail) {
    const current = queue[head++]!;
    const nextDistance = distances[current]! + 1;
    const flip = (current / SLICE_COUNT) | 0;
    const slice = current - flip * SLICE_COUNT;
    const flipBase = flip * PHASE1_MOVE_COUNT;
    const sliceBase = slice * PHASE1_MOVE_COUNT;
    for (let move = 0; move < PHASE1_MOVE_COUNT; move += 1) {
      const next = flipMove[flipBase + move]! * SLICE_COUNT + sliceMove[sliceBase + move]!;
      if (distances[next] === UNVISITED) {
        distances[next] = nextDistance;
        queue[tail++] = next;
      }
    }
  }
  return distances;
}

function buildCornerSlicePruning(
  cornerPermutationMove: Uint16Array,
  slicePermutationMove: Uint8Array,
): Uint8Array {
  const size = PERMUTATION_COUNT * SLICE_PERMUTATION_COUNT;
  const distances = new Uint8Array(size).fill(UNVISITED);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  distances[0] = 0;
  queue[tail++] = 0;

  while (head < tail) {
    const current = queue[head++]!;
    const nextDistance = distances[current]! + 1;
    const corner = (current / SLICE_PERMUTATION_COUNT) | 0;
    const slice = current - corner * SLICE_PERMUTATION_COUNT;
    const cornerBase = corner * PHASE2_MOVE_COUNT;
    const sliceBase = slice * PHASE2_MOVE_COUNT;
    for (let move = 0; move < PHASE2_MOVE_COUNT; move += 1) {
      const next =
        cornerPermutationMove[cornerBase + move]! * SLICE_PERMUTATION_COUNT +
        slicePermutationMove[sliceBase + move]!;
      if (distances[next] === UNVISITED) {
        distances[next] = nextDistance;
        queue[tail++] = next;
      }
    }
  }
  return distances;
}

function buildEdgeSlicePruning(
  edgePermutationMove: Uint16Array,
  slicePermutationMove: Uint8Array,
): Uint8Array {
  const size = PERMUTATION_COUNT * SLICE_PERMUTATION_COUNT;
  const distances = new Uint8Array(size).fill(UNVISITED);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  distances[0] = 0;
  queue[tail++] = 0;

  while (head < tail) {
    const current = queue[head++]!;
    const nextDistance = distances[current]! + 1;
    const edge = (current / SLICE_PERMUTATION_COUNT) | 0;
    const slice = current - edge * SLICE_PERMUTATION_COUNT;
    const edgeBase = edge * PHASE2_MOVE_COUNT;
    const sliceBase = slice * PHASE2_MOVE_COUNT;
    for (let move = 0; move < PHASE2_MOVE_COUNT; move += 1) {
      const next =
        edgePermutationMove[edgeBase + move]! * SLICE_PERMUTATION_COUNT +
        slicePermutationMove[sliceBase + move]!;
      if (distances[next] === UNVISITED) {
        distances[next] = nextDistance;
        queue[tail++] = next;
      }
    }
  }
  return distances;
}

// ---------- Public table access (cached) ----------

export function yieldToMain(): Promise<void> {
  // setImmediate (Node) and MessageChannel (Chromium/Electron) give a fast
  // macrotask yield without the 1–4 ms timer clamp of setTimeout.
  const immediate = (globalThis as { setImmediate?: (callback: () => void) => unknown })
    .setImmediate;
  if (typeof immediate === 'function') {
    return new Promise((resolve) => {
      immediate(resolve);
    });
  }
  if (typeof MessageChannel === 'function') {
    return new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        resolve();
      };
      channel.port2.postMessage(null);
    });
  }
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function buildAllTablesSync(): SolverTables {
  const twistMove = buildTwistMoveTable();
  const flipMove = buildFlipMoveTable();
  const sliceMove = buildSliceMoveTable();
  const cornerPermutationMove = buildCornerPermutationMoveTable();
  const edgePermutationMove = buildEdgePermutationMoveTable();
  const slicePermutationMove = buildSlicePermutationMoveTable();

  return {
    twistMove,
    flipMove,
    sliceMove,
    cornerPermutationMove,
    edgePermutationMove,
    slicePermutationMove,
    twistSlicePrune: buildTwistSlicePruning(twistMove, sliceMove),
    flipSlicePrune: buildFlipSlicePruning(flipMove, sliceMove),
    cornerSlicePrune: buildCornerSlicePruning(cornerPermutationMove, slicePermutationMove),
    edgeSlicePrune: buildEdgeSlicePruning(edgePermutationMove, slicePermutationMove),
    solvedSliceIndex: SOLVED_SLICE_INDEX,
  };
}

async function buildAllTablesAsync(): Promise<SolverTables> {
  // Yield between table builds so a first call from the UI does not freeze the
  // event loop for the whole build.
  await yieldToMain();
  const twistMove = buildTwistMoveTable();
  await yieldToMain();
  const flipMove = buildFlipMoveTable();
  await yieldToMain();
  const sliceMove = buildSliceMoveTable();
  await yieldToMain();
  const cornerPermutationMove = buildCornerPermutationMoveTable();
  await yieldToMain();
  const edgePermutationMove = buildEdgePermutationMoveTable();
  const slicePermutationMove = buildSlicePermutationMoveTable();
  await yieldToMain();
  const twistSlicePrune = buildTwistSlicePruning(twistMove, sliceMove);
  await yieldToMain();
  const flipSlicePrune = buildFlipSlicePruning(flipMove, sliceMove);
  await yieldToMain();
  const cornerSlicePrune = buildCornerSlicePruning(cornerPermutationMove, slicePermutationMove);
  await yieldToMain();
  const edgeSlicePrune = buildEdgeSlicePruning(edgePermutationMove, slicePermutationMove);

  return {
    twistMove,
    flipMove,
    sliceMove,
    cornerPermutationMove,
    edgePermutationMove,
    slicePermutationMove,
    twistSlicePrune,
    flipSlicePrune,
    cornerSlicePrune,
    edgeSlicePrune,
    solvedSliceIndex: SOLVED_SLICE_INDEX,
  };
}

let cachedTables: SolverTables | null = null;
let pendingBuild: Promise<SolverTables> | null = null;

/** Returns the shared solver tables, building them on first use. */
export function getSolverTables(): SolverTables {
  if (!cachedTables) {
    cachedTables = buildAllTablesSync();
  }
  return cachedTables;
}

/** Async variant that yields between table builds on first use. */
export async function getSolverTablesAsync(): Promise<SolverTables> {
  if (cachedTables) {
    return cachedTables;
  }
  if (!pendingBuild) {
    pendingBuild = buildAllTablesAsync().then(
      (tables) => {
        cachedTables = tables;
        pendingBuild = null;
        return tables;
      },
      (error: unknown) => {
        pendingBuild = null;
        throw error;
      },
    );
  }
  return pendingBuild;
}

/** True after the tables have been built once in this process. */
export function areSolverTablesReady(): boolean {
  return cachedTables !== null;
}
