/** Contract between the preload bridge (`window.mauCube`) and the frontend. */

import type { AccountAccess } from './access';
import type { DesignDraft, DesignLibrary, DesignResult, SavedDesign } from './designs';
import type { PuzzleProgress, PuzzleProgressDraft, PuzzleResult } from './puzzles';
import type { SavedScramble, ScrambleLibrary, ScrambleResult } from './scrambles';

export type { AccountAccess } from './access';

export type AppPlatform = 'win32' | 'linux' | 'darwin' | 'other';

export interface AppInfo {
  name: string;
  version: string;
  platform: AppPlatform;
}

export interface DatabaseStatus {
  ready: boolean;
  schemaVersion: number;
}

export interface CreateDesignInput {
  name: string;
  facelets: string;
}

export interface UpdateDesignInput {
  name?: string;
  facelets?: string;
}

export interface CreateSavedScrambleInput {
  name: string;
  facelets: string;
  scramble: string;
}

export interface UpdateSavedScrambleInput {
  name?: string;
  facelets?: string;
  scramble?: string;
}

export interface MauCubeApi {
  getAppInfo(): Promise<AppInfo>;
  getDatabaseStatus(): Promise<DatabaseStatus>;
  getSessionAccess(): Promise<AccountAccess>;

  listDesigns(): Promise<DesignResult<DesignLibrary>>;
  createDesign(input: CreateDesignInput): Promise<DesignResult<SavedDesign>>;
  updateDesign(id: number, input: UpdateDesignInput): Promise<DesignResult<SavedDesign>>;
  deleteDesign(id: number): Promise<DesignResult<{ id: number }>>;

  getDesignProgress(): Promise<DesignResult<DesignDraft | null>>;
  saveDesignProgress(draft: DesignDraft): Promise<DesignResult<{ updatedAt: string }>>;
  clearDesignProgress(): Promise<DesignResult<{ cleared: true }>>;

  listPuzzleProgress(): Promise<PuzzleResult<PuzzleProgress[]>>;
  savePuzzleProgress(draft: PuzzleProgressDraft): Promise<PuzzleResult<PuzzleProgress>>;
  clearPuzzleProgress(puzzleId: string): Promise<PuzzleResult<{ cleared: boolean }>>;

  listSavedScrambles(): Promise<ScrambleResult<ScrambleLibrary>>;
  createSavedScramble(input: CreateSavedScrambleInput): Promise<ScrambleResult<SavedScramble>>;
  updateSavedScramble(
    id: number,
    input: UpdateSavedScrambleInput,
  ): Promise<ScrambleResult<SavedScramble>>;
  deleteSavedScramble(id: number): Promise<ScrambleResult<{ id: number }>>;
}
