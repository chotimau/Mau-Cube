import { app, ipcMain } from 'electron';

import type { DatabaseManager } from '../database';
import { buildAppInfo, getDatabaseStatus } from '../services/systemService';
import { IpcChannel } from '../shared/ipc';

export interface IpcDependencies {
  database: DatabaseManager;
}

/** Register the small, explicit set of channels the frontend may call. */
export function registerIpcHandlers({ database }: IpcDependencies): void {
  ipcMain.handle(IpcChannel.GetAppInfo, () =>
    buildAppInfo(app.getName(), app.getVersion(), process.platform),
  );

  ipcMain.handle(IpcChannel.GetDatabaseStatus, () => getDatabaseStatus(database));
}
