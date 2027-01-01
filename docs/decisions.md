# Mau Cube — Technical Decisions (Phases 1–7)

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

The interface access check is not security. An accounts phase must supply
the real signed-in access level from the desktop process and enforce
permissions there; the desktop services already enforce permissions for each
domain.

## D12. jsdom and React Testing Library for UI tests (Phase 2)

`jsdom` and `@testing-library/react` are dev dependencies. They let Vitest
render the real React shell, click navigation links and check active states and
the Admin dialog. No runtime dependency was added. Screenshots and window
resize checks were done manually against the built Electron app.

## D13. Cubie representation with Kociemba conventions (Phase 3)

`CubeState` keeps corner and edge permutations and orientations (`cp`, `co`,
`ep`, `eo`) using the Kociemba piece orders (URF…DRB, UR…BR). Centres are fixed.
Facelets are derived with `toFacelets`; serialisation is the 54-character
facelet string in U, R, F, D, L, B order. This gives the Phase 4 solver and the
Phase 5 design validation a direct, standard input format.

All engine functions are pure and return new states. The engine has no Three.js
or React imports.

## D14. Axis-aligned 3D cube with an orbiting camera (Phase 3)

The cube stays in its mathematical orientation (+X = R, +Y = U, +Z = F) and
the camera orbits around it. Cube coordinates therefore equal world
coordinates for raycasting and drag math. The model is rebuilt from state:
26 dark plastic cubies and 54 rounded stickers, with sticker colour from
`toFacelets(state)`. During a turn, the nine cubies of the layer sit in a pivot
group and rotate; when the animation ends the move is committed to the engine
and colours update from the new state.

## D15. Mouse gestures (Phase 3 proposal)

- Left-drag on a sticker turns that face (one move per drag, 8 px threshold).
- Left-drag on the background or right-drag anywhere rotates the view.
- Pitch is clamped; Reset view returns to the default angle; Reset cube restores
  the solved cube.

Accidental face turns are avoided by the separate background/right-drag gesture,
the drag threshold, and rejecting face drags while a turn is animating. The
mouse gesture convention is an open decision (Section 16); these values need
approval.

## D16. Keyboard mapping and turn scheduler (Phase 3 proposal)

When the cube stage has focus: U D L R F B turn clockwise; Shift + key turns
counterclockwise; pressing the same key twice gives a double turn. Ctrl, Alt,
Meta and key repeat are ignored. Editable targets are ignored, and the listener
only exists on the cube stage, so keys for other interface elements never
turn the cube. Keyboard moves queue in order; pointer moves are rejected while
a turn is active. The engine state changes only in `TurnScheduler.completeTurn()`,
which the scene calls when the animation finishes. With reduced motion the
turn completes immediately. The keyboard mapping is an open decision
(Section 16) and needs approval.

## D17. Cube colours come from CSS tokens (Phase 3)

`readCubePalette()` reads the six `--cube-*` variables from `tokens.css` and the
new `--cube-plastic` variable for the dark cubie bodies. There is no separate
colour table in the 3D code.

## D18. Kociemba coordinates on the existing CubeState (Phase 4)

The solver uses the engine's `CubeState` directly. It adds no second cube
state representation. Standard Kociemba coordinates are derived from it:
corner twist (2187), edge flip (2048) and E-slice edge positions (495) for
phase 1; corner permutation (40320), U/D edge permutation (40320) and E-slice
permutation (24) for phase 2. Permutations use Lehmer codes.

## D19. Cached tables built lazily (Phase 4)

Move tables and four pruning tables (twist-slice, flip-slice, corner-slice,
edge-slice) are built on first use and kept in one module-level cache shared by
all solves, about 5.8 MB in typed arrays. Building takes about 0.6–0.9 s in
Node.js on the development machine, and longer in a vitest worker. The
synchronous `getSolverTables()` builds all tables at once. The asynchronous
`getSolverTablesAsync()` yields between table builds so the first call from the
interface does not block for the whole setup. Trade-off: memory and one-time
setup are paid for fast repeated solves. Tables are not written to disk.

## D20. Two-phase search with configurable limits (Phase 4 proposal)

The search is iterative deepening (IDA*) on the phase-1 depth, with an optimal
phase-2 IDA* for each phase-1 candidate. The search keeps the shortest total
solution found. Defaults: time limit 1500 ms, phase-1 depth 12, phase-2 depth
18, at most 8 phase-1 candidates. `deterministic: true` removes the time
limit so repeated calls give the same result. The asynchronous entry point
yields about every 8 ms of search work. These defaults and the HTM move-count
convention are a Phase 4 proposal for the open solver optimisation metric in
Section 16 and need approval. Kociemba's algorithm is not claimed to return a
globally shortest solution.

## D21. Solver verification on a clone (Phase 4)

Every successful solution is applied to a clone of the validated cube using
the engine's own move functions and checked with `isSolved`. A mismatch
returns `INTERNAL_VERIFICATION_FAILED`. The input state is never changed.

## D22. Shared access contract with a development override (Phase 5)

`src/shared/access.ts` defines the three access levels and
`canUseRegisteredFeatures`. The desktop process resolves the session level in
`sessionService.ts`: packaged builds always return `guest`; unpackaged builds
return `guest` unless `MAU_CUBE_DEV_ACCESS` names `registered`, `administrator`
or `guest`. This lets Phase 5 be inspected without inventing accounts before
Phase 7. The level is exposed through `session:get-access`, but permissions are
enforced in `DesignService` on the desktop side, not in the interface. The
accounts phase will replace the resolver with the real account session and
keep the same service checks.

## D23. Own Design storage: facelets only, progress kept separate (Phase 5)

Saved designs store only their 54-character facelet string and derive cube
state when opened. Unfinished work uses one separate `design_progress` row
that is replaced on each change; it is never listed as a saved design. The
renderer only saves a draft once it contains real work (stickers, a name or a
saved-design reference), so discarding clears progress and a blank editor does
not later appear as "restored" work. Library capacity comes from
`DESIGN_LIBRARY_LIMIT` (12) and is configurable through the design service; a
new design is refused with a clear message when full and never overwrites an
existing entry. Editing an opened saved design updates the same id.

## D24. Static curated puzzle catalogue (Phase 6)

`src/shared/puzzles.ts` holds the complete predefined catalogue as frozen data:
three Easy, three Medium and three Hard puzzles. Each entry has a stable id,
name, hand-assigned difficulty, reproducible scramble notation, fixed
54-character original facelets and a description. Nothing is generated when
the page loads, and original definitions are never stored in the database or
changed by play. Difficulty is deliberately manual: for example, Easy "Four
Move Trigger" has four moves while Medium "Three Face Start" has three, so
move count is not the classifying measure. Reclassifying a puzzle is a one-line
change to its `difficulty` value. The initial nine-puzzle set is a Phase 6
product choice that can be extended by editing the static list.

## D25. Puzzle progress stores facelets and moves only (Phase 6)

Migration 2 creates `puzzle_progress` keyed by the stable puzzle id. A row
holds `current_facelets`, the JSON move array, a derived `completed` flag and
`updated_at`; the original puzzle definition remains in the static catalogue.
`PuzzleService` rebuilds the current cube from the original and the moves,
requires the result to equal `current_facelets`, validates that the cube is
legal, and enforces registered access on the desktop side for list, save and
clear. The renderer auto-saves registered progress on each move through a
serialized promise chain and keeps guest sessions in memory only.

## D26. Shared solver hook and solution panel; navigation guard (Phase 6)

The Phase 5 Design page solver integration was extracted into
`features/cube/useCubeSolver.ts` and `components/cube/SolutionPanel.tsx` and
shared by Own Design and Puzzles, so both use the same Kociemba entry point,
validation, stale-solution clearing and notation/move-count/duration display.
There is no playback; the solution is shown as notation. `CubeMiniNet` was
extracted from the Own Design library so puzzle cards reuse the existing
mini-net preview. In-app navigation is guarded by a small module
(`navigation/navigationGuard.ts`) consulted by `useHashRoute`, which restores
the current hash and opens the leave dialog when an unfinished puzzle would be
lost.

## D27. Random scramble generation in a pure module (Phase 7)

`src/scramble/generator.ts` is pure TypeScript with no React or Three.js
imports. A scramble is a random sequence of standard face turns applied to a
solved cube with the existing engine (`applyMoves`), so every result is a
legally reachable state and the engine remains the only cube-state
representation. The default length is 20 moves (maximum 100), all 18 standard
moves are possible and two consecutive moves never share an axis to avoid
obvious cancelling patterns. The generator does not classify or filter by
difficulty, and `random`/`length` are injectable for tests. Each active session
keeps its immutable original state from this generation; reset restores that
state and notation without generating a new scramble.

## D28. Saved scrambles use a separate table and migration 3 (Phase 7)

Explicitly saved scrambles use their own `saved_scrambles` table (migration 3)
and `ScrambleService`/`ScrambleRepository` instead of sharing `designs`. This
keeps design-library entries separate from random scrambles while reusing the
saved-design conventions: shared name rules and `DESIGN_LIBRARY_LIMIT` (12 by
default, configurable), registered-only access, no automatic overwrite, a
transactional limit check and the same open/rename/delete model. A row stores
the name, reproducible notation, exact original facelets and timestamps; cube
state is derived with the engine. The service validates legality with
`validateFacelets` and requires the notation to reproduce the stored facelets,
so a saved scramble can always be reopened exactly. Generating a new scramble
never writes to this table, and saving is always explicit.

## D29. Shared cube, solver and library UI with scramble wording (Phase 7)

The Random Scramble page reuses `CubePanel` (with `showResetCube={false}` and
its own guarded reset), `useCubeSolver`, `SolutionPanel` and `CubeMiniNet`.
`DesignLibrary` is generic over the saved entry type and accepts optional
wording props, so Own Design keeps its existing defaults while saved scrambles
get their own labels and empty state. Each session freezes the original generated state
and notation; saving after manual moves still stores the original generated
configuration, never the manual moves. The task brief defined Phase 7 as
Random Scramble; accounts, sign-in and administration remain unimplemented and
the existing Admin entry stays Restricted.

## Open decisions (from Master Specification Section 16)

None of these are finally decided in Phase 1. Phase 2 proposes values for
colour HEX values and typography in `docs/phase-2-report.md`; they need
approval. Phase 3 proposes mouse gestures and keyboard mappings in
`docs/phase-3-report.md`; they also need approval. Phase 4 proposes solver
defaults and the HTM move-count convention in `docs/phase-4-report.md`; they
also need approval. Phase 5 implements a configurable library limit with 12 as
the initial default; the final value is still open. Phase 6 uses the three
manual difficulty labels and the initial nine-puzzle catalogue; both are
editable product data rather than algorithmic rules.

- Saved-design limit (12 is the Phase 5 default; still open)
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
