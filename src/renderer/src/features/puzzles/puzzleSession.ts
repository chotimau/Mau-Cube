import {
  areCubesEqual,
  deserializeCube,
  isSolved,
  serializeCube,
  type CubeState,
  type Move,
} from '../../../../engine';
import type {
  PredefinedPuzzle,
  PuzzleProgress,
  PuzzleProgressDraft,
} from '../../../../shared/puzzles';

/**
 * One active solving session for a predefined puzzle.
 *
 * The catalogue entry stays the authoritative original. The session tracks the
 * user's current cube state, move history and completion; it never writes back
 * to the puzzle definition.
 */
export interface PuzzleSession {
  puzzle: PredefinedPuzzle;
  original: CubeState;
  current: CubeState;
  /** Moves made from the original configuration, in order. */
  moves: Move[];
  completed: boolean;
  /** True when the session started from saved user progress. */
  restored: boolean;
}

export function createPuzzleSession(
  puzzle: PredefinedPuzzle,
  saved: PuzzleProgress | null = null,
): PuzzleSession {
  const original = deserializeCube(puzzle.facelets);
  if (saved && saved.puzzleId === puzzle.id) {
    let current = original;
    try {
      current = deserializeCube(saved.currentFacelets);
    } catch {
      current = original;
    }
    return {
      puzzle,
      original,
      current,
      moves: [...saved.moves],
      completed: saved.completed,
      restored: true,
    };
  }
  return {
    puzzle,
    original,
    current: original,
    moves: [],
    completed: false,
    restored: false,
  };
}

/** Records one committed face turn and updates the completion status. */
export function appendPuzzleMove(
  session: PuzzleSession,
  nextState: CubeState,
  move: Move,
): PuzzleSession {
  return {
    ...session,
    current: nextState,
    moves: [...session.moves, move],
    completed: isSolved(nextState),
    restored: false,
  };
}

/** Updates the current state without recording a move (for example a scene sync). */
export function updatePuzzleCurrent(session: PuzzleSession, nextState: CubeState): PuzzleSession {
  if (areCubesEqual(session.current, nextState)) {
    return session;
  }
  return {
    ...session,
    current: nextState,
    completed: isSolved(nextState),
    restored: false,
  };
}

/** Returns to the exact original puzzle and clears the session history. */
export function resetPuzzleSession(session: PuzzleSession): PuzzleSession {
  return {
    ...session,
    current: session.original,
    moves: [],
    completed: false,
    restored: false,
  };
}

/** True when the user has made at least one move in this session. */
export function hasPuzzleMoves(session: PuzzleSession): boolean {
  return session.moves.length > 0;
}

/** A puzzle session is unfinished when moves exist and the cube is not solved. */
export function isPuzzleUnfinished(session: PuzzleSession): boolean {
  return session.moves.length > 0 && !session.completed;
}

/** Progress payload for the desktop service. The original puzzle is not included. */
export function progressDraftFromSession(session: PuzzleSession): PuzzleProgressDraft {
  return {
    puzzleId: session.puzzle.id,
    currentFacelets: serializeCube(session.current),
    moves: [...session.moves],
  };
}

export function savedProgressFromSession(session: PuzzleSession): PuzzleProgress {
  return {
    ...progressDraftFromSession(session),
    completed: session.completed,
    updatedAt: new Date().toISOString(),
  };
}
