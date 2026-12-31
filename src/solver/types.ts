import type { CubeValidationIssue, Move } from '../engine';

/** Options that control solver quality and computation limits. */
export interface SolverOptions {
  /**
   * Wall-clock budget for the search in milliseconds. Default 1500.
   * Use Infinity (or deterministic: true) to remove the time limit.
   */
  timeLimitMs?: number;
  /** Maximum number of moves in phase 1. Default 12. */
  maxPhase1Depth?: number;
  /** Maximum number of moves in phase 2. Default 18. */
  maxPhase2Depth?: number;
  /** Maximum phase-1 solutions to evaluate. Default 8; use Infinity for all. */
  maxSolutions?: number;
  /**
   * When true, the search ignores the wall-clock limit and relies only on
   * maxPhase1Depth, maxPhase2Depth and maxSolutions. Repeated calls with the
   * same cube then return the same solution.
   */
  deterministic?: boolean;
  /** Optional cancellation signal. */
  signal?: AbortSignal;
}

export interface NormalisedSolverOptions {
  timeLimitMs: number;
  maxPhase1Depth: number;
  maxPhase2Depth: number;
  maxSolutions: number;
  deterministic: boolean;
  signal?: AbortSignal;
}

export type SearchStopReason =
  | 'already-solved'
  | 'complete'
  | 'depth-limit'
  | 'solution-limit'
  | 'time-limit'
  | 'cancelled'
  | 'none';

export interface SearchStats {
  /** Number of search nodes visited, in phase 1 and phase 2 together. */
  nodesVisited: number;
  /** Number of phase-1 completions for which a phase-2 search ran. */
  candidatesEvaluated: number;
  /** Moves in the phase-1 part of the returned solution (0 when none). */
  phase1Depth: number;
  /** Moves in the phase-2 part of the returned solution (0 when none). */
  phase2Depth: number;
  stopReason: SearchStopReason;
  /** Applied time limit in ms, or null when there was no time limit. */
  timeLimitMs: number | null;
  maxPhase1Depth: number;
  maxPhase2Depth: number;
  maxSolutions: number;
}

export type SolveErrorCode =
  | 'INVALID_CUBE'
  | 'INVALID_OPTIONS'
  | 'NO_SOLUTION_FOUND'
  | 'CANCELLED'
  | 'INTERNAL_VERIFICATION_FAILED';

export interface SolveError {
  code: SolveErrorCode;
  message: string;
  issues?: CubeValidationIssue[];
}

export interface SolveSuccess {
  found: true;
  /** Solution moves in half-turn metric (HTM) order. Empty for a solved cube. */
  solution: Move[];
  /** Standard notation, for example "R U R' U'". Empty for a solved cube. */
  notation: string;
  /** Number of moves in `solution` (HTM: every face turn counts as one). */
  moveCount: number;
  /** Total call duration in milliseconds, including first-time table setup. */
  durationMs: number;
  stats: SearchStats;
}

export interface SolveFailure {
  found: false;
  solution: [];
  notation: '';
  moveCount: 0;
  durationMs: number;
  stats: SearchStats;
  error: SolveError;
}

export type SolveResult = SolveSuccess | SolveFailure;
