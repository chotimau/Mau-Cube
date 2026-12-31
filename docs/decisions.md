# Mau Cube — Technical Decisions (Phases 1–2)

This file records important technical decisions and their reasons.
Open decisions from the Master Specification (Section 16) stay open; they are
listed at the end and are not invented here.

## D1. Electron 45, React 19, TypeScript 5.9

These match the proposed stack in Master Specification Section 2.2.
TypeScript 5.9 is used instead of TypeScript 7 because the lint tool chain
(`typescript-eslint` 8) supports TypeScript below 6.1.

## D2. SQLite through the built-in `node:sqlite` module

Electron 45 bundles Node 24, which includes `node:sqlite`. This removes the
need for a native module such as `better-sqlite3`.

- No ABI rebuild step for Electron on Windows or Linux.
- No C++ build tools for developers.
- Same SQLite file format.

Concern: `node:sqlite` is newer than `better-sqlite3`. Node marked it stable in
late 2026, but its API may still change. All database access is kept inside
`src/database/` so the engine can be swapped without a restructuring.
This is a new implementation detail, not a change to the specification.

## D3. Build without an Electron bundler

The desktop code compiles with plain `tsc` to CommonJS in `dist/`. The
frontend builds with Vite into `dist/renderer/`. This avoids an extra tool
such as `electron-vite` and keeps each step easy to inspect.

Note: Vite must never bundle `node:sqlite`. Desktop code is compiled by `tsc`,
so Vite does not process it.

## D4. Sandboxed preload with a narrow API

The preload runs with `sandbox: true`. A sandboxed preload cannot require
relative files at runtime, so it repeats IPC channel names as literals and
type-checks them against the shared `IpcChannelName` type. Each IPC handler
returns plain data. The frontend gets no operating-system access.

## D5. Production Content-Security-Policy

The CSP meta tag is added only at build time (`vite.config.ts`). The Vite dev
server injects inline scripts for hot reload, which a strict CSP would block.
Packaged builds get a strict policy: `default-src 'self'`, no inline scripts,
no remote origins.

## D6. Database migrations, no domain schema yet

`schema_migrations` is the only table in Phase 1, created by the migration
runner. `MIGRATIONS` is empty. Domain tables wait for their phases so that no
schema is invented before requirements are final.

## D7. Database failure does not stop startup

If the database cannot open, the error is logged and the window still opens.
The frontend shows the database as not available.

## D8. Provisional packaging

`electron-builder.yml` has a basic Windows NSIS and Linux AppImage target.
It is a starting point only. It has not been tested in Phase 1.

## D9. Hash routing without a router library (Phase 2)

Routes are a small typed table in `src/renderer/src/navigation/routes.ts`.
The app reads `window.location.hash` through `useHashRoute` and links use
normal anchors. This works in the Vite dev server and when Electron loads
`index.html` from disk. It adds no runtime dependency.

## D10. Design tokens in CSS variables (Phase 2)

All colours, fonts, spacing and radius values live in
`src/renderer/src/styles/tokens.css`. The graphite surfaces, muted cube colours,
Bahnschrift/Segoe UI/Cascadia Mono font stacks and their HEX values are a
**Phase 2 proposal**. Final HEX values and typography are still open decisions
(Section 16); see `docs/phase-2-report.md`.

## D11. Admin entry visible as Restricted until Phase 7 (Phase 2)

The Admin route has `access: 'administrator'` and sits in its own sidebar group
with a lock and a Restricted badge. Because no accounts exist, the route shows
an access gate page and no admin tools. The session access is fixed to `guest`
in `navigation/accountAccess.ts`; there is no client-side switch to change it.

The interface access check is not security. Phase 7 must supply the real
access level from the desktop process and enforce permissions there.

## D12. jsdom and React Testing Library for UI tests (Phase 2)

`jsdom` and `@testing-library/react` are dev dependencies. They let Vitest
render the real React shell, click navigation links and check active states and
the Admin dialog. No runtime dependency was added. Screenshots and window
resize checks were done manually against the built Electron app.

## Open decisions (from Master Specification Section 16)

None of these are finally decided in Phase 1. Phase 2 proposes values for
colour HEX values and typography in `docs/phase-2-report.md`; they need
approval.

- Saved-design limit (10 or 12)
- Final colour HEX values
- Typography
- Mouse gestures
- Keyboard mappings
- Solver optimisation metric
- Solution duration estimation method
- Admin dashboard layout
- Remote reporting provider and its hosting
- Backup frequency and retention
- Final Windows and Linux packaging details

Items not yet fixed in Phase 1 that need confirmation later:

- Application identifier `com.maucube.app` in `electron-builder.yml`
- Database file name `mau-cube.db`
- Backup and recovery approach (recommended for a later phase, with the
  database foundation)
