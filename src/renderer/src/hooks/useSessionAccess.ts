import { useEffect, useState } from 'react';

import type { AccountAccess } from '../../../shared/access';
import { fetchSessionAccess } from '../features/design/designApi';

/**
 * Reads the session access level from the desktop process.
 * Returns null while loading. Without a bridge the session is a guest session.
 */
export function useSessionAccess(): AccountAccess | null {
  const [access, setAccess] = useState<AccountAccess | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchSessionAccess().then((value) => {
      if (!cancelled) {
        setAccess(value);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return access;
}
