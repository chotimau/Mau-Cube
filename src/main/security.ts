import { app, session, type BrowserWindow, type Session } from 'electron';

/**
 * Lock down the renderer:
 * - No new windows or webviews.
 * - No navigation away from the application origin.
 * - No permission requests (camera, microphone, notifications, ...).
 */
export function applyWindowSecurity(window: BrowserWindow, devServerUrl?: string): void {
  const allowedOrigin = devServerUrl ? new URL(devServerUrl).origin : null;

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  window.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  window.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isNavigationAllowed(targetUrl, allowedOrigin)) {
      event.preventDefault();
    }
  });
}

function isNavigationAllowed(targetUrl: string, allowedOrigin: string | null): boolean {
  try {
    const parsed = new URL(targetUrl);
    if (allowedOrigin && parsed.origin === allowedOrigin) {
      return true;
    }
    // Packaged frontend is loaded from file:// inside the app resources.
    return parsed.protocol === 'file:' && !app.isPackaged ? true : parsed.protocol === 'file:';
  } catch {
    return false;
  }
}

/** Deny all renderer permission requests. Extend only when a feature needs a specific one. */
export function applySessionSecurity(targetSession: Session = session.defaultSession): void {
  targetSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
}
