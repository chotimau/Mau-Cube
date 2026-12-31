/**
 * Kociemba two-phase search.
 *
 * Phase 1 searches with all 18 face turns until the cube reaches the phase-1
 * subgroup: all corner and edge orientations solved and all four E-slice edges
 * in the middle slice.
 *
 * For each phase-1 solution, phase 2 searches with the 10 phase-2 moves
 * (U, D quarter/half turns and R2, L2, F2, B2) using only phase-2 coordinates
 * (corner permutation, U/D edge permutation, E-slice permutation).
 *
 * The search is an IDA* over the phase-1 depth, and an IDA* over the
 * phase-2 depth inside each candidate. It is written as a generator so the
 * synchronous and asynchronous drivers can share it. The generator checks the
 * abort signal and time limit every 1024 nodes and yields to the driver about
 * every 8 ms, so a UI can stay responsive.
 */

import { ALL_MOVES, applyMove, type CubeState, type Move } from '../engine';
import {
  SLICE_COUNT,
  SLICE_PERMUTATION_COUNT,
  PHASE2_MOVE_COUNT,
  PHASE1_MOVE_COUNT,
  phase1Coordinates,
  phase2Coordinates,
} from './coordinates';
import { MOVE_FACE_INDEX, PHASE2_MOVES, PHASE2_MOVE_FACE_INDEX, type SolverTables } from './tables';
import type { NormalisedSolverOptions, SearchStats, SearchStopReason } from './types';

const NODE_CHECK_INTERVAL = 1024;
const YIELD_INTERVAL_MS = 8;

export interface RawSearchError {
  code: 'CANCELLED' | 'NO_SOLUTION_FOUND';
  message: string;
}

export interface RawSearchResult {
  found: boolean;
  solution: Move[];
  stats: SearchStats;
  error?: RawSearchError;
}

interface SearchContext {
  nodes: number;
  candidates: number;
  stopReason: SearchStopReason;
  deadline: number;
  signal?: AbortSignal;
  lastYield: number;
}

interface BestSolution {
  moves: Move[];
  total: number;
  phase1Depth: number;
  phase2Depth: number;
}

function stopReasonFor(ctx: SearchContext): SearchStopReason | null {
  if (ctx.signal?.aborted) {
    return 'cancelled';
  }
  if (Date.now() >= ctx.deadline) {
    return 'time-limit';
  }
  return null;
}

function moveIndicesToMoves(indices: readonly number[]): Move[] {
  return indices.map((index) => ALL_MOVES[index]!);
}

export function* searchSolution(
  cube: CubeState,
  tables: SolverTables,
  options: NormalisedSolverOptions,
): Generator<void, RawSearchResult, void> {
  const startTime = Date.now();
  const ctx: SearchContext = {
    nodes: 0,
    candidates: 0,
    stopReason: 'none',
    deadline: options.timeLimitMs === Infinity ? Infinity : startTime + options.timeLimitMs,
    signal: options.signal,
    lastYield: startTime,
  };
  const timeLimitMs = options.timeLimitMs === Infinity ? null : options.timeLimitMs;

  const makeStats = (best: BestSolution | null): SearchStats => ({
    nodesVisited: ctx.nodes,
    candidatesEvaluated: ctx.candidates,
    phase1Depth: best ? best.phase1Depth : 0,
    phase2Depth: best ? best.phase2Depth : 0,
    stopReason: ctx.stopReason,
    timeLimitMs,
    maxPhase1Depth: options.maxPhase1Depth,
    maxPhase2Depth: options.maxPhase2Depth,
    maxSolutions: options.maxSolutions,
  });

  const finish = (best: BestSolution | null): RawSearchResult => {
    if (best) {
      return { found: true, solution: best.moves, stats: makeStats(best) };
    }
    if (ctx.stopReason === 'cancelled') {
      return {
        found: false,
        solution: [],
        stats: makeStats(null),
        error: {
          code: 'CANCELLED',
          message: 'The solver was cancelled before it found a solution.',
        },
      };
    }
    let message: string;
    switch (ctx.stopReason) {
      case 'time-limit':
        message =
          timeLimitMs === null
            ? 'No solution was found within the configured limits.'
            : `No solution was found within the time limit of ${timeLimitMs} ms.`;
        break;
      case 'depth-limit':
        message = `No solution was found within the phase-1 depth limit of ${options.maxPhase1Depth}.`;
        break;
      case 'solution-limit':
        message = `No solution was found within the first ${options.maxSolutions} phase-1 candidate solutions.`;
        break;
      default:
        message = 'No solution was found within the configured limits.';
    }
    return {
      found: false,
      solution: [],
      stats: makeStats(null),
      error: { code: 'NO_SOLUTION_FOUND', message },
    };
  };

  const preStop = stopReasonFor(ctx);
  if (preStop) {
    ctx.stopReason = preStop;
    return finish(null);
  }

  const initial = phase1Coordinates(cube);
  const initialHeuristic = Math.max(
    tables.twistSlicePrune[initial.twist * SLICE_COUNT + initial.slice]!,
    tables.flipSlicePrune[initial.flip * SLICE_COUNT + initial.slice]!,
  );
  if (initialHeuristic > options.maxPhase1Depth) {
    ctx.stopReason = 'depth-limit';
    return finish(null);
  }

  const p1Path: number[] = [];
  const p2Path: number[] = [];
  let currentDepth = 0;
  let best: BestSolution | null = null;
  // Read through a function so TypeScript does not treat `best` as always
  // null in the outer driver (it is assigned inside the nested generators).
  const getBest = (): BestSolution | null => best;
  let p2Result: number[] | null = null;

  const checkChunk = function* (): Generator<void, void, void> {
    ctx.nodes += 1;
    if ((ctx.nodes & (NODE_CHECK_INTERVAL - 1)) !== 0) {
      return;
    }
    const stop = stopReasonFor(ctx);
    if (stop) {
      ctx.stopReason = stop;
      return;
    }
    const now = Date.now();
    if (now - ctx.lastYield >= YIELD_INTERVAL_MS) {
      ctx.lastYield = now;
      yield;
    }
  };

  const phase2Dfs = function* (
    remaining: number,
    cornerPermutation: number,
    edgePermutation: number,
    slicePermutation: number,
    prevFace: number,
  ): Generator<void, void, void> {
    const cornerIndex = cornerPermutation * SLICE_PERMUTATION_COUNT + slicePermutation;
    const edgeIndex = edgePermutation * SLICE_PERMUTATION_COUNT + slicePermutation;
    const h = Math.max(tables.cornerSlicePrune[cornerIndex]!, tables.edgeSlicePrune[edgeIndex]!);
    if (h > remaining) {
      return;
    }
    yield* checkChunk();
    if (ctx.stopReason !== 'none' || p2Result) {
      return;
    }
    if (remaining === 0) {
      if (cornerPermutation === 0 && edgePermutation === 0 && slicePermutation === 0) {
        p2Result = p2Path.slice();
      }
      return;
    }

    const cornerBase = cornerPermutation * PHASE2_MOVE_COUNT;
    const edgeBase = edgePermutation * PHASE2_MOVE_COUNT;
    const sliceBase = slicePermutation * PHASE2_MOVE_COUNT;

    for (let m = 0; m < PHASE2_MOVE_COUNT; m += 1) {
      if (ctx.stopReason !== 'none' || p2Result) {
        return;
      }
      const face = PHASE2_MOVE_FACE_INDEX[m]!;
      if (face === prevFace) {
        continue;
      }
      if ((prevFace ^ 1) === face && prevFace > face) {
        continue;
      }
      p2Path.push(m);
      yield* phase2Dfs(
        remaining - 1,
        tables.cornerPermutationMove[cornerBase + m]!,
        tables.edgePermutationMove[edgeBase + m]!,
        tables.slicePermutationMove[sliceBase + m]!,
        face,
      );
      p2Path.pop();
    }
  };

  const evaluateCandidate = function* (): Generator<void, void, void> {
    if (ctx.candidates >= options.maxSolutions) {
      ctx.stopReason = 'solution-limit';
      return;
    }
    let state = cube;
    for (const moveIndex of p1Path) {
      state = applyMove(state, ALL_MOVES[moveIndex]!);
    }
    const coordinates = phase2Coordinates(state);
    const cornerIndex =
      coordinates.cornerPermutation * SLICE_PERMUTATION_COUNT + coordinates.slicePermutation;
    const edgeIndex =
      coordinates.edgePermutation * SLICE_PERMUTATION_COUNT + coordinates.slicePermutation;
    const h2 = Math.max(tables.cornerSlicePrune[cornerIndex]!, tables.edgeSlicePrune[edgeIndex]!);
    const phase2Limit = Math.min(
      options.maxPhase2Depth,
      best ? best.total - currentDepth - 1 : options.maxPhase2Depth,
    );
    if (h2 > phase2Limit) {
      return;
    }
    ctx.candidates += 1;

    for (let depth2 = h2; depth2 <= phase2Limit; depth2 += 1) {
      p2Path.length = 0;
      p2Result = null;
      yield* phase2Dfs(
        depth2,
        coordinates.cornerPermutation,
        coordinates.edgePermutation,
        coordinates.slicePermutation,
        -1,
      );
      if (ctx.stopReason !== 'none') {
        return;
      }
      if (p2Result) {
        const phase1Moves = moveIndicesToMoves(p1Path);
        const phase2Moves = (p2Result as number[]).map((index) => PHASE2_MOVES[index]!);
        best = {
          moves: [...phase1Moves, ...phase2Moves],
          total: currentDepth + depth2,
          phase1Depth: currentDepth,
          phase2Depth: depth2,
        };
        if (best.total <= currentDepth) {
          ctx.stopReason = 'complete';
        }
        return;
      }
    }
  };

  const phase1Dfs = function* (
    remaining: number,
    twist: number,
    flip: number,
    slice: number,
    prevFace: number,
  ): Generator<void, void, void> {
    const h = Math.max(
      tables.twistSlicePrune[twist * SLICE_COUNT + slice]!,
      tables.flipSlicePrune[flip * SLICE_COUNT + slice]!,
    );
    if (h > remaining) {
      return;
    }
    yield* checkChunk();
    if (ctx.stopReason !== 'none') {
      return;
    }
    if (remaining === 0) {
      if (twist === 0 && flip === 0 && slice === tables.solvedSliceIndex) {
        yield* evaluateCandidate();
      }
      return;
    }

    const twistBase = twist * PHASE1_MOVE_COUNT;
    const flipBase = flip * PHASE1_MOVE_COUNT;
    const sliceBase = slice * PHASE1_MOVE_COUNT;

    for (let m = 0; m < PHASE1_MOVE_COUNT; m += 1) {
      if (ctx.stopReason !== 'none') {
        return;
      }
      const face = MOVE_FACE_INDEX[m]!;
      if (face === prevFace) {
        continue;
      }
      if ((prevFace ^ 1) === face && prevFace > face) {
        continue;
      }
      p1Path.push(m);
      yield* phase1Dfs(
        remaining - 1,
        tables.twistMove[twistBase + m]!,
        tables.flipMove[flipBase + m]!,
        tables.sliceMove[sliceBase + m]!,
        face,
      );
      p1Path.pop();
    }
  };

  for (let depth = initialHeuristic; depth <= options.maxPhase1Depth; depth += 1) {
    const stop = stopReasonFor(ctx);
    if (stop) {
      ctx.stopReason = stop;
      break;
    }
    const bestBefore = getBest();
    if (bestBefore && bestBefore.total <= depth) {
      ctx.stopReason = 'complete';
      break;
    }
    currentDepth = depth;
    p1Path.length = 0;
    yield* phase1Dfs(depth, initial.twist, initial.flip, initial.slice, -1);
    if (ctx.stopReason !== 'none') {
      break;
    }
    const bestAfter = getBest();
    if (bestAfter && bestAfter.total <= depth) {
      ctx.stopReason = 'complete';
      break;
    }
  }

  if (ctx.stopReason === 'none') {
    ctx.stopReason = 'depth-limit';
  }
  return finish(getBest());
}
