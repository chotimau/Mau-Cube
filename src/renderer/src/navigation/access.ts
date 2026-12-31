import type { AccountAccess } from './accountAccess';
import type { RouteAccess } from './routes';

/**
 * Describes whether the current account may use a route.
 * This is interface metadata only. It is not an enforcement point.
 */
export function canAccessRoute(required: RouteAccess, access: AccountAccess): boolean {
  return required === 'everyone' || access === 'administrator';
}
