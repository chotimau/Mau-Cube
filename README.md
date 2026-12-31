# Mau Cube

Interactive Rubik's Cube desktop application for solving, experimenting and learning.
Mau Cube follows the *Mau Cube — Master Project Specification* (v1.0) in this repository.

**Status:** Phase 1 — Foundation and Architecture. The application is a working
desktop shell. It does not have cube, solver or account features yet.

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

The development command opens a desktop window that shows application
information and the local database status.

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
  engine/      Cube engine (Phase 3)
  solver/      Kociemba solver integration (Phase 4)
  features/    Feature modules (Phases 5–7)
  utils/       Shared utilities
tests/         Automated tests
docs/          Documentation
scripts/       Development scripts
```
