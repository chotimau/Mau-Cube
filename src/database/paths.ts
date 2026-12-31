import path from 'node:path';

export const DATABASE_FILE_NAME = 'mau-cube.db';

/**
 * Resolve the database file location inside the Electron userData directory.
 * Windows: %APPDATA%/Mau Cube/mau-cube.db
 * Linux:   ~/.config/Mau Cube/mau-cube.db
 */
export function resolveDatabasePath(userDataDirectory: string): string {
  return path.join(userDataDirectory, DATABASE_FILE_NAME);
}
