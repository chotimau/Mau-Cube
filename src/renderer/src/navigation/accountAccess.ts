/**
 * Account access levels defined by the Master Specification (Section 9).
 * The real level comes from the desktop process through the preload bridge.
 * Phase 5 has no account system yet, so the desktop process reports guest
 * unless a development build sets MAU_CUBE_DEV_ACCESS.
 */
export type { AccountAccess } from '../../../shared/access';
export { canUseRegisteredFeatures } from '../../../shared/access';
export const DEFAULT_SESSION_ACCESS = 'guest' as const;
