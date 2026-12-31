/**
 * Navigation definitions for Mau Cube.
 *
 * Routes are plain data. The app uses a hash router so navigation works both in
 * the Vite dev server and when the packaged app loads index.html from disk.
 * Access metadata describes who may use a route. Phase 2 only uses it to show
 * the restricted state. Real permission checks arrive with accounts in Phase 7
 * and must run in the desktop process, not only in this interface.
 */

export type RouteId = 'home' | 'design' | 'puzzles' | 'scramble' | 'admin';

export type RouteGroup = 'primary' | 'administration';

export type RouteAccess = 'everyone' | 'administrator';

export type RouteIconName = 'home' | 'design' | 'puzzles' | 'scramble' | 'admin';

export interface AppRoute {
  id: RouteId;
  /** Hash path, always starting with a slash. */
  path: string;
  label: string;
  description: string;
  group: RouteGroup;
  access: RouteAccess;
  icon: RouteIconName;
  /** Planned development phase for sections that are not built yet. */
  plannedPhase?: string;
}

export const ROUTES: readonly AppRoute[] = [
  {
    id: 'home',
    path: '/',
    label: 'Home',
    description: 'Choose how to start a cube session.',
    group: 'primary',
    access: 'everyone',
    icon: 'home',
  },
  {
    id: 'design',
    path: '/design',
    label: 'Own Design',
    description: 'Create a cube from your own colours.',
    group: 'primary',
    access: 'everyone',
    icon: 'design',
    plannedPhase: 'Phase 5',
  },
  {
    id: 'puzzles',
    path: '/puzzles',
    label: 'Puzzles',
    description: 'Pick a curated scramble and solve it at your own pace.',
    group: 'primary',
    access: 'everyone',
    icon: 'puzzles',
    plannedPhase: 'Phase 6',
  },
  {
    id: 'scramble',
    path: '/scramble',
    label: 'Random Scramble',
    description: 'Generate a fresh random scramble whenever you want one.',
    group: 'primary',
    access: 'everyone',
    icon: 'scramble',
    plannedPhase: 'Phase 6',
  },
  {
    id: 'admin',
    path: '/admin',
    label: 'Admin',
    description: 'Local accounts and application data management.',
    group: 'administration',
    access: 'administrator',
    icon: 'admin',
    plannedPhase: 'Phase 7',
  },
];

export const HOME_ROUTE: AppRoute = ROUTES[0]!;

export function getRoute(id: RouteId): AppRoute {
  const route = ROUTES.find((candidate) => candidate.id === id);
  if (!route) {
    throw new Error(`Unknown route: ${id}`);
  }
  return route;
}

/** Returns the href value (for example `#/design`) for a route id. */
export function hashForRoute(id: RouteId): string {
  return `#${getRoute(id).path}`;
}

function normalizePath(raw: string): string {
  let path = raw.trim();
  if (path === '' || path === '#') {
    return '/';
  }
  if (!path.startsWith('/')) {
    path = `/${path}`;
  }
  if (path.length > 1 && path.endsWith('/')) {
    path = path.slice(0, -1);
  }
  return path;
}

/** Resolves a `window.location.hash` value to a route, or undefined when unknown. */
export function resolveHash(hash: string): AppRoute | undefined {
  const withoutHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const path = normalizePath(withoutHash);
  return ROUTES.find((route) => route.path === path);
}

export function routesInGroup(group: RouteGroup): AppRoute[] {
  return ROUTES.filter((route) => route.group === group);
}
