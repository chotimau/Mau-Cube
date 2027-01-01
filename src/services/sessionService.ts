import type { AccountAccess } from '../shared/access';

export interface SessionAccessContext {
  isPackaged: boolean;
  env: Record<string, string | undefined>;
}

/**
 * Resolves the current session access level in the desktop process.
 *
 * Phase 5 has no account system yet (accounts belong to Phase 7), so a normal
 * session is a guest. For development checks and screenshots, an unpackaged
 * build can set MAU_CUBE_DEV_ACCESS=registered (or administrator / guest).
 * Packaged builds always ignore this variable.
 */
export function resolveSessionAccess({ isPackaged, env }: SessionAccessContext): AccountAccess {
  if (!isPackaged) {
    const devAccess = env.MAU_CUBE_DEV_ACCESS;
    if (devAccess === 'guest' || devAccess === 'registered' || devAccess === 'administrator') {
      return devAccess;
    }
  }
  return 'guest';
}
