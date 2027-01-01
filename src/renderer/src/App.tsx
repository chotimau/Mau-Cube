import { AppShell } from './components/layout/AppShell';
import { useAppStatus } from './hooks/useAppStatus';
import { useHashRoute, type ActiveRouteId } from './hooks/useHashRoute';
import { useSessionAccess } from './hooks/useSessionAccess';
import type { AccountAccess } from './navigation/accountAccess';
import { AdminPage } from './pages/AdminPage';
import { DesignPage } from './pages/DesignPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PuzzlesPage } from './pages/PuzzlesPage';
import { ScramblePage } from './pages/ScramblePage';

function renderRoute(routeId: ActiveRouteId, access: AccountAccess | null) {
  switch (routeId) {
    case 'home':
      return <HomePage />;
    case 'design':
      return <DesignPage access={access} />;
    case 'puzzles':
      return <PuzzlesPage access={access} />;
    case 'scramble':
      return <ScramblePage access={access} />;
    case 'admin':
      return <AdminPage />;
    case 'not-found':
      return <NotFoundPage />;
  }
}

/** Mau Cube application shell: persistent sidebar and the active page. */
export function App() {
  const routeId = useHashRoute();
  const status = useAppStatus();
  const access = useSessionAccess();

  return (
    <AppShell activeRouteId={routeId} status={status} access={access}>
      {renderRoute(routeId, access)}
    </AppShell>
  );
}
