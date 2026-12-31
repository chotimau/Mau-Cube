import { describe, expect, it } from 'vitest';

import {
  ALL_MOVES,
  applyAlgorithm,
  applyMoves,
  areCubesEqual,
  cloneCube,
  createSolvedCube,
  formatMoves,
  isSolved,
  parseMoves,
  serializeCube,
  type CubeState,
  type Move,
} from '../src/engine';
import {
  DEFAULT_SOLVER_OPTIONS,
  areSolverTablesReady,
  getSolverTables,
  solveCube,
  solveCubeAsync,
  type SolveResult,
  type SolverOptions,
} from '../src/solver';

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomScramble(seed: number, length: number): Move[] {
  const random = mulberry32(seed);
  const moves: Move[] = [];
  let previousFace = '';
  while (moves.length < length) {
    const move = ALL_MOVES[Math.floor(random() * ALL_MOVES.length)]!;
    if (move[0] === previousFace) {
      continue;
    }
    moves.push(move);
    previousFace = move[0]!;
  }
  return moves;
}

function scrambled(seed: number, length: number): CubeState {
  return applyMoves(createSolvedCube(), randomScramble(seed, length));
}

function snapshot(cube: CubeState): string {
  return serializeCube(cube);
}

function expectValidSolution(cube: CubeState, result: SolveResult): void {
  expect(result.found).toBe(true);
  if (!result.found) {
    return;
  }
  expect(result.solution.length).toBe(result.moveCount);
  expect(result.notation).toBe(formatMoves(result.solution));
  expect(parseMoves(result.notation)).toEqual(result.solution);
  expect(result.solution.every((move) => ALL_MOVES.includes(move))).toBe(true);
  expect(result.durationMs).toBeGreaterThanOrEqual(0);
  expect(result.stats.stopReason).not.toBe('none');

  const check = applyMoves(cloneCube(cube), result.solution);
  expect(isSolved(check)).toBe(true);
}

describe('Kociemba solver', () => {
  it('shares cached solver tables between calls', () => {
    const first = getSolverTables();
    expect(areSolverTablesReady()).toBe(true);
    expect(getSolverTables()).toBe(first);
    expect(first.solvedSliceIndex).toBeGreaterThanOrEqual(0);
    expect(first.twistSlicePrune[first.solvedSliceIndex]).toBe(0);
  }, 30_000);

  it('handles an already-solved cube', () => {
    const cube = createSolvedCube();
    const before = snapshot(cube);
    const result = solveCube(cube);
    expect(result.found).toBe(true);
    expect(result.solution).toEqual([]);
    expect(result.notation).toBe('');
    expect(result.moveCount).toBe(0);
    expect(result.stats.stopReason).toBe('already-solved');
    expect(result.stats.nodesVisited).toBe(0);
    expect(snapshot(cube)).toBe(before);
  });

  it('solves every single face turn, inverse and double move', () => {
    for (const move of ALL_MOVES) {
      const cube = applyAlgorithm(createSolvedCube(), move);
      const before = snapshot(cube);
      const result = solveCube(cube);
      expectValidSolution(cube, result);
      expect(result.found && result.moveCount).toBe(1);
      expect(snapshot(cube)).toBe(before);
    }
  });

  it('solves short scrambles with all move kinds', () => {
    const scrambles = [
      "R U R' U'",
      'F2 B2 U2 D2 L2 R2',
      "R2 U' D F2 L' B",
      "B' L2 D' F U2 R",
      'U D L R F B',
      "L' F2 R2 B' D2 U",
    ];
    for (const notation of scrambles) {
      const cube = applyAlgorithm(createSolvedCube(), notation);
      const before = snapshot(cube);
      const result = solveCube(cube);
      expectValidSolution(cube, result);
      expect(result.found && result.moveCount).toBeGreaterThan(0);
      expect(result.found && result.moveCount).toBeLessThanOrEqual(14);
      expect(snapshot(cube)).toBe(before);
    }
  });

  it('solves longer random scrambles and leaves the input unchanged', () => {
    for (const [seed, length] of [
      [11, 15],
      [29, 20],
      [47, 25],
      [83, 30],
    ] as const) {
      const cube = scrambled(seed, length);
      const before = snapshot(cube);
      const copy = cloneCube(cube);
      const result = solveCube(cube);
      expectValidSolution(cube, result);
      expect(result.found && result.moveCount).toBeGreaterThan(0);
      expect(result.stats.nodesVisited).toBeGreaterThan(0);
      expect(result.stats.candidatesEvaluated).toBeGreaterThanOrEqual(1);
      expect(snapshot(cube)).toBe(before);
      expect(areCubesEqual(cube, copy)).toBe(true);
    }
  });

  it('solves the superflip', () => {
    const cube = applyAlgorithm(
      createSolvedCube(),
      "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2",
    );
    const result = solveCube(cube);
    expectValidSolution(cube, result);
  });

  it('returns the same solution for repeated deterministic calls', () => {
    const cube = scrambled(101, 20);
    const options: SolverOptions = { deterministic: true, maxSolutions: 4 };
    const first = solveCube(cube, options);
    const second = solveCube(cube, options);
    expectValidSolution(cube, first);
    expect(first.found && second.found).toBe(true);
    if (first.found && second.found) {
      expect(second.notation).toBe(first.notation);
      expect(second.solution).toEqual(first.solution);
      expect(second.stats.nodesVisited).toBe(first.stats.nodesVisited);
      expect(second.stats.stopReason).toBe(first.stats.stopReason);
      expect(first.stats.timeLimitMs).toBeNull();
    }
    expect(DEFAULT_SOLVER_OPTIONS.deterministic).toBe(false);
  });

  it('solves asynchronously and matches the deterministic synchronous result', async () => {
    const cube = scrambled(211, 20);
    const before = snapshot(cube);
    const options: SolverOptions = { deterministic: true, maxSolutions: 4 };
    const syncResult = solveCube(cube, options);
    const asyncResult = await solveCubeAsync(cube, options);
    expectValidSolution(cube, asyncResult);
    expect(syncResult.found && asyncResult.found).toBe(true);
    if (syncResult.found && asyncResult.found) {
      expect(asyncResult.solution).toEqual(syncResult.solution);
    }
    expect(snapshot(cube)).toBe(before);
  });

  it('handles a solved cube asynchronously', async () => {
    const cube = createSolvedCube();
    const result = await solveCubeAsync(cube);
    expect(result.found).toBe(true);
    expect(result.moveCount).toBe(0);
    expect(result.stats.stopReason).toBe('already-solved');
  });

  it('rejects invalid cubes with specific validation issues', () => {
    const cases: [CubeState, string][] = [
      [{ ...createSolvedCube(), co: [1, 0, 0, 0, 0, 0, 0, 0] }, 'IMPOSSIBLE_CORNER_ORIENTATION'],
      [
        { ...createSolvedCube(), eo: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
        'IMPOSSIBLE_EDGE_ORIENTATION',
      ],
      [{ ...createSolvedCube(), cp: [1, 0, 2, 3, 4, 5, 6, 7] }, 'INVALID_PERMUTATION_PARITY'],
      [
        { ...createSolvedCube(), ep: [1, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
        'INVALID_PERMUTATION_PARITY',
      ],
      [{ ...createSolvedCube(), cp: [0, 0, 0, 0, 0, 0, 0, 0] }, 'INVALID_STATE'],
    ];
    for (const [cube, expectedCode] of cases) {
      const before = snapshot(cube);
      const result = solveCube(cube);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.error.code).toBe('INVALID_CUBE');
        expect(result.error.issues?.map((issue) => issue.code)).toContain(expectedCode);
        expect(result.error.message.length).toBeGreaterThan(0);
      }
      expect(result.solution).toEqual([]);
      expect(result.notation).toBe('');
      expect(result.moveCount).toBe(0);
      expect(snapshot(cube)).toBe(before);
    }
  });

  it('rejects invalid options with INVALID_OPTIONS', () => {
    const cube = scrambled(7, 5);
    const invalidOptions: unknown[] = [
      null,
      { timeLimitMs: -1 },
      { timeLimitMs: Number.NaN },
      { timeLimitMs: -Infinity },
      { timeLimitMs: '100' },
      { maxPhase1Depth: -1 },
      { maxPhase1Depth: 21 },
      { maxPhase1Depth: 1.5 },
      { maxPhase2Depth: -1 },
      { maxPhase2Depth: 25 },
      { maxSolutions: 0 },
      { maxSolutions: 1.5 },
      { deterministic: 'yes' },
      { signal: {} },
    ];
    for (const options of invalidOptions) {
      const result = solveCube(cube, options as SolverOptions);
      expect(result.found).toBe(false);
      expect(result.found ? '' : result.error.code).toBe('INVALID_OPTIONS');
      expect(result.found ? '' : result.error.message.length).toBeGreaterThan(0);
    }
  });

  it('reports a structured failure when the time limit is zero', () => {
    const cube = applyAlgorithm(createSolvedCube(), 'R U');
    const result = solveCube(cube, { timeLimitMs: 0 });
    expect(result.found).toBe(false);
    if (!result.found) {
      expect(result.error.code).toBe('NO_SOLUTION_FOUND');
      expect(result.error.message).toContain('time limit');
      expect(result.stats.stopReason).toBe('time-limit');
      expect(result.stats.timeLimitMs).toBe(0);
      expect(result.stats.nodesVisited).toBe(0);
    }
  });

  it('respects phase-1 and phase-2 depth limits', () => {
    const phase1Cube = applyAlgorithm(createSolvedCube(), 'R U');
    const phase1Result = solveCube(phase1Cube, { maxPhase1Depth: 0 });
    expect(phase1Result.found).toBe(false);
    if (!phase1Result.found) {
      expect(phase1Result.error.code).toBe('NO_SOLUTION_FOUND');
      expect(phase1Result.stats.stopReason).toBe('depth-limit');
      expect(phase1Result.stats.maxPhase1Depth).toBe(0);
      expect(phase1Result.stats.candidatesEvaluated).toBe(0);
    }

    // R2 is already in the phase-2 subgroup, so phase 1 at depth 0 cannot
    // finish it and phase 2 needs one move.
    const phase2Cube = applyAlgorithm(createSolvedCube(), 'R2');
    const phase2Result = solveCube(phase2Cube, { maxPhase1Depth: 0, maxPhase2Depth: 0 });
    expect(phase2Result.found).toBe(false);
    if (!phase2Result.found) {
      expect(phase2Result.error.code).toBe('NO_SOLUTION_FOUND');
      expect(phase2Result.stats.stopReason).toBe('depth-limit');
      expect(phase2Result.stats.candidatesEvaluated).toBe(0);
    }
  });

  it('respects the candidate limit', () => {
    const cube = scrambled(313, 18);
    const result = solveCube(cube, {
      deterministic: true,
      maxSolutions: 1,
      maxPhase1Depth: 10,
    });
    expectValidSolution(cube, result);
    expect(result.stats.maxSolutions).toBe(1);
    expect(result.stats.candidatesEvaluated).toBeLessThanOrEqual(1);
  });

  it('cancels a pre-aborted request', async () => {
    const cube = applyAlgorithm(createSolvedCube(), "R U R' U'");
    const controller = new AbortController();
    controller.abort();
    const syncResult = solveCube(cube, { signal: controller.signal });
    expect(syncResult.found).toBe(false);
    if (!syncResult.found) {
      expect(syncResult.error.code).toBe('CANCELLED');
      expect(syncResult.stats.stopReason).toBe('cancelled');
    }
    const asyncResult = await solveCubeAsync(cube, { signal: controller.signal });
    expect(asyncResult.found).toBe(false);
    if (!asyncResult.found) {
      expect(asyncResult.error.code).toBe('CANCELLED');
      expect(asyncResult.stats.stopReason).toBe('cancelled');
    }
  });

  it('cancels an asynchronous search while it is running', async () => {
    const cube = scrambled(401, 25);
    const controller = new AbortController();
    const promise = solveCubeAsync(cube, {
      deterministic: true,
      maxPhase1Depth: 12,
      maxPhase2Depth: 18,
      maxSolutions: Infinity,
      signal: controller.signal,
    });
    setTimeout(() => controller.abort(), 10);
    const result = await promise;
    expect(result.found).toBe(false);
    if (!result.found) {
      expect(result.error.code).toBe('CANCELLED');
      expect(result.stats.stopReason).toBe('cancelled');
    }
  });
});
