/** Account access levels defined by the Master Specification (Section 9). */
export type AccountAccess = 'guest' | 'registered' | 'administrator';

/** Registered-user features are available to registered users and administrators. */
export function canUseRegisteredFeatures(access: AccountAccess): boolean {
  return access === 'registered' || access === 'administrator';
}
