import type { DatabaseManager } from '../database';
import type { AppInfo, AppPlatform, DatabaseStatus } from '../shared/api';

/** Map a Node.js platform string to the platform values exposed to the frontend. */
export function toAppPlatform(platform: string): AppPlatform {
  if (platform === 'win32' || platform === 'linux' || platform === 'darwin') {
    return platform;
  }
  return 'other';
}

export function buildAppInfo(name: string, version: string, platform: string): AppInfo {
  return {
    name,
    version,
    platform: toAppPlatform(platform),
  };
}

export function getDatabaseStatus(database: DatabaseManager): DatabaseStatus {
  if (!database.isOpen) {
    return { ready: false, schemaVersion: 0 };
  }
  try {
    return { ready: true, schemaVersion: database.getSchemaVersion() };
  } catch {
    // A status check must never crash the application.
    return { ready: false, schemaVersion: 0 };
  }
}
