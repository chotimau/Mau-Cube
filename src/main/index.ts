import { app, BrowserWindow, session } from 'electron';
import path from 'node:path';

import { DatabaseManager, resolveDatabasePath } from '../database';
import { registerIpcHandlers } from './ipc';
import { applySessionSecurity } from './security';
import { createMainWindow } from './window';

const database = new DatabaseManager();
let mainWindow: BrowserWindow | null = null;

const devServerUrl = !app.isPackaged ? process.env.MAU_CUBE_DEV_SERVER_URL : undefined;

function logInfo(message: string): void {
  console.info(`[mau-cube] ${message}`);
}

function logError(message: string, error: unknown): void {
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  console.error(`[mau-cube] ${message}: ${detail}`);
}

function initialiseDatabase(): void {
  const databasePath = resolveDatabasePath(app.getPath('userData'));
  try {
    database.initialize(databasePath);
    logInfo(`Database ready at ${databasePath} (schema version ${database.getSchemaVersion()})`);
  } catch (error) {
    // The application must stay usable even when local storage cannot start.
    logError('Database initialisation failed', error);
  }
}

function openMainWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.focus();
    return;
  }

  mainWindow = createMainWindow({
    preloadPath: path.join(__dirname, '..', 'preload', 'index.js'),
    rendererHtmlPath: path.join(__dirname, '..', 'renderer', 'index.html'),
    devServerUrl,
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Only one instance may use the local database at a time.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    openMainWindow();
  });

  app.whenReady().then(() => {
    logInfo(`Starting Mau Cube ${app.getVersion()} (Electron ${process.versions.electron})`);
    applySessionSecurity(session.defaultSession);
    initialiseDatabase();
    registerIpcHandlers({ database });
    openMainWindow();
  });

  app.on('window-all-closed', () => {
    // Windows and Linux: closing the window quits the application.
    app.quit();
  });

  app.on('before-quit', () => {
    try {
      database.close();
    } catch (error) {
      logError('Database close failed', error);
    }
  });
}
