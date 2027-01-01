# Mau Cube — Development Guide

## Requirements

| Tool | Version | Notes |
|---|---|---|
| Node.js | 22.13 or newer (24 LTS recommended) | `node:sqlite` needs 22.13+ without a flag. Developed on 24.21. |
| npm | 10 or newer | Ships with Node.js. |
| Git | Any recent version | Version control. |
| Windows | 10 or 11 | Primary platform. |
| Linux | Recent distribution | Secondary platform. Optional. |

No C++ build tools are needed. The project has no native Node modules.

## Install dependencies

```
npm install
```

This installs Electron, React, Vite, TypeScript, Vitest, ESLint, Prettier and
Three.js. Electron downloads its runtime during install.

## Run the development application

```
npm run dev
```

`scripts/dev.mjs` compiles the desktop code with `tsc`, starts the Vite dev
server on `http://127.0.0.1:5173`, waits for it, then starts Electron with
`MAU_CUBE_DEV_SERVER_URL` set.

- Frontend changes reload through Vite hot reload.
- Changes in `src/main`, `src/preload`, `src/database`, `src/services` or
  `src/shared` need a restart of `npm run dev`.

The window opens on the Home screen with the persistent sidebar. The sidebar
footer shows the application version and local storage status. Section pages
contain the interactive 3D cube stage. Turn faces with a mouse drag or the
U D L R F B keys (Shift for inverse); rotate the view by dragging the
background or right-dragging. Own Design contains the sticker editor, live
preview, validation, saved-design library and solving session. Puzzles
contains the curated catalogue, difficulty filters, mini-net previews, the
shared interactive cube, automatic solving, reset and (for registered
sessions) saved progress with resume/discard choices. Random Scramble generates
a fresh 20-move scramble on demand in the shared cube, with manual and keyboard
turns, the shared solver, reset to the exact original scramble and an explicit
saved scramble library for registered sessions.

Since accounts and sign-in are not available yet, the app is a guest by
default: Own Design is locked, guests cannot save puzzle progress or random
scrambles, and they can generate, turn, solve and reset random scrambles and
browse, play, solve and reset puzzles. Unpackaged development runs can set
`MAU_CUBE_DEV_ACCESS=registered` (or `administrator`, or `guest`) to inspect
the registered experience locally, including saving puzzle progress and random
scrambles; packaged builds ignore this override.

## Build

```
npm run build
```

This runs in order:

1. `typecheck` — `tsc` for desktop code and frontend code.
2. `build:main` — compiles desktop, preload, shared, database and services to `dist/`.
3. `build:renderer` — Vite builds the frontend to `dist/renderer/`.

Run the built application without packaging:

```
npm start
```

## Package

```
npm run package:win      # Windows installer (NSIS)
npm run package:linux    # Linux AppImage (must run on Linux)
```

Output goes to `release/`. Packaging settings in `electron-builder.yml` are
provisional; final packaging details are an open decision in the specification.
No installer has been verified in Phase 1.

## Checks

| Command | Purpose |
|---|---|
| `npm run typecheck` | TypeScript checks for desktop and frontend code |
| `npm test` | Vitest unit tests |
| `npm run lint` | ESLint |
| `npm run format:check` | Prettier check |
| `npm run format` | Format files with Prettier |

## Tests

Tests live in `tests/` and run with Vitest. Most tests use the Node
environment; UI tests use jsdom through a file-level pragma.

- `tests/database.test.ts` — connection, transactions, file creation, migrations,
  failure rollback, `DatabaseManager`.
- `tests/system-service.test.ts` — services used by IPC handlers, channel names.
- `tests/navigation.test.ts` — routes, hash helpers and access metadata.
- `tests/ui.test.tsx` — React shell rendering, sidebar navigation, active
  states, Admin gate and dialog, unknown routes, cube stage fallback.
- `tests/cube-engine.test.ts` — moves, inverse/double turns, sequences, known
  cube identities (superflip, move orders), clone/compare, serialisation. Move
  results are checked against an independent 3D sticker-rotation reference.
- `tests/cube3d.test.ts` — 26-cubie / 54-sticker model descriptors, sticker
  colours versus engine state, layer turns, Three.js `CubeModel` object graph.
- `tests/cube-interaction.test.ts` — view rotation, drag-to-move, keyboard
  mapping and the turn scheduler (queueing, busy rejection, reset).
- `tests/cube-validation.test.ts` — cube state and facelet validation: valid
  solved and scrambled cubes, malformed states, colour counts, centres, twisted
  corner, flipped edge and permutation parity.
- `tests/kociemba-solver.test.ts` — solver tests: solved cube, all 18 single
  moves, short and long seeded scrambles, superflip, repeated and deterministic
  calls, asynchronous solving, invalid cubes and options, limits, cancellation
  and verification on a clone. The first solver test builds the tables and has
  a 30 s timeout on slower machines.
- `tests/design-logic.test.ts` — Own Design draft helpers (fixed centres,
  sticker assignment, face clearing, solved fill, saved-design draft), Phase 4
  validation integration (incomplete, colour counts, invalid pieces, twisted
  corner, flipped edge, parity) and both solving-session edit choices.
- `tests/design-store.test.ts` — session access resolution (including the
  unpackaged development override), migration 1, design and progress
  repositories, library capacity and no-overwrite behaviour, configurable
  limit, input validation, guest denial, progress separation/replacement/clear,
  corrupt progress and persistence across database file restarts.
- `tests/own-design.test.tsx` — jsdom UI tests with an in-memory bridge and a
  fake 3D scene: guest gate, both entry methods with preserved switching,
  colour assignment and fixed centres, 2D/3D preview sync and blocked face
  turns, validation messages, save/open/edit/rename/delete, library limit,
  automatic progress save/restore/discard, solver integration in the shared
  cube, manual turns clearing solutions, reset to design and both edit-during-
  session choices.
- `tests/puzzles.test.ts` — static catalogue: nine unique stable ids, three
  per difficulty, sorted groups and filter helper, scramble notation validity,
  reproducible scrambles matching the stored original facelets, legal faces,
  frozen catalogue immutability and progress draft shape checks.
- `tests/puzzle-store.test.ts` — migration 2 and `puzzle_progress`
  repository/service: save/list/get/clear, replacement, timestamps,
  completion derivation, input/unknown-puzzle/inconsistent-state rejection,
  guest `ACCESS_DENIED`, original immutability and persistence across database
  file restarts.
- `tests/puzzles-ui.test.tsx` — jsdom UI tests with a stateful in-memory bridge
  and fake 3D scene: catalogue categories, previews and difficulty filtering,
  saved-progress cards, starting puzzles, manual moves, real Kociemba solver
  integration with stale-solution clearing, reset warning/restore, leave
  save/resume/discard, restore after remount, guest restrictions and the
  navigation guard.
- `tests/scramble.test.ts` — random scramble generator: default 20-move
  standard notation, deterministic seeded output, all moves and turn types,
  no consecutive same-axis moves, short/long/constant-random lengths, invalid
  length rejection, legality of generated facelets, engine reproducibility and
  non-mutation of shared engine state.
- `tests/scramble-store.test.ts` — migration 3 and `saved_scrambles`
  repository/service: create/list/rename/delete, shared library limit,
  validation of names, legality and notation consistency, guest `ACCESS_DENIED`,
  storage unavailability and persistence across database file restarts without
  touching saved designs.
- `tests/scramble-ui.test.tsx` — jsdom UI tests with a stateful in-memory bridge
  and fake 3D scene: guest generation, manual keyboard turn, real Kociemba
  solver integration and stale-solution clearing, reset warning/cancel/restore
  without generating a new scramble, explicit save, new scramble leaving saved
  entries unchanged, open/rename/delete with confirmations, limit enforcement,
  reopen after remount and guest restrictions.

## Configuration files

| File | Purpose |
|---|---|
| `tsconfig.json` | Strict base options shared by both configs |
| `tsconfig.node.json` | Desktop code; emits CommonJS to `dist/` |
| `tsconfig.web.json` | Frontend code; type-check only, Vite does the build |
| `vite.config.mts` | Frontend root, output directory, dev server, production CSP |
| `vitest.config.mts` | Test runner |
| `eslint.config.mjs` | Lint rules (flat config) |
| `.prettierrc.json` | Formatting rules |
| `electron-builder.yml` | Packaging (provisional) |

## Source code rules

- Desktop-only code (anything using `electron`, `node:*`, database) stays in
  `src/main`, `src/preload`, `src/database` and `src/services`.
- `src/shared` must stay environment-neutral.
- The frontend gets capabilities only through `window.mauCube` (preload) and
  typed IPC channels.
- Do not commit `node_modules`, `dist`, `release`, log files, `.env` files or
  database files. They are in `.gitignore`.
