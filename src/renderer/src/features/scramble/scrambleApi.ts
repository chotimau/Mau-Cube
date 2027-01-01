import type { CreateSavedScrambleInput, UpdateSavedScrambleInput } from '../../../../shared/api';
import type { SavedScramble, ScrambleLibrary, ScrambleResult } from '../../../../shared/scrambles';

function unavailable<T>(): ScrambleResult<T> {
  return {
    ok: false,
    error: {
      code: 'STORAGE_UNAVAILABLE',
      message: 'Local storage is not available. Your scrambles cannot be saved right now.',
    },
  };
}

async function call<T>(
  request: () => Promise<ScrambleResult<T>> | undefined,
): Promise<ScrambleResult<T>> {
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

export function listSavedScrambles(): Promise<ScrambleResult<ScrambleLibrary>> {
  return call(() => window.mauCube?.listSavedScrambles());
}

export function createSavedScramble(
  input: CreateSavedScrambleInput,
): Promise<ScrambleResult<SavedScramble>> {
  return call(() => window.mauCube?.createSavedScramble(input));
}

export function updateSavedScramble(
  id: number,
  input: UpdateSavedScrambleInput,
): Promise<ScrambleResult<SavedScramble>> {
  return call(() => window.mauCube?.updateSavedScramble(id, input));
}

export function deleteSavedScramble(id: number): Promise<ScrambleResult<{ id: number }>> {
  return call(() => window.mauCube?.deleteSavedScramble(id));
}
