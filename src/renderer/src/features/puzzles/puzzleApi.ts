import type { PuzzleProgress, PuzzleProgressDraft, PuzzleResult } from '../../../../shared/puzzles';

function unavailable<T>(): PuzzleResult<T> {
  return {
    ok: false,
    error: {
      code: 'STORAGE_UNAVAILABLE',
      message: 'Local storage is not available. Your puzzle progress cannot be saved right now.',
    },
  };
}

async function call<T>(
  request: () => Promise<PuzzleResult<T>> | undefined,
): Promise<PuzzleResult<T>> {
  try {
    const pending = request();
    if (!pending) {
      return unavailable();
    }
    return await pending;
  } catch {
    return unavailable();
  }
}

export function listPuzzleProgress(): Promise<PuzzleResult<PuzzleProgress[]>> {
  return call(() => window.mauCube?.listPuzzleProgress());
}

export function savePuzzleProgress(
  draft: PuzzleProgressDraft,
): Promise<PuzzleResult<PuzzleProgress>> {
  return call(() => window.mauCube?.savePuzzleProgress(draft));
}

export function clearPuzzleProgress(puzzleId: string): Promise<PuzzleResult<{ cleared: boolean }>> {
  return call(() => window.mauCube?.clearPuzzleProgress(puzzleId));
}
