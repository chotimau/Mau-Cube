/**
 * Account access levels defined by the Master Specification (Section 9).
 * Phase 2 has no account system, so every session is a guest.
 * Phase 7 will provide the real access level from the desktop process.
 */
export type AccountAccess = 'guest' | 'registered' | 'administrator';

/**
 * Placeholder access level for Phase 2. The interface has no way to change it.
 * Do not add a client-side switch: permission checks must come from the
 * desktop process once accounts exist in Phase 7.
 */
export const PHASE_2_ACCESS: AccountAccess = 'guest';
