# Mau Cube — Architecture Overview

This document describes the technical structure established in Phase 1.
It follows the Mau Cube Master Project Specification (v1.0).

## 1. Process model

Mau Cube is an Electron desktop application with three separated layers:

| Layer | Location | Runs in | Responsibility |
|---|---|---|---|
| Desktop process | `src/main/` | Electron main (Node.js) | Window, lifecycle, database, privileged services, IPC handlers |
| Preload bridge | `src/preload/` | Sandboxed preload | Exposes a small typed API to the frontend through `contextBridge` |
| Frontend | `src/renderer/` | Electron renderer (Chromium) | React interface. No Node.js access. |

Shared, environment-neutral contracts live in `src/shared/`.

### Electron security defaults

- `contextIsolation: true`
- `nodeIntegration: false`
- `sandbox: true`
- `webSecurity: true`
- New windows and webviews are denied.
- Navigation is limited to the application origin.
- All permission requests (camera, microphone, notifications, ...) are denied.
- Packaged builds receive a strict Content-Security-Policy meta tag (added by `vite.config.mts`).
- The frontend gets no operating-system access. It can only call the functions exposed on `window.mauCube`.

### IPC

Channels are declared in `src/shared/ipc.ts`. The preload script maps each
function of `MauCubeApi` (`src/shared/api.ts`) to one `ipcRenderer.invoke`
channel. Handlers are registered in one place: `src/main/ipc.ts`.

Phase 1 exposes only two channels:

| Channel | Purpose |
|---|---|
| `app:get-info` | Application name, version and platform |
| `database:get-status` | Database ready flag and schema version |

The preload script runs sandboxed, so it cannot import shared modules at
runtime. It repeats the channel names as literals and type-checks them against
`IpcChannelName`.

## 2. Directory structure

```
mau-cube/
├── docs/                     Project documentation
├── scripts/                  Development helper scripts
├── src/
│   ├── main/                 Desktop (Electron main) process
│   │   ├── index.ts          Entry point and lifecycle
│   │   ├── window.ts         Main window creation
│   │   ├── security.ts       Navigation, window and permission policy
│   │   └── ipc.ts            IPC handler registration
│   ├── preload/              Context bridge exposed to the frontend
│   ├── renderer/             React frontend (Vite root)
│   │   ├── index.html
│   │   └── src/
│   │       ├── main.tsx      React entry point
│   │       ├── App.tsx       Phase 1 foundation view
│   │       ├── app.css       Minimal Phase 1 styling
│   │       └── components/   Shared UI components (Phase 2+)
│   ├── shared/               Types and contracts used by both sides
│   ├── services/             Application services (main process)
│   ├── database/             SQLite connection, migrations, data access
│   ├── engine/               Cube engine (Phase 3)
│   ├── solver/               Kociemba solver integration (Phase 4)
│   ├── features/             Feature modules (Phases 5–7)
│   └── utils/                Shared utility functions
├── tests/                    Automated tests (Vitest)
├── electron-builder.yml      Packaging configuration (provisional)
├── vite.config.mts           Frontend dev server and build
├── vitest.config.mts         Test runner
└── tsconfig.*.json           TypeScript configuration
```

`src/engine`, `src/solver`, `src/features`, `src/utils` and
`src/renderer/src/components` contain only a short README in Phase 1. Their
code arrives in later phases.

## 3. Frontend build

- Vite builds `src/renderer` into `dist/renderer` with `base: './'`, so the
  packaged app can load `index.html` from disk.
- In development, Vite serves the frontend at `http://127.0.0.1:5173`.
  Electron loads that URL when `MAU_CUBE_DEV_SERVER_URL` is set and the app is
  not packaged.
- Three.js is installed as a dependency but is not used in Phase 1. It is
  reserved for the cube visualisation in Phase 3.

## 4. Database

See [database.md](./database.md). Only the desktop process opens SQLite.
The frontend never receives the connection object.

## 5. Decisions and rationale

See [decisions.md](./decisions.md).
