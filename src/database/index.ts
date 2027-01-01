export { DatabaseConnection } from './connection';
export { DatabaseError, toDatabaseError, type DatabaseErrorCode } from './errors';
export { DatabaseManager } from './manager';
export { getSchemaVersion, MIGRATIONS, runMigrations, type Migration } from './migrations';
export { DATABASE_FILE_NAME, resolveDatabasePath } from './paths';
export {
  DesignProgressRepository,
  DesignRepository,
  DesignRepositoryError,
  type DesignProgressRecord,
  type DesignRepositoryErrorCode,
  type SavedDesignRecord,
} from './repositories/designRepository';
export {
  PuzzleProgressRepository,
  type PuzzleProgressRecord,
  type PuzzleProgressSave,
} from './repositories/puzzleRepository';
export {
  ScrambleRepository,
  ScrambleRepositoryError,
  type SavedScrambleRecord,
  type ScrambleRepositoryErrorCode,
} from './repositories/scrambleRepository';
