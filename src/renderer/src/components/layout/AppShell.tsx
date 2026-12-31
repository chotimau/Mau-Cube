import type { ReactNode } from 'react';

import type { ActiveRouteId } from '../../hooks/useHashRoute';
import type { AppStatus } from '../../hooks/useAppStatus';
import { Sidebar } from './Sidebar';

interface AppShellProps {
  activeRouteId: ActiveRouteId;
  status: AppStatus;
  children: ReactNode;
}

/** Main application frame: persistent sidebar on the left, scrolling content on the right. */
export function AppShell({ activeRouteId, status, children }: AppShellProps) {
  return (
    <div className="app-shell">
      <Sidebar activeRouteId={activeRouteId} status={status} />
      <main className="app-main" id="main-content">
        <div className="page">{children}</div>
      </main>
    </div>
  );
}
