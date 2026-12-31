# Phase 1 — Foundation and Architecture: Completion Report

Status: awaiting approval. Phase 2 has not started.

## Implemented

- Electron 45 desktop shell with secure defaults (context isolation, sandbox,
  no renderer Node integration, navigation and permission blocking).
- React 19 + TypeScript 5.9 + Vite 8 frontend. Phase 1 foundation view shows
  application info, bridge status and database status.
- Sandboxed preload bridge (`window.mauCube`) with two typed IPC channels.
- SQLite foundation using built-in `node:sqlite`: connection manager, WAL,
  foreign keys, migration runner with `schema_migrations`, error types.
- Tooling: TypeScript configs, ESLint, Prettier, Vitest, dev launcher, build
  scripts, provisional electron-builder config, `.gitignore`.
- Documentation: README, architecture, database, development, decisions.

## Verification performed (Windows 11, Node 24.21, npm 11.19)

| Check | Result |
|---|---|
| `npm install` | 423 packages, exit 0. Electron binary downloaded separately. |
| `npm run typecheck` | Pass |
| `npm test` | 2 files, 19 tests passed |
| `npm run lint` | Pass |
| `npm run format:check` | Pass |
| `npm run build` | Pass (main, preload, renderer) |
| Packaged-mode launch | Window opened; React view rendered; bridge connected; `window.require` and `window.process` are undefined; database ready at `%APPDATA%/Mau Cube/mau-cube.db` |
| Database on disk | `schema_migrations` table exists; journal mode WAL |
| `npm run dev` | Vite on 127.0.0.1:5173, Electron started, database ready |

## Known limitations and concerns

- `node:sqlite` is newer than `better-sqlite3`; its API may change. All SQLite
  access is isolated in `src/database/`.
- The preload repeats IPC channel names as literals because it runs sandboxed.
  Keep them equal to `src/shared/ipc.ts`.
- Main-process code has no hot reload. Restart `npm run dev` after changing it.
- Electron binary download was slow on the test network.
- `electron-builder install-app-deps` warns about `electron-winstaller` install
  scripts; packaging was not run.
- No Linux testing was done. Linux concerns: Linux needs a sandbox-capable
  environment (user namespaces or `--no-sandbox` in restricted setups), and
  native Linux installers cannot be built from Windows. The database path uses
  Electron `userData` (`~/.config/Mau Cube/`), which works on Linux.
- Packaging configuration is provisional.

## Deviations from the specification

None to the confirmed requirements. New implementation choices:
built-in `node:sqlite`, plain `tsc` + Vite without an Electron bundler,
production-only CSP, and an empty initial migration list.

## Before Phase 1 is complete

1. User approval of the technical decisions in `docs/decisions.md`.
2. Optional: confirm application identifier `com.maucube.app`.
