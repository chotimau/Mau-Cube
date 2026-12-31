/// <reference types="vite/client" />

import type { MauCubeApi } from '../../shared/api';

declare global {
  interface Window {
    /** Exposed by the sandboxed preload script through contextBridge. */
    mauCube: MauCubeApi;
  }
}
