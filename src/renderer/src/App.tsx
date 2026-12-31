import { useEffect, useState } from 'react';

import type { AppInfo, DatabaseStatus } from '../../shared/api';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; appInfo: AppInfo; database: DatabaseStatus }
  | { status: 'error'; message: string };

/**
 * Phase 1 foundation view. Proves that the React frontend renders and can talk
 * to the desktop process through the preload bridge. The real interface and
 * navigation are built in Phase 2.
 */
export function App() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        const bridge = window.mauCube;
        if (!bridge) {
          throw new Error('Desktop bridge is not available.');
        }
        const [appInfo, database] = await Promise.all([
          bridge.getAppInfo(),
          bridge.getDatabaseStatus(),
        ]);
        if (!cancelled) {
          setState({ status: 'ready', appInfo, database });
        }
      } catch (error) {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : 'Unknown error';
          setState({ status: 'error', message });
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="foundation">
      <h1>Mau Cube</h1>
      <p>Phase 1 foundation</p>

      {state.status === 'loading' && <p role="status">Checking desktop connection…</p>}

      {state.status === 'error' && (
        <p role="alert" className="error">
          Desktop connection failed: {state.message}
        </p>
      )}

      {state.status === 'ready' && (
        <dl className="status-list" aria-label="Application status">
          <dt>Application</dt>
          <dd>
            {state.appInfo.name} {state.appInfo.version}
          </dd>
          <dt>Platform</dt>
          <dd>{state.appInfo.platform}</dd>
          <dt>Desktop bridge</dt>
          <dd>Connected</dd>
          <dt>Local database</dt>
          <dd>
            {state.database.ready
              ? `Ready (schema version ${state.database.schemaVersion})`
              : 'Not available'}
          </dd>
        </dl>
      )}
    </main>
  );
}
