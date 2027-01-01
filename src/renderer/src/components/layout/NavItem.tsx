import { canAccessRoute } from '../../navigation/access';
import type { AccountAccess } from '../../navigation/accountAccess';
import { hashForRoute, type AppRoute } from '../../navigation/routes';
import { Icon } from '../icons/Icon';

interface NavItemProps {
  route: AppRoute;
  active: boolean;
  access: AccountAccess;
}

/** One sidebar navigation entry with active and restricted states. */
export function NavItem({ route, active, access }: NavItemProps) {
  const restricted = !canAccessRoute(route.access, access);
  const className = ['nav-item', active ? 'is-active' : '', restricted ? 'is-restricted' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <a
      className={className}
      href={hashForRoute(route.id)}
      aria-current={active ? 'page' : undefined}
      aria-label={restricted ? `${route.label} — administrator only` : route.label}
      title={restricted ? `${route.label} — administrator only` : route.label}
    >
      <span className="nav-item__icon">
        <Icon name={route.icon} size={18} />
      </span>
      <span className="nav-item__label">{route.label}</span>
      {restricted && (
        <span className="nav-item__badge" aria-hidden="true">
          <Icon name="lock" size={10} />
          <span>Restricted</span>
        </span>
      )}
    </a>
  );
}
