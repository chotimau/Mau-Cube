/**
 * Public solver API.
 *
 * `solveCube` runs synchronously; `solveCubeAsync` runs the same search and
 * yields to the event loop between search slices. Both validate the cube,
 * never change the input state, verify every solution on a clone of the input
 * and return a structured result.
 */

import {
  applyMoves,
  cloneCube,
  formatMoves,
  isSolved,
  validateCubeState,
  type CubeState,
} from '../engine';
import { searchSolution, type RawSearchResult } from './search';
import { getSolverTables, getSolverTablesAsync, yieldToMain } from './tables';
import type {
  NormalisedSolverOptions,
  SearchStats,
  SearchStopReason,
  SolveFailure,
  SolveResult,
  SolverOptions,
} from './types';

/** Default options. See `SolverOptions` for their meaning. */
export const DEFAULT_SOLVER_OPTIONS = {
  timeLimitMs: 1500,
  maxPhase1Depth: 12,
  maxPhase2Depth: 18,
  maxSolutions: 8,
  deterministic: false,
} as const;

const MAX_CONFIGURED_DEPTH = 20;

type OptionResult = { ok: true; options: NormalisedSolverOptions } | { ok: false; message: string };

function invalidOption(message: string): OptionResult {
  return { ok: false, message };
}

/** Checks and fills in solver options. */
export function normaliseSolverOptions(options: SolverOptions = {}): OptionResult {
  if (options === null || typeof options !== 'object') {
    return invalidOption('Solver options must be an object.');
  }
  const deterministic = options.deterministic ?? DEFAULT_SOLVER_OPTIONS.deterministic;
  if (typeof deterministic !== 'boolean') {
    return invalidOption('"deterministic" must be true or false.');
  }

  const timeLimitMs = deterministic
    ? Infinity
    : (options.timeLimitMs ?? DEFAULT_SOLVER_OPTIONS.timeLimitMs);
  if (
    typeof timeLimitMs !== 'number' ||
    Number.isNaN(timeLimitMs) ||
    timeLimitMs < 0 ||
    timeLimitMs === -Infinity
  ) {
    return invalidOption('"timeLimitMs" must be a non-negative number, or Infinity for no limit.');
  }

  const maxPhase1Depth = options.maxPhase1Depth ?? DEFAULT_SOLVER_OPTIONS.maxPhase1Depth;
  if (
    typeof maxPhase1Depth !== 'number' ||
    !Number.isInteger(maxPhase1Depth) ||
    maxPhase1Depth < 0 ||
    maxPhase1Depth > MAX_CONFIGURED_DEPTH
  ) {
    return invalidOption(
      `"maxPhase1Depth" must be a whole number from 0 to ${MAX_CONFIGURED_DEPTH}.`,
    );
  }

  const maxPhase2Depth = options.maxPhase2Depth ?? DEFAULT_SOLVER_OPTIONS.maxPhase2Depth;
  if (
    typeof maxPhase2Depth !== 'number' ||
    !Number.isInteger(maxPhase2Depth) ||
    maxPhase2Depth < 0 ||
    maxPhase2Depth > MAX_CONFIGURED_DEPTH
  ) {
    return invalidOption(
      `"maxPhase2Depth" must be a whole number from 0 to ${MAX_CONFIGURED_DEPTH}.`,
    );
  }

  const maxSolutions = options.maxSolutions ?? DEFAULT_SOLVER_OPTIONS.maxSolutions;
  if (
    typeof maxSolutions !== 'number' ||
    (maxSolutions !== Infinity && (!Number.isInteger(maxSolutions) || maxSolutions < 1))
  ) {
    return invalidOption('"maxSolutions" must be a positive whole number, or Infinity for all.');
  }

  const signal = options.signal;
  if (
    signal !== undefined &&
    (signal === null ||
      typeof signal !== 'object' ||
      typeof (signal as AbortSignal).aborted !== 'boolean')
  ) {
    return invalidOption('"signal" must be an AbortSignal.');
  }

  return {
    ok: true,
    options: { timeLimitMs, maxPhase1Depth, maxPhase2Depth, maxSolutions, deterministic, signal },
  };
}

function emptyStats(options: NormalisedSolverOptions, stopReason: SearchStopReason): SearchStats {
  return {
    nodesVisited: 0,
    candidatesEvaluated: 0,
    phase1Depth: 0,
    phase2Depth: 0,
    stopReason,
    timeLimitMs: options.timeLimitMs === Infinity ? null : options.timeLimitMs,
    maxPhase1Depth: options.maxPhase1Depth,
    maxPhase2Depth: options.maxPhase2Depth,
    maxSolutions: options.maxSolutions,
  };
}

function fallbackOptions(): NormalisedSolverOptions {
  return {
    timeLimitMs: DEFAULT_SOLVER_OPTIONS.timeLimitMs,
    maxPhase1Depth: DEFAULT_SOLVER_OPTIONS.maxPhase1Depth,
    maxPhase2Depth: DEFAULT_SOLVER_OPTIONS.maxPhase2Depth,
    maxSolutions: DEFAULT_SOLVER_OPTIONS.maxSolutions,
    deterministic: DEFAULT_SOLVER_OPTIONS.deterministic,
  };
}

function failure(
  durationMs: number,
  stats: SearchStats,
  error: SolveFailure['error'],
): SolveFailure {
  return {
    found: false,
    solution: [],
    notation: '',
    moveCount: 0,
    durationMs,
    stats,
    error,
  };
}

function now(): number {
  return performance.now();
}

/** Runs validation, solved check and option checks shared by both entry points. */
type Preparation =
  | { ok: true; options: NormalisedSolverOptions; cube: CubeState; solved: boolean }
  | { ok: false; result: SolveResult };

function prepare(
  cube: CubeState,
  options: SolverOptions | undefined,
  started: number,
): Preparation {
  const normalised = normaliseSolverOptions(options);
  if (!normalised.ok) {
    return {
      ok: false,
      result: failure(now() - started, emptyStats(fallbackOptions(), 'none'), {
        code: 'INVALID_OPTIONS',
        message: normalised.message,
      }),
    };
  }
  const normalisedOptions = normalised.options;
  const validation = validateCubeState(cube);
  if (!validation.valid || !validation.cube) {
    return {
      ok: false,
      result: failure(now() - started, emptyStats(normalisedOptions, 'none'), {
        code: 'INVALID_CUBE',
        message: "The cube is not a physically possible Rubik's Cube configuration.",
        issues: validation.issues,
      }),
    };
  }
  const validatedCube = validation.cube;
  if (isSolved(validatedCube)) {
    return {
      ok: false,
      result: {
        found: true,
        solution: [],
        notation: '',
        moveCount: 0,
        durationMs: now() - started,
        stats: emptyStats(normalisedOptions, 'already-solved'),
      },
    };
  }
  if (normalisedOptions.signal?.aborted) {
    return {
      ok: false,
      result: failure(now() - started, emptyStats(normalisedOptions, 'cancelled'), {
        code: 'CANCELLED',
        message: 'The solver was cancelled before it started.',
      }),
    };
  }
  return { ok: true, options: normalisedOptions, cube: validatedCube, solved: false };
}

/** Verifies the raw search result on a clone and builds the public result. */
function complete(cube: CubeState, raw: RawSearchResult, started: number): SolveResult {
  const durationMs = now() - started;
  if (!raw.found) {
    return failure(durationMs, raw.stats, {
      code: raw.error?.code ?? 'NO_SOLUTION_FOUND',
      message: raw.error?.message ?? 'No solution was found within the configured limits.',
    });
  }
  const check = applyMoves(cloneCube(cube), raw.solution);
  if (!isSolved(check)) {
    return failure(durationMs, raw.stats, {
      code: 'INTERNAL_VERIFICATION_FAILED',
      message: `The solver returned a sequence that does not solve the cube: "${formatMoves(raw.solution)}".`,
    });
  }
  return {
    found: true,
    solution: raw.solution,
    notation: formatMoves(raw.solution),
    moveCount: raw.solution.length,
    durationMs,
    stats: raw.stats,
  };
}

/**
 * Solves a cube synchronously. The first call also builds the shared solver
 * tables (about 6 MB, kept for the rest of the process).
 */
export function solveCube(cube: CubeState, options?: SolverOptions): SolveResult {
  const started = now();
  const preparation = prepare(cube, options, started);
  if (!preparation.ok) {
    return preparation.result;
  }
  const tables = getSolverTables();
  const generator = searchSolution(preparation.cube, tables, preparation.options);
  let step = generator.next();
  while (!step.done) {
    step = generator.next();
  }
  return complete(preparation.cube, step.value, started);
}

/**
 * Solves a cube asynchronously. The search yields to the event loop about
 * every 8 ms, and the first call builds the tables with yields between steps.
 */
export async function solveCubeAsync(
  cube: CubeState,
  options?: SolverOptions,
): Promise<SolveResult> {
  const started = now();
  const preparation = prepare(cube, options, started);
  if (!preparation.ok) {
    return preparation.result;
  }
  const tables = await getSolverTablesAsync();
  if (preparation.options.signal?.aborted) {
    return failure(now() - started, emptyStats(preparation.options, 'cancelled'), {
      code: 'CANCELLED',
      message: 'The solver was cancelled before the search started.',
    });
  }
  const generator = searchSolution(preparation.cube, tables, preparation.options);
  let step = generator.next();
  while (!step.done) {
    await yieldToMain();
    step = generator.next();
  }
  return complete(preparation.cube, step.value, started);
}
