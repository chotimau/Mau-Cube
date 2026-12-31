/**
 * IPC channel names shared by the desktop process, the preload bridge and the frontend.
 * The preload script cannot import this module at runtime because it runs sandboxed,
 * so it uses the literal names and type-checks them against IpcChannelName.
 */
export type IpcChannelName = 'app:get-info' | 'database:get-status';

export const IpcChannel = {
  GetAppInfo: 'app:get-info',
  GetDatabaseStatus: 'database:get-status',
} as const satisfies Record<string, IpcChannelName>;
