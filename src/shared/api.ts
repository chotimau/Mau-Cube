/** Contract between the preload bridge (`window.mauCube`) and the frontend. */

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

export interface MauCubeApi {
  getAppInfo(): Promise<AppInfo>;
  getDatabaseStatus(): Promise<DatabaseStatus>;
}
