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

Channels registered so far:

| Channel | Purpose |
|---|---|
| `app:get-info` | Application name, version and platform |
| `database:get-status` | Database ready flag and schema version |
| `session:get-access` | Current session access level (`guest`, `registered`, `administrator`) |
| `designs:list`, `designs:create`, `designs:update`, `designs:delete` | Saved-design library |
| `designs:progress-get`, `designs:progress-save`, `designs:progress-clear` | Unfinished Own Design work |
| `puzzles:progress-list`, `puzzles:progress-save`, `puzzles:progress-clear` | Per-puzzle progress for registered sessions |
| `scrambles:list`, `scrambles:create`, `scrambles:update`, `scrambles:delete` | Saved random scramble library for registered sessions |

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
│   ├── scramble/             Pure random scramble generator (Phase 7)
│   ├── features/             Feature modules (Phases 5–7)
│   └── utils/                Shared utility functions
├── tests/                    Automated tests (Vitest)
├── electron-builder.yml      Packaging configuration (provisional)
├── vite.config.mts           Frontend dev server and build
├── vitest.config.mts         Test runner
└── tsconfig.*.json           TypeScript configuration
```

`src/engine` holds the cube engine and cube validation (`src/engine/README.md`),
`src/solver` holds the Phase 4 Kociemba solver (`src/solver/README.md`) and
`src/scramble` holds the pure Phase 7 random scramble generator. `src/features`
contains renderer feature modules for Own Design, puzzles, random scrambles and
the shared solver hook; `src/utils` holds shared helpers.

## 3. Frontend build

- Vite builds `src/renderer` into `dist/renderer` with `base: './'`, so the
  packaged app can load `index.html` from disk.
- In development, Vite serves the frontend at `http://127.0.0.1:5173`.
  Electron loads that URL when `MAU_CUBE_DEV_SERVER_URL` is set and the app is
  not packaged.
- Three.js renders the shared cube and the Own Design preview; its production
  bundle includes the solver module used by the Own Design solving session.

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
  gate. Session access comes from the desktop process since Phase 5 (guest by
  default because accounts and sign-in are not available yet); the interface
  gate is still metadata, while desktop services enforce permissions for Own
  Design, Puzzles progress and saved random scrambles.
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
- The Own Design, Puzzles and Random Scramble solving sessions all call
  `solveCubeAsync` from `src/solver` through the shared renderer hook
  `src/renderer/src/features/cube/useCubeSolver.ts` and shared
  `components/cube/SolutionPanel.tsx`. There is no second solver.

## 6. Own Design (Phase 5)

- **Access:** `src/services/sessionService.ts` resolves the session access in the
  desktop process. Unpackaged builds can set `MAU_CUBE_DEV_ACCESS` to
  `registered`, `administrator` or `guest`; packaged builds and the default
  are `guest` until Phase 7 accounts exist. `DesignService` checks access for
  every library and progress operation, so guests are denied in application
  logic, not only in the interface. `useSessionAccess` reads the access level
  through `session:get-access`.
- **Design contracts:** `src/shared/designs.ts` holds the 54-sticker draft
  shape, the saved-design shape, the name limits and the default library limit
  (`DESIGN_LIBRARY_LIMIT = 12`, configurable through the design service and
  exposed to the interface with the library).
- **Business logic:** `src/services/designService.ts` checks access, names,
  library capacity and design validity. It validates saved facelets with the
  Phase 4 `validateFacelets` function; it does not duplicate cube validation.
  Progress is stored separately from saved designs.
- **Storage:** migration 1 creates `designs` (name, 54-character facelets,
  timestamps) and the single-row `design_progress` table. Repositories live in
  `src/database/repositories/designRepository.ts`.
- **Renderer:** `src/renderer/src/features/design/` holds pure draft, validation
  and session helpers plus the bridge wrapper `designApi.ts`.
  `pages/DesignPage.tsx` and `components/design/` provide the face editor, the
  unfolded cube net, six-colour palette, validation summary, saved-design
  library, unfinished progress restore and the shared-cube solving session.
  Editing during a session opens a dialog with Option A (return to original
  design) and Option B (use current cube state).
- **3D preview:** `CubePanel` accepts `displayFacelets`, `allowFaceTurns` and
  `showResetCube`. In preview mode the scene shows partial stickers through
  `CubeModel.updateDisplayFacelets` (with the `--cube-empty` token), all drags
  rotate the view, and face turns and queueing are disabled so the preview
  cannot overwrite the design.

## 7. Puzzles (Phase 6)

- **Catalogue:** `src/shared/puzzles.ts` is the single source of the predefined
  catalogue: nine frozen `PredefinedPuzzle` entries with stable ids, name,
  hand-assigned difficulty (`easy`, `medium`, `hard`), reproducible scramble
  notation, fixed 54-character original facelets and a short description.
  `getPuzzle` and `puzzlesForDifficulty` read this static list; no puzzle is
  generated at load time. Editing difficulty means editing the category in
  this file. Original definitions live only here, never in user progress.
- **Puzzle service and storage:** `src/services/puzzleService.ts` runs in the
  desktop process behind IPC. It checks registered access for listing, saving
  and clearing progress, validates the draft shape, checks that the facelets
  are a legal cube and that applying the stored moves to the fixed original
  puzzle produces exactly `currentFacelets`. Completion is derived from
  `isSolved`. Migration 2 adds `puzzle_progress`, keyed by `puzzle_id`;
  `src/database/repositories/puzzleRepository.ts` owns the SQL.
- **Renderer:** `src/renderer/src/features/puzzles/puzzleApi.ts` wraps the
  bridge and `puzzleSession.ts` holds pure session helpers (create from
  original or saved progress, append a move, detect unfinished work, reset).
  `pages/PuzzlesPage.tsx` renders the three difficulty categories, filter
  buttons, mini-net previews, the shared `CubePanel`, the shared solver panel,
  move history, reset warning and leave dialog.
- **Progress separation:** the session keeps the current cube, move history,
  completion and restore flag in renderer state; saved progress stores only
  `current_facelets`, `moves`, derived `completed` and `updated_at`. The
  original puzzle definition is never written and is restored exactly by
  reset. Registered sessions auto-save each move through a serialized promise
  chain so closing the app does not lose work; leaving offers explicit Discard
  and Save choices. Guests keep the session only in memory.
- **Navigation guard:** `src/renderer/src/navigation/navigationGuard.ts` lets
  the Puzzles page intercept in-app hash navigation while an unfinished puzzle
  is active. `hooks/useHashRoute.ts` consults the guard before accepting a new
  hash; a blocked change restores the current hash and opens the leave dialog.
  Leaving by sidebar link uses the same Discard/Save choices as the Leave
  puzzle button.
- **Shared cube and previews:** puzzle playback uses the existing `CubePanel`
  with view rotation, manual turns, keyboard controls, mouse drag and no
  built-in reset button (the page supplies its own warning dialog). Puzzle
  cards reuse `CubeMiniNet`, extracted from the Own Design library, which draws
  the existing six-colour mini net from facelets. The original scrambled
  configuration is previewed.

## 8. Random Scramble (Phase 7)

- **Generator:** `src/scramble/generator.ts` is a pure module that picks a
  random sequence of standard moves (`U D L R F B` with plain, `'` and `2`
  turns), avoids two consecutive moves on the same axis, and applies the moves
  to a solved cube with the existing Phase 3 engine. The default length is 20
  moves (maximum 100); `random` and `length` are injectable for tests. It
  returns `{ moves, notation, facelets }`; the facelets are always a legally
  reachable state and the notation reproduces them exactly. No difficulty
  classification or filtering is applied.
- **Session model:** `src/renderer/src/features/scramble/scrambleSession.ts`
  keeps an immutable original generated state and notation in the active
  session, plus the current cube and move history. Manual and keyboard turns,
  view rotation and solving change only the current state. Resetting restores
  the exact original state and notation and never generates a new scramble.
  Generating a new scramble replaces only the active unsaved session.
- **Saved scrambles:** `src/services/scrambleService.ts` runs in the desktop
  process and enforces registered access, name rules, the saved-design library
  limit (12 by default, configurable) and configuration validity. It checks
  that facelets pass `validateFacelets` and that applying the stored notation
  to a solved cube produces those exact facelets. `SavedScramble` stores only
  the name, notation, the exact original 54-character facelets and timestamps;
  cube state is derived with the engine.
- **Storage:** migration 3 creates `saved_scrambles`; `ScrambleRepository`
  owns the SQL and enforces the library limit inside a transaction.
  `scrambles:list`, `scrambles:create`, `scrambles:update` and
  `scrambles:delete` are exposed through the preload bridge.
- **Renderer:** `pages/ScramblePage.tsx` and `styles/scramble.css` reuse
  `CubePanel`, `useCubeSolver`, `SolutionPanel`, `CubeMiniNet`, `Dialog` and
  the generalized `DesignLibrary`. Registered sessions have `Scramble` and
  `Saved scrambles (N)` tabs, explicit naming and saving, and the same
  open/rename/delete conventions as Own Design. Saving after manual moves always
  stores the original generated configuration, not the manual moves.

## 9. Database

See [database.md](./database.md). Only the desktop process opens SQLite.
The frontend never receives the connection object.

## 10. Decisions and rationale

See [decisions.md](./decisions.md).
