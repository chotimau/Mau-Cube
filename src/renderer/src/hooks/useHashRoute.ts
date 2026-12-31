import { useEffect, useState } from 'react';

import { resolveHash, type RouteId } from '../navigation/routes';

export type ActiveRouteId = RouteId | 'not-found';

function readActiveRoute(): ActiveRouteId {
  return resolveHash(window.location.hash)?.id ?? 'not-found';
}

/** Keeps React in sync with the hash-based route. */
export function useHashRoute(): ActiveRouteId {
  const [routeId, setRouteId] = useState<ActiveRouteId>(readActiveRoute);

  useEffect(() => {
    const handleHashChange = (): void => {
      setRouteId(readActiveRoute());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  return routeId;
}
