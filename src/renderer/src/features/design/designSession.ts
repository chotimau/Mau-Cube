import { areCubesEqual, serializeCube, type CubeState } from '../../../../engine';
import type { DesignDraft } from '../../../../shared/designs';
import { stickersFromFacelets } from './designDraft';

/**
 * One active solving session for a completed design.
 *
 * The saved design (or editor draft) stays the authoritative original. The
 * session tracks the current cube state and never writes moves back to it.
 */
export interface SolveSession {
  designId: number | null;
  name: string;
  /** Original configuration the session started from. */
  originalFacelets: string;
  original: CubeState;
  current: CubeState;
}

export type EditWhileSolvingChoice = 'original' | 'current';

export function createSolveSession(draft: DesignDraft, cube: CubeState): SolveSession {
  return {
    designId: draft.designId,
    name: draft.name,
    originalFacelets: serializeCube(cube),
    original: cube,
    current: cube,
  };
}

/** True after the user turned any face during this solving session. */
export function hasSessionMoves(session: SolveSession): boolean {
  return !areCubesEqual(session.original, session.current);
}

export function updateSessionState(session: SolveSession, state: CubeState): SolveSession {
  if (areCubesEqual(session.current, state)) {
    return session;
  }
  return { ...session, current: state };
}

export function resetSession(session: SolveSession): SolveSession {
  return { ...session, current: session.original };
}

/**
 * Resolves the confirmation shown when editing during an active session.
 *
 * - `original`: discard the session moves and edit the original design.
 * - `current`: use the current cube state as the new design configuration.
 *
 * In both cases the caller closes the session, so the solving history and the
 * old original configuration are discarded. The saved-design id is kept, so
 * saving updates the same library entry instead of creating a duplicate.
 */
export function resolveSessionEdit(
  draft: DesignDraft,
  session: SolveSession,
  choice: EditWhileSolvingChoice,
): DesignDraft {
  const facelets = choice === 'current' ? serializeCube(session.current) : session.originalFacelets;
  return {
    ...draft,
    stickers: stickersFromFacelets(facelets),
    designId: session.designId,
    name: session.name,
  };
}
