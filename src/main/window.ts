import { BrowserWindow } from 'electron';
import path from 'node:path';

import { applyWindowSecurity } from './security';

export interface MainWindowOptions {
  preloadPath: string;
  /** Set only in development. When absent, the built frontend is loaded from disk. */
  devServerUrl?: string;
  rendererHtmlPath: string;
}

export function createMainWindow(options: MainWindowOptions): BrowserWindow {
  const window = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 800,
    minHeight: 600,
    show: false,
    title: 'Mau Cube',
    backgroundColor: '#15171a',
    webPreferences: {
      preload: options.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  applyWindowSecurity(window, options.devServerUrl);

  window.once('ready-to-show', () => {
    window.show();
  });

  if (options.devServerUrl) {
    void window.loadURL(options.devServerUrl);
  } else {
    void window.loadFile(path.resolve(options.rendererHtmlPath));
  }

  return window;
}
