import type { ReactNode } from 'react';

import type { ActiveRouteId } from '../../hooks/useHashRoute';
import type { AppStatus } from '../../hooks/useAppStatus';
import type { AccountAccess } from '../../navigation/accountAccess';
import { Sidebar } from './Sidebar';

interface AppShellProps {
  activeRouteId: ActiveRouteId;
  status: AppStatus;
  access: AccountAccess | null;
  children: ReactNode;
}

/** Main application frame: persistent sidebar on the left, scrolling content on the right. */
export function AppShell({ activeRouteId, status, access, children }: AppShellProps) {
  return (
    <div className="app-shell">
      <Sidebar activeRouteId={activeRouteId} status={status} access={access} />
      <main className="app-main" id="main-content">
        <div className="page">{children}</div>
      </main>
    </div>
  );
}
