import { useEffect, useState } from 'react';

import type { AppInfo, DatabaseStatus } from '../../../shared/api';

export type AppStatus =
  | { status: 'loading' }
  | { status: 'ready'; appInfo: AppInfo; database: DatabaseStatus }
  | { status: 'unavailable' };

/**
 * Reads application and database status through the Phase 1 desktop bridge.
 * When the bridge is missing (for example in a plain browser or a test), the
 * status becomes "unavailable" instead of throwing.
 */
export function useAppStatus(): AppStatus {
  const [state, setState] = useState<AppStatus>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        const bridge = window.mauCube;
        if (!bridge) {
          if (!cancelled) {
            setState({ status: 'unavailable' });
          }
          return;
        }
        const [appInfo, database] = await Promise.all([
          bridge.getAppInfo(),
          bridge.getDatabaseStatus(),
        ]);
        if (!cancelled) {
          setState({ status: 'ready', appInfo, database });
        }
      } catch {
        if (!cancelled) {
          setState({ status: 'unavailable' });
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
