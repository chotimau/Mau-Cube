/**
 * IPC channel names shared by the desktop process, the preload bridge and the frontend.
 * The preload script cannot import this module at runtime because it runs sandboxed,
 * so it uses the literal names and type-checks them against IpcChannelName.
 */
export type IpcChannelName =
  | 'app:get-info'
  | 'database:get-status'
  | 'session:get-access'
  | 'designs:list'
  | 'designs:create'
  | 'designs:update'
  | 'designs:delete'
  | 'designs:progress-get'
  | 'designs:progress-save'
  | 'designs:progress-clear'
  | 'puzzles:progress-list'
  | 'puzzles:progress-save'
  | 'puzzles:progress-clear'
  | 'scrambles:list'
  | 'scrambles:create'
  | 'scrambles:update'
  | 'scrambles:delete';

export const IpcChannel = {
  GetAppInfo: 'app:get-info',
  GetDatabaseStatus: 'database:get-status',
  GetSessionAccess: 'session:get-access',
  ListDesigns: 'designs:list',
  CreateDesign: 'designs:create',
  UpdateDesign: 'designs:update',
  DeleteDesign: 'designs:delete',
  GetDesignProgress: 'designs:progress-get',
  SaveDesignProgress: 'designs:progress-save',
  ClearDesignProgress: 'designs:progress-clear',
  ListPuzzleProgress: 'puzzles:progress-list',
  SavePuzzleProgress: 'puzzles:progress-save',
  ClearPuzzleProgress: 'puzzles:progress-clear',
  ListSavedScrambles: 'scrambles:list',
  CreateSavedScramble: 'scrambles:create',
  UpdateSavedScramble: 'scrambles:update',
  DeleteSavedScramble: 'scrambles:delete',
} as const satisfies Record<string, IpcChannelName>;
