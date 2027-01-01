/**
 * Small navigation guard for in-app hash changes.
 *
 * A mounted page can ask to confirm before navigation (for example an
 * unfinished puzzle). The guard returns false to keep the current page; the
 * page is then responsible for asking the user and requesting navigation
 * again once it is safe.
 */
export type NavigationGuard = (nextHash: string) => boolean;

let activeGuard: NavigationGuard | null = null;

export function setNavigationGuard(guard: NavigationGuard | null): void {
  activeGuard = guard;
}

/** Returns false when the current page wants to stop this navigation. */
export function allowNavigation(nextHash: string): boolean {
  return activeGuard ? activeGuard(nextHash) : true;
}
