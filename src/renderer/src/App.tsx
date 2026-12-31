import { AppShell } from './components/layout/AppShell';
import { useAppStatus } from './hooks/useAppStatus';
import { useHashRoute, type ActiveRouteId } from './hooks/useHashRoute';
import { AdminPage } from './pages/AdminPage';
import { DesignPage } from './pages/DesignPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PuzzlesPage } from './pages/PuzzlesPage';
import { ScramblePage } from './pages/ScramblePage';

function renderRoute(routeId: ActiveRouteId) {
  switch (routeId) {
    case 'home':
      return <HomePage />;
    case 'design':
      return <DesignPage />;
    case 'puzzles':
      return <PuzzlesPage />;
    case 'scramble':
      return <ScramblePage />;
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

  return (
    <AppShell activeRouteId={routeId} status={status}>
      {renderRoute(routeId)}
    </AppShell>
  );
}
