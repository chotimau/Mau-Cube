import type { AccountAccess } from '../../../../shared/access';
import type { CreateDesignInput, UpdateDesignInput } from '../../../../shared/api';
import type {
  DesignDraft,
  DesignLibrary,
  DesignResult,
  SavedDesign,
} from '../../../../shared/designs';

function unavailable<T>(): DesignResult<T> {
  return {
    ok: false,
    error: {
      code: 'STORAGE_UNAVAILABLE',
      message: 'Local storage is not available. Your designs cannot be saved right now.',
    },
  };
}

async function call<T>(
  request: () => Promise<DesignResult<T>> | undefined,
): Promise<DesignResult<T>> {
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

/** Reads the session access level from the desktop bridge. No bridge means guest. */
export async function fetchSessionAccess(): Promise<AccountAccess> {
  try {
    const bridge = window.mauCube;
    if (!bridge?.getSessionAccess) {
      return 'guest';
    }
    return await bridge.getSessionAccess();
  } catch {
    return 'guest';
  }
}

export function listDesigns(): Promise<DesignResult<DesignLibrary>> {
  return call(() => window.mauCube?.listDesigns());
}

export function createDesign(input: CreateDesignInput): Promise<DesignResult<SavedDesign>> {
  return call(() => window.mauCube?.createDesign(input));
}

export function updateDesign(
  id: number,
  input: UpdateDesignInput,
): Promise<DesignResult<SavedDesign>> {
  return call(() => window.mauCube?.updateDesign(id, input));
}

export function deleteDesign(id: number): Promise<DesignResult<{ id: number }>> {
  return call(() => window.mauCube?.deleteDesign(id));
}

export function getDesignProgress(): Promise<DesignResult<DesignDraft | null>> {
  return call(() => window.mauCube?.getDesignProgress());
}

export function saveDesignProgress(
  draft: DesignDraft,
): Promise<DesignResult<{ updatedAt: string }>> {
  return call(() => window.mauCube?.saveDesignProgress(draft));
}

export function clearDesignProgress(): Promise<DesignResult<{ cleared: true }>> {
  return call(() => window.mauCube?.clearDesignProgress());
}
