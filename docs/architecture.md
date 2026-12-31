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
│   │       ├── App.tsx       App shell and route switch
│   │       ├── app.css       Imports the theme stylesheets
│   │       ├── styles/       tokens, base, shell, components, pages (CSS)
│   │       ├── navigation/   Route data, hash helpers, access metadata
│   │       ├── hooks/        useHashRoute, useAppStatus
│   │       ├── cube3d/       Three.js cube scene, model, input and scheduler
│   │       ├── components/   layout/, ui/, visuals/, brand/, icons/, cube/
│   │       └── pages/        Home, Design, Puzzles, Scramble, Admin, NotFound
│   ├── shared/               Types and contracts used by both sides
│   ├── services/             Application services (main process)
│   ├── database/             SQLite connection, migrations, data access
│   ├── engine/               Pure cube engine (faces, cubies, moves, state)
│   ├── solver/               Kociemba solver integration (Phase 4)
│   ├── features/             Feature modules (Phases 5–7)
│   └── utils/                Shared utility functions
├── tests/                    Automated tests (Vitest)
├── electron-builder.yml      Packaging configuration (provisional)
├── vite.config.mts           Frontend dev server and build
├── vitest.config.mts         Test runner
└── tsconfig.*.json           TypeScript configuration
```

`src/engine` holds the cube engine and cube validation (`src/engine/README.md`),
and `src/solver` holds the Phase 4 Kociemba solver (`src/solver/README.md`).
`src/features` and `src/utils` contain only a short README; their code arrives
in later phases.

## 3. Frontend build

- Vite builds `src/renderer` into `dist/renderer` with `base: './'`, so the
  packaged app can load `index.html` from disk.
- In development, Vite serves the frontend at `http://127.0.0.1:5173`.
  Electron loads that URL when `MAU_CUBE_DEV_SERVER_URL` is set and the app is
  not packaged.
- Three.js is installed as a dependency but is not used yet. It is reserved
  for the cube visualisation in Phase 3.

### Interface and navigation (Phase 2)

- Routing uses the URL hash (`#/`, `#/design`, `#/puzzles`, `#/scramble`,
  `#/admin`). Route data lives in `src/renderer/src/navigation/routes.ts`.
  Links are normal anchors, so they work from the dev server and from the
  packaged file URL. No router library is used.
- `AppShell` holds the persistent `Sidebar` and a scrolling `<main>`. The
  sidebar uses a compact icon rail at viewports up to 900 px wide.
- Styles are split into `src/renderer/src/styles/`: `tokens.css` holds every
  colour, font, spacing and radius value; the other files use the variables.
- Each route has an `access` value (`everyone` or `administrator`). The Admin
  route is `administrator` and is shown with a Restricted badge and an access
  gate. The session access level is fixed to `guest` in
  `navigation/accountAccess.ts`. This is interface metadata only: Phase 7 must
  supply the real access level from the desktop process and enforce permissions
  there.
- `useAppStatus` reads app info and database status through the Phase 1 bridge
  and shows them in the sidebar footer. If the bridge is missing, the status
  shows as unavailable.

## 4. Cube engine and 3D view (Phase 3)

- `src/engine/` is a pure TypeScript cube engine with no Three.js or React
  imports. `CubeState` stores corner and edge permutations and orientations
  (`cp`, `co`, `ep`, `eo`). Centres are fixed. Facelets are derived from the
  cubie state with `toFacelets`; serialisation is a 54-character facelet string
  in U, R, F, D, L, B order.
- `src/renderer/src/cube3d/` turns the engine state into a Three.js scene.
  `model.ts` builds 26 cubie descriptors and 54 stickers from the state;
  `CubeModel.ts` creates the Three.js meshes; `CubeScene.ts` owns the renderer,
  camera, lighting, raycasting, pointer input and turn animation.
- `TurnScheduler` keeps turn order safe. Keyboard moves queue; pointer turns are
  rejected while a turn is active. The mathematical state changes only when the
  animation completes (`completeTurn`), then the model colours update from the
  new state.
- View rotation is a separate `ViewRotation` object that moves the camera on a
  sphere around the cube. The cube stays axis-aligned, so its local coordinates
  equal world coordinates for face picking. View rotation never changes the
  cube state.
- Cube colours are read from the Phase 2 CSS tokens with `readCubePalette()`.
  `tokens.css` remains the single colour source, plus `--cube-plastic` for the
  dark cubie bodies.
- `components/cube/CubePanel.tsx` wraps the scene in React, shows the last move
  and solved state, and offers Reset view and Reset cube. The cube stage is on
  the Own Design, Puzzles and Random Scramble pages. When WebGL is missing, the
  panel shows a fallback message and disables its controls.

## 5. Validation and solver (Phase 4)

- `src/engine/validation.ts` checks cube legality: input shape, piece sets,
  orientation sums and permutation parity, for both `CubeState` objects and
  facelet strings. It returns typed issues with readable messages.
- `src/solver/` is pure TypeScript with no Three.js or React imports. It uses
  the existing `CubeState` and move utilities directly. `coordinates.ts` holds
  the Kociemba phase-1 and phase-2 coordinate encodings; `tables.ts` builds
  and caches the move and pruning tables once per process; `search.ts` is the
  generator-based two-phase IDA*; `solver.ts` exposes `solveCube` (sync) and
  `solveCubeAsync` (yields to the event loop) with validation, limits,
  cancellation and verification on a clone of the input.
- The solver is not connected to the interface in Phase 4. Future features
  (Own Design, Puzzles, Random Scramble) call it from `src/solver`.

## 6. Database

See [database.md](./database.md). Only the desktop process opens SQLite.
The frontend never receives the connection object.

## 7. Decisions and rationale

See [decisions.md](./decisions.md).
