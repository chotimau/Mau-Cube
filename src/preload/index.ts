import { contextBridge, ipcRenderer } from 'electron';

import type { MauCubeApi } from '../shared/api';
import type { IpcChannelName } from '../shared/ipc';

// The preload script runs with sandbox enabled, so relative imports are not
// available at runtime. Channel names are repeated here as literals and checked
// against the shared IpcChannelName type. Keep them equal to src/shared/ipc.ts.
const CHANNEL_GET_APP_INFO: IpcChannelName = 'app:get-info';
const CHANNEL_GET_DATABASE_STATUS: IpcChannelName = 'database:get-status';

const api: MauCubeApi = {
  getAppInfo: () => ipcRenderer.invoke(CHANNEL_GET_APP_INFO),
  getDatabaseStatus: () => ipcRenderer.invoke(CHANNEL_GET_DATABASE_STATUS),
};

contextBridge.exposeInMainWorld('mauCube', api);
