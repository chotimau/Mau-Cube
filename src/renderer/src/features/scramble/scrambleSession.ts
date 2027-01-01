import {
  areCubesEqual,
  deserializeCube,
  isSolved,
  type CubeState,
  type Move,
} from '../../../../engine';
import type { GeneratedScramble } from '../../../../scramble';
import type { SavedScramble } from '../../../../shared/scrambles';

/**
 * Active Random Scramble session.
 *
 * `original` is the immutable configuration for this session: the generated
 * scramble, or the exact saved configuration when a saved scramble is opened.
 * Manual moves only change `current` and append to `moves`; they never change
 * the original or any saved scramble.
 */
export interface ScrambleSession {
  readonly original: CubeState;
  readonly current: CubeState;
  readonly originalFacelets: string;
  readonly notation: string;
  readonly moves: readonly Move[];
  readonly savedId: number | null;
  readonly savedName: string | null;
}

export function createScrambleSession(generated: GeneratedScramble): ScrambleSession {
  const original = deserializeCube(generated.facelets);
  return {
    original,
    current: original,
    originalFacelets: generated.facelets,
    notation: generated.notation,
    moves: [],
    savedId: null,
    savedName: null,
  };
}

export function openSavedScramble(saved: SavedScramble): ScrambleSession {
  const original = deserializeCube(saved.facelets);
  return {
    original,
    current: original,
    originalFacelets: saved.facelets,
    notation: saved.scramble,
    moves: [],
    savedId: saved.id,
    savedName: saved.name,
  };
}

export function appendScrambleMove(
  session: ScrambleSession,
  next: CubeState,
  move: Move,
): ScrambleSession {
  return { ...session, current: next, moves: [...session.moves, move] };
}

export function updateScrambleState(session: ScrambleSession, next: CubeState): ScrambleSession {
  return areCubesEqual(session.current, next) ? session : { ...session, current: next };
}

export function resetScrambleSession(session: ScrambleSession): ScrambleSession {
  return { ...session, current: session.original, moves: [] };
}

export function isScrambleModified(session: ScrambleSession): boolean {
  return session.moves.length > 0 || !areCubesEqual(session.original, session.current);
}

export function isScrambleSolved(session: ScrambleSession): boolean {
  return isSolved(session.current);
}
