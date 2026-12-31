import { describe, expect, it } from 'vitest';

import { DatabaseManager } from '../src/database';
import { buildAppInfo, getDatabaseStatus, toAppPlatform } from '../src/services/systemService';
import { IpcChannel } from '../src/shared/ipc';

describe('system service', () => {
  it('maps known platforms and falls back to other', () => {
    expect(toAppPlatform('win32')).toBe('win32');
    expect(toAppPlatform('linux')).toBe('linux');
    expect(toAppPlatform('darwin')).toBe('darwin');
    expect(toAppPlatform('freebsd')).toBe('other');
  });

  it('builds application info from name, version and platform', () => {
    expect(buildAppInfo('Mau Cube', '0.1.0', 'win32')).toEqual({
      name: 'Mau Cube',
      version: '0.1.0',
      platform: 'win32',
    });
  });

  it('reports the database as not ready before initialisation', () => {
    const manager = new DatabaseManager();
    expect(getDatabaseStatus(manager)).toEqual({ ready: false, schemaVersion: 0 });
  });

  it('reports the database as ready after initialisation', () => {
    const manager = new DatabaseManager();
    manager.initialize(':memory:');
    expect(getDatabaseStatus(manager)).toEqual({ ready: true, schemaVersion: 0 });
    manager.close();
  });
});

describe('IPC channel contract', () => {
  it('defines unique channel names', () => {
    const names = Object.values(IpcChannel);
    expect(new Set(names).size).toBe(names.length);
  });
});
