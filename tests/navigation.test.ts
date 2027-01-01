import { describe, expect, it } from 'vitest';

import { canAccessRoute } from '../src/renderer/src/navigation/access';
import {
  DEFAULT_SESSION_ACCESS,
  canUseRegisteredFeatures,
} from '../src/renderer/src/navigation/accountAccess';
import {
  HOME_ROUTE,
  ROUTES,
  getRoute,
  hashForRoute,
  resolveHash,
  routesInGroup,
} from '../src/renderer/src/navigation/routes';

describe('route definitions', () => {
  it('defines unique ids and paths', () => {
    expect(new Set(ROUTES.map((route) => route.id)).size).toBe(ROUTES.length);
    expect(new Set(ROUTES.map((route) => route.path)).size).toBe(ROUTES.length);
  });

  it('has Home, Own Design, Puzzles and Random Scramble as primary sections', () => {
    expect(routesInGroup('primary').map((route) => route.label)).toEqual([
      'Home',
      'Own Design',
      'Puzzles',
      'Random Scramble',
    ]);
  });

  it('keeps Admin in a separate administration group with administrator access', () => {
    const adminRoutes = routesInGroup('administration');
    expect(adminRoutes.map((route) => route.id)).toEqual(['admin']);
    expect(adminRoutes[0]?.access).toBe('administrator');
    expect(adminRoutes[0]?.plannedPhase).toBe('Phase 7');
  });

  it('gives every route a label and an icon', () => {
    for (const route of ROUTES) {
      expect(route.label.length).toBeGreaterThan(0);
      expect(route.icon.length).toBeGreaterThan(0);
    }
  });
});

describe('hash helpers', () => {
  it('builds hash hrefs from route ids', () => {
    expect(hashForRoute('home')).toBe('#/');
    expect(hashForRoute('design')).toBe('#/design');
    expect(hashForRoute('puzzles')).toBe('#/puzzles');
    expect(hashForRoute('scramble')).toBe('#/scramble');
    expect(hashForRoute('admin')).toBe('#/admin');
  });

  it('resolves empty, home and section hashes', () => {
    expect(resolveHash('')).toBe(HOME_ROUTE);
    expect(resolveHash('#')).toBe(HOME_ROUTE);
    expect(resolveHash('#/')).toBe(HOME_ROUTE);
    expect(resolveHash('#/design')?.id).toBe('design');
    expect(resolveHash('#/puzzles')?.id).toBe('puzzles');
    expect(resolveHash('#/scramble')?.id).toBe('scramble');
    expect(resolveHash('#/admin')?.id).toBe('admin');
  });

  it('tolerates a missing leading slash and a trailing slash', () => {
    expect(resolveHash('#puzzles')?.id).toBe('puzzles');
    expect(resolveHash('#/puzzles/')?.id).toBe('puzzles');
  });

  it('returns undefined for unknown routes', () => {
    expect(resolveHash('#/missing')).toBeUndefined();
    expect(resolveHash('#/design/extra')).toBeUndefined();
  });

  it('throws for an unknown route id', () => {
    expect(() => getRoute('missing' as never)).toThrowError(/Unknown route/);
  });
});

describe('route access metadata', () => {
  it('lets guests use every primary route', () => {
    for (const route of routesInGroup('primary')) {
      expect(canAccessRoute(route.access, 'guest')).toBe(true);
    }
  });

  it('restricts the Admin route to administrators', () => {
    const adminRoute = getRoute('admin');
    expect(canAccessRoute(adminRoute.access, 'guest')).toBe(false);
    expect(canAccessRoute(adminRoute.access, 'registered')).toBe(false);
    expect(canAccessRoute(adminRoute.access, 'administrator')).toBe(true);
  });

  it('uses guest access by default, so Admin is restricted', () => {
    expect(DEFAULT_SESSION_ACCESS).toBe('guest');
    expect(canAccessRoute(getRoute('admin').access, DEFAULT_SESSION_ACCESS)).toBe(false);
    expect(canUseRegisteredFeatures(DEFAULT_SESSION_ACCESS)).toBe(false);
    expect(canUseRegisteredFeatures('registered')).toBe(true);
  });
});
