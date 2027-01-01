# Mau Cube

Interactive Rubik's Cube desktop application for solving, experimenting and learning.
Mau Cube follows the *Mau Cube — Master Project Specification* (v1.0) in this repository.

**Status:** Phase 7 — Random Scramble. The application has a working desktop
shell, persistent sidebar navigation, a pure TypeScript cube engine, an
interactive 3D cube on the section pages, cube validation, a Kociemba
Two-Phase solver, the Own Design workspace (face and unfolded-net sticker
entry, live 3D preview, validation, saved-design library with default limit 12,
unfinished-work persistence and a solving session), the Puzzles workspace (a
fixed catalogue of nine curated puzzles in Easy/Medium/Hard, mini-net previews,
the shared interactive cube, automatic solving and separate per-puzzle progress
for registered users) and the Random Scramble workspace: a fresh 20-move
random scramble on demand, standard notation, the shared cube with manual and
keyboard turns, reset to the exact original scramble, the shared solver and an
explicitly saved scramble library for registered users. Accounts, sign-in and
Admin tools are still not available.

**Access in Phase 7:** accounts and sign-in are not available yet, so the app
runs as a guest by default. Guests can generate, turn, solve and reset random
scrambles, play and solve puzzles, and use the shared cube, but cannot save
scrambles or puzzle progress; Own Design stays locked. Registered data is
stored locally and restored after restart. For local inspection of the
registered experience, the unpackaged build (for example `npm run dev` or
`npm start`) accepts `MAU_CUBE_DEV_ACCESS=registered`, `administrator` or
`guest`; packaged builds ignore this variable and always start as guest.

## Technology

| Component | Technology |
|---|---|
| Desktop framework | Electron 45 |
| Frontend | React 19 + Vite 8 |
| Language | TypeScript 5.9 |
| Local database | SQLite through built-in `node:sqlite` |
| Tests | Vitest 5 |
| 3D rendering | Three.js (installed, used from Phase 3) |

## Quick start

Requirements: Node.js 22.13 or newer (24 LTS recommended) and npm.

```
npm install
npm run dev
```

The development command opens the Mau Cube desktop window with the Home screen
and sidebar navigation. The section pages contain the interactive 3D cube:
drag a face to turn it, drag the background or right-drag to rotate the view,
and use the U D L R F B keys (with Shift for inverse turns). The sidebar footer
shows the version and local storage status.

Build the application:

```
npm run build
npm start
```

Tests and checks:

```
npm test
npm run typecheck
npm run lint
```

## Documentation

- [docs/architecture.md](docs/architecture.md) — process model, security
  defaults, directory structure
- [docs/database.md](docs/database.md) — database location, connection,
  migrations
- [docs/development.md](docs/development.md) — installation, scripts, build,
  tests
- [docs/decisions.md](docs/decisions.md) — technical decisions and open items
- [docs/phase-2-report.md](docs/phase-2-report.md) — Phase 2 completion report,
  colour palette, typography and screenshots
- [docs/phase-3-report.md](docs/phase-3-report.md) — Phase 3 completion report,
  cube engine, 3D cube, controls, tests and screenshots
- [docs/phase-4-report.md](docs/phase-4-report.md) — Phase 4 completion report,
  cube validation, Kociemba Two-Phase solver, tables, tests and measurements
- [docs/phase-5-report.md](docs/phase-5-report.md) — Phase 5 implementation
  audit: Own Design requirements, corrections, tests, build and screenshots
- [docs/phase-6-report.md](docs/phase-6-report.md) — Phase 6 completion report:
  puzzle catalogue, progress, solver, tests, real-app inspection and screenshots
- [docs/phase-7-report.md](docs/phase-7-report.md) — Phase 7 completion report:
  random scramble generation, original-state reset, saved scrambles, permissions,
  tests, real-app inspection and screenshots
- [Mau Cube — Master Project Specification.md](Mau%20Cube%20%E2%80%94%20Master%20Project%20Specification.md)
  — authoritative specification

## Project structure

```
src/
  main/        Electron main process (window, lifecycle, IPC handlers)
  preload/     Sandboxed context bridge (window.mauCube)
  renderer/    React frontend
  shared/      Types and IPC contracts shared by both sides
  services/    Application services (main process)
  database/    SQLite connection, migrations, repositories
  engine/      Pure cube engine: faces, cubies, moves, state utilities
  solver/      Kociemba Two-Phase solver and coordinate/pruning tables
  features/    Feature modules (Phases 5–7)
  utils/       Shared utilities
tests/         Automated tests
docs/          Documentation
scripts/       Development scripts
```
