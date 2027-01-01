import { contextBridge, ipcRenderer } from 'electron';

import type {
  CreateDesignInput,
  CreateSavedScrambleInput,
  MauCubeApi,
  UpdateDesignInput,
  UpdateSavedScrambleInput,
} from '../shared/api';
import type { DesignDraft } from '../shared/designs';
import type { PuzzleProgressDraft } from '../shared/puzzles';
import type { IpcChannelName } from '../shared/ipc';

// The preload script runs with sandbox enabled, so relative imports are not
// available at runtime. Channel names are repeated here as literals and checked
// against the shared IpcChannelName type. Keep them equal to src/shared/ipc.ts.
const CHANNEL_GET_APP_INFO: IpcChannelName = 'app:get-info';
const CHANNEL_GET_DATABASE_STATUS: IpcChannelName = 'database:get-status';
const CHANNEL_GET_SESSION_ACCESS: IpcChannelName = 'session:get-access';
const CHANNEL_LIST_DESIGNS: IpcChannelName = 'designs:list';
const CHANNEL_CREATE_DESIGN: IpcChannelName = 'designs:create';
const CHANNEL_UPDATE_DESIGN: IpcChannelName = 'designs:update';
const CHANNEL_DELETE_DESIGN: IpcChannelName = 'designs:delete';
const CHANNEL_GET_DESIGN_PROGRESS: IpcChannelName = 'designs:progress-get';
const CHANNEL_SAVE_DESIGN_PROGRESS: IpcChannelName = 'designs:progress-save';
const CHANNEL_CLEAR_DESIGN_PROGRESS: IpcChannelName = 'designs:progress-clear';
const CHANNEL_LIST_PUZZLE_PROGRESS: IpcChannelName = 'puzzles:progress-list';
const CHANNEL_SAVE_PUZZLE_PROGRESS: IpcChannelName = 'puzzles:progress-save';
const CHANNEL_CLEAR_PUZZLE_PROGRESS: IpcChannelName = 'puzzles:progress-clear';
const CHANNEL_LIST_SAVED_SCRAMBLES: IpcChannelName = 'scrambles:list';
const CHANNEL_CREATE_SAVED_SCRAMBLE: IpcChannelName = 'scrambles:create';
const CHANNEL_UPDATE_SAVED_SCRAMBLE: IpcChannelName = 'scrambles:update';
const CHANNEL_DELETE_SAVED_SCRAMBLE: IpcChannelName = 'scrambles:delete';

const api: MauCubeApi = {
  getAppInfo: () => ipcRenderer.invoke(CHANNEL_GET_APP_INFO),
  getDatabaseStatus: () => ipcRenderer.invoke(CHANNEL_GET_DATABASE_STATUS),
  getSessionAccess: () => ipcRenderer.invoke(CHANNEL_GET_SESSION_ACCESS),

  listDesigns: () => ipcRenderer.invoke(CHANNEL_LIST_DESIGNS),
  createDesign: (input: CreateDesignInput) => ipcRenderer.invoke(CHANNEL_CREATE_DESIGN, input),
  updateDesign: (id: number, input: UpdateDesignInput) =>
    ipcRenderer.invoke(CHANNEL_UPDATE_DESIGN, id, input),
  deleteDesign: (id: number) => ipcRenderer.invoke(CHANNEL_DELETE_DESIGN, id),

  getDesignProgress: () => ipcRenderer.invoke(CHANNEL_GET_DESIGN_PROGRESS),
  saveDesignProgress: (draft: DesignDraft) =>
    ipcRenderer.invoke(CHANNEL_SAVE_DESIGN_PROGRESS, draft),
  clearDesignProgress: () => ipcRenderer.invoke(CHANNEL_CLEAR_DESIGN_PROGRESS),

  listPuzzleProgress: () => ipcRenderer.invoke(CHANNEL_LIST_PUZZLE_PROGRESS),
  savePuzzleProgress: (draft: PuzzleProgressDraft) =>
    ipcRenderer.invoke(CHANNEL_SAVE_PUZZLE_PROGRESS, draft),
  clearPuzzleProgress: (puzzleId: string) =>
    ipcRenderer.invoke(CHANNEL_CLEAR_PUZZLE_PROGRESS, puzzleId),

  listSavedScrambles: () => ipcRenderer.invoke(CHANNEL_LIST_SAVED_SCRAMBLES),
  createSavedScramble: (input: CreateSavedScrambleInput) =>
    ipcRenderer.invoke(CHANNEL_CREATE_SAVED_SCRAMBLE, input),
  updateSavedScramble: (id: number, input: UpdateSavedScrambleInput) =>
    ipcRenderer.invoke(CHANNEL_UPDATE_SAVED_SCRAMBLE, id, input),
  deleteSavedScramble: (id: number) => ipcRenderer.invoke(CHANNEL_DELETE_SAVED_SCRAMBLE, id),
};

contextBridge.exposeInMainWorld('mauCube', api);
