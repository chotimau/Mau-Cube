import { routesInGroup } from '../../navigation/routes';
import type { ActiveRouteId } from '../../hooks/useHashRoute';
import type { AppStatus } from '../../hooks/useAppStatus';
import type { AccountAccess } from '../../navigation/accountAccess';
import { CubeMark } from '../brand/CubeMark';
import { NavItem } from './NavItem';

interface SidebarProps {
  activeRouteId: ActiveRouteId;
  status: AppStatus;
  access: AccountAccess | null;
}

function statusLine(status: AppStatus): { tone: 'ok' | 'idle' | 'warn'; text: string } {
  if (status.status === 'ready') {
    const storage = status.database.ready ? 'Local storage ready' : 'Local storage unavailable';
    return {
      tone: status.database.ready ? 'ok' : 'warn',
      text: `v${status.appInfo.version} · ${storage}`,
    };
  }
  if (status.status === 'loading') {
    return { tone: 'idle', text: 'Checking application status…' };
  }
  return { tone: 'warn', text: 'Desktop status unavailable' };
}

/** Persistent sidebar: brand, main navigation, Admin entry and status. */
export function Sidebar({ activeRouteId, status, access }: SidebarProps) {
  const primaryRoutes = routesInGroup('primary');
  const adminRoutes = routesInGroup('administration');
  const summary = statusLine(status);
  const currentAccess: AccountAccess = access ?? 'guest';

  return (
    <aside className="sidebar">
      <a className="brand" href="#/" aria-label="Mau Cube — Home">
        <CubeMark />
        <span className="brand__text">
          <span className="brand__name">Mau Cube</span>
          <span className="brand__tag">Puzzle workspace</span>
        </span>
      </a>

      <nav className="sidebar__nav" aria-label="Main navigation">
        <ul className="nav-list">
          {primaryRoutes.map((route) => (
            <li key={route.id}>
              <NavItem route={route} active={route.id === activeRouteId} access={currentAccess} />
            </li>
          ))}
        </ul>

        <h2 className="nav-section-label">Administration</h2>
        <ul className="nav-list nav-list--admin" aria-label="Administration">
          {adminRoutes.map((route) => (
            <li key={route.id}>
              <NavItem route={route} active={route.id === activeRouteId} access={currentAccess} />
            </li>
          ))}
        </ul>
      </nav>

      <div className="sidebar__footer">
        <div className="app-status" title={summary.text}>
          <span className={`app-status__dot app-status__dot--${summary.tone}`} aria-hidden="true" />
          <span className="app-status__text" role="status">
            {summary.text}
          </span>
        </div>
      </div>
    </aside>
  );
}
