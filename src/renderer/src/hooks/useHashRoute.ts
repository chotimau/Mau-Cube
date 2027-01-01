import { useEffect, useRef, useState } from 'react';

import { allowNavigation } from '../navigation/navigationGuard';
import { resolveHash, type RouteId } from '../navigation/routes';

export type ActiveRouteId = RouteId | 'not-found';

function readActiveRoute(): ActiveRouteId {
  return resolveHash(window.location.hash)?.id ?? 'not-found';
}

/** Keeps React in sync with the hash-based route. */
export function useHashRoute(): ActiveRouteId {
  const [routeId, setRouteId] = useState<ActiveRouteId>(readActiveRoute);
  const currentHashRef = useRef(window.location.hash);

  useEffect(() => {
    const handleHashChange = (): void => {
      const nextHash = window.location.hash;
      if (!allowNavigation(nextHash)) {
        // Keep the current page. The page shows its own confirmation first.
        const { pathname, search } = window.location;
        window.history.replaceState(null, '', `${pathname}${search}${currentHashRef.current}`);
        return;
      }
      currentHashRef.current = nextHash;
      setRouteId(readActiveRoute());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  return routeId;
}
