import { app, ipcMain } from 'electron';

import type { DatabaseManager } from '../database';
import { DesignService } from '../services/designService';
import { PuzzleService } from '../services/puzzleService';
import { resolveSessionAccess } from '../services/sessionService';
import { buildAppInfo, getDatabaseStatus } from '../services/systemService';
import type { AccountAccess } from '../shared/access';
import { IpcChannel } from '../shared/ipc';

export interface IpcDependencies {
  database: DatabaseManager;
  /** Session access resolved by the desktop process. Tests can inject it. */
  getAccess?: () => AccountAccess;
  /** Saved-design capacity. Defaults to DESIGN_LIBRARY_LIMIT (12). */
  designLimit?: number;
}

/** Register the small, explicit set of channels the frontend may call. */
export function registerIpcHandlers({ database, getAccess, designLimit }: IpcDependencies): void {
  const access =
    getAccess ?? (() => resolveSessionAccess({ isPackaged: app.isPackaged, env: process.env }));
  const designs = new DesignService(database, access, { limit: designLimit });
  const puzzles = new PuzzleService(database, access);

  ipcMain.handle(IpcChannel.GetAppInfo, () =>
    buildAppInfo(app.getName(), app.getVersion(), process.platform),
  );

  ipcMain.handle(IpcChannel.GetDatabaseStatus, () => getDatabaseStatus(database));

  ipcMain.handle(IpcChannel.GetSessionAccess, () => access());

  ipcMain.handle(IpcChannel.ListDesigns, () => designs.listDesigns());

  ipcMain.handle(IpcChannel.CreateDesign, (_event, input: unknown) => designs.createDesign(input));

  ipcMain.handle(IpcChannel.UpdateDesign, (_event, id: unknown, input: unknown) =>
    designs.updateDesign(id, input),
  );

  ipcMain.handle(IpcChannel.DeleteDesign, (_event, id: unknown) => designs.deleteDesign(id));

  ipcMain.handle(IpcChannel.GetDesignProgress, () => designs.getDesignProgress());

  ipcMain.handle(IpcChannel.SaveDesignProgress, (_event, draft: unknown) =>
    designs.saveDesignProgress(draft),
  );

  ipcMain.handle(IpcChannel.ClearDesignProgress, () => designs.clearDesignProgress());

  ipcMain.handle(IpcChannel.ListPuzzleProgress, () => puzzles.listPuzzleProgress());

  ipcMain.handle(IpcChannel.SavePuzzleProgress, (_event, draft: unknown) =>
    puzzles.savePuzzleProgress(draft),
  );

  ipcMain.handle(IpcChannel.ClearPuzzleProgress, (_event, puzzleId: unknown) =>
    puzzles.clearPuzzleProgress(puzzleId),
  );
}
