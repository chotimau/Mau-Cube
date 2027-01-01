# Phase 6 — Puzzles: Completion Report

Status: complete within Phase 6 scope; Phase 7 has not started.

This report covers the Phase 6 Puzzles implementation, its architecture,
tests, production build and the inspection of the built desktop application.

## Requirement classification

| Requirement | Status |
|---|---|
| Fixed predefined puzzle catalogue with stable IDs and reproducible scrambles | PASS |
| Manual Easy / Medium / Hard classification, independent of move count | PASS |
| Catalogue UI with categories, names, indicators, previews and filtering | PASS |
| Shared interactive cube with rotation, turns, keyboard and no second engine | PASS |
| Separate per-puzzle progress, move history, completion and timestamp | PASS |
| Save, resume and discard choices for unfinished puzzles | PASS |
| Guest restrictions enforced in the service layer and interface | PASS |
| Reset to the original puzzle with warning and progress update | PASS |
| Reuse of the Phase 4 Kociemba solver with notation, move count and duration | PASS |
| Database migration 2, repository and desktop-side validation | PASS |
| Original puzzle immutability and progress/definition separation | PASS |
| Automated tests, typecheck, formatting, lint and production build | PASS |
| Built desktop application inspection and screenshots | PASS |
| Catalogue loading-state flash fixed during work | FIXED |
| Leave dialog button wrapping fixed during work | FIXED |
| Registered access in the default packaged application | BLOCKED (Phase 7 accounts) |

No Phase 6 requirement is INCOMPLETE. The single BLOCKED item is the
production account dependency described in sections 8 and 14.

## 1. Architecture

Phase 6 keeps the existing three-layer Mau Cube architecture and adds no
runtime dependency.

- **Shared contracts:** `src/shared/puzzles.ts` defines the frozen predefined
  catalogue, difficulty order and labels, `PredefinedPuzzle`,
  `PuzzleProgressDraft`, `PuzzleProgress`, result/error types, the move-history
  limit and runtime draft-shape validation.
- **Desktop process:**
  - `src/services/puzzleService.ts` enforces registered access and validates
    progress before any storage operation.
  - Migration 2 in `src/database/migrations.ts` creates `puzzle_progress`;
    `src/database/repositories/puzzleRepository.ts` owns all SQL for it.
  - `src/main/ipc.ts` and `src/preload/index.ts` expose three channels:
    `puzzles:progress-list`, `puzzles:progress-save`, `puzzles:progress-clear`.
    `src/shared/ipc.ts` and `src/shared/api.ts` declare the channel names and
    typed bridge methods.
- **Renderer:**
  - `features/puzzles/puzzleApi.ts` wraps the bridge; `puzzleSession.ts` holds
    pure session helpers.
  - `features/cube/useCubeSolver.ts` and `components/cube/SolutionPanel.tsx`
    were extracted from the Phase 5 Design page and are now shared by Own
    Design and Puzzles. There is one solver integration, not two.
  - `components/cube/CubeMiniNet.tsx` was extracted from `DesignLibrary` and
    reused for puzzle card previews.
  - `navigation/navigationGuard.ts` and an update to `hooks/useHashRoute.ts`
    let Puzzles intercept in-app navigation while an unfinished puzzle is
    active.
  - `pages/PuzzlesPage.tsx` and `styles/puzzles.css` implement the catalogue and
    active puzzle screen using the existing layout, buttons, dialog, tokens
    and cube components.
- **Original cube engine, validation, Kociemba solver and `CubePanel`:** reused
  unchanged in behaviour. `CubePanel` only gained the optional
  `showResetCube` prop so the Puzzles page can show its own guarded reset.

## 2. Puzzle catalogue and definitions

`src/shared/puzzles.ts` holds the complete catalogue as static, frozen data.
`PUZZLES` and each entry are frozen; nothing is generated when the page loads
and the definitions are never written to the database.

| ID | Name | Difficulty | Scramble |
|---|---|---|---|
| `easy-first-turn` | First Turn | Easy | `R` |
| `easy-right-trigger` | Right Trigger | Easy | `R U R'` |
| `easy-four-move-trigger` | Four Move Trigger | Easy | `R U R' U'` |
| `medium-three-face-start` | Three Face Start | Medium | `F U R` |
| `medium-middle-mix` | Middle Mix | Medium | `R2 U F'` |
| `medium-corner-turn` | Corner Turn | Medium | `F R U R' U' F'` |
| `hard-edge-tangle` | Edge Tangle | Hard | `R U R' U' F' U' F` |
| `hard-mixed-shuffle` | Mixed Shuffle | Hard | `U R F' L2 D B' R U2 F` |
| `hard-full-mix` | Full Mix | Hard | `F R U2 B' L D2 R' F2 U' L' B R2` |

Each entry stores its ID, name, difficulty, reproducible scramble notation,
fixed 54-character original facelets in U/R/F/D/L/B order and a short
description. The stored facelets were verified to equal
`applyAlgorithm(solved, scramble)` and to be a legal cube; a test checks every
entry, and `PuzzleService` uses the stored facelets plus the stored move list
to reject inconsistent saved progress. Original definitions are never changed
by playing, saving, resetting or reopening.

## 3. Difficulty classification

Difficulty is a manual label on each catalogue entry, not an algorithm. There
are three categories with three puzzles each, displayed in order Easy, Medium,
Hard. The interface explains that puzzles are grouped by how they feel to
solve, not by move count. The catalogue deliberately makes this visible:
Easy "Four Move Trigger" has four moves, while Medium "Three Face Start" has
three moves on three different faces. Classification considers pattern
familiarity, recognition and planning, and is changed by editing the single
`difficulty` value in `src/shared/puzzles.ts`.

## 4. Interface implementation

- **Catalogue:** `PuzzlesPage` shows the existing `PageHeader` and a filter bar
  with `All (9)`, `Easy (3)`, `Medium (3)` and `Hard (3)`. Each category has a
  heading, a short description, a coloured difficulty badge and a two-column
  card grid (one column below 1000 px). Cards show the puzzle name, badge,
  description, scramble notation, optional progress status and a
  `Start puzzle` / `Resume puzzle` / `Open puzzle` button.
- **Previews:** every card shows `CubeMiniNet`, the existing six-colour
  mini-net preview reused from Own Design, rendered from the original
  scrambled facelets. There are 54 stickers per preview (9 previews in the
  built catalogue).
- **Active puzzle:** opens with the puzzle name, difficulty and description,
  the shared `CubePanel` in the standard stage (view rotation, drag/keyboard
  face turns and Reset view) and a side panel with scramble, status, action
  buttons and move history. `CubePanel`'s own reset button is hidden in this
  mode; the page supplies `Reset to original puzzle`, `Solve cube` and
  `Leave puzzle`. The existing keyboard controls (U D L R F B, Shift for
  inverse) work through the shared cube.
- **Visual identity:** the new page uses existing layout components, tokens,
  button and dialog components and card styling; no existing page was
  redesigned.
- **Fixed during work:** the leave dialog at the original 540 px width wrapped
  button labels onto two lines. `Dialog` gained an optional `className`, the
  leave dialog uses `dialog--wide` (680 px, capped to the viewport) and dialog
  footer buttons no longer wrap internally. Measured in the built app: one row
  of 36 px buttons with no overflow.

## 5. Original-state and progress separation

The original puzzle lives only in the frozen catalogue. User progress is a
separate object and database row keyed by `puzzle_id`:

- Renderer session state: current `CubeState`, move history, completion,
  restored flag and original puzzle reference.
- Saved progress: `puzzleId`, `currentFacelets`, `moves`, derived `completed`
  and `updatedAt`. It never stores or changes the original definition.
- `CubeState` cubie data is not saved separately; it is reconstructed from
  facelets through the engine. The database stores the 54-character facelets
  and the move array (required for history and consistency checking), not a
  second cubie representation.
- `PuzzleService` validates that the facelets form a legal cube and that
  applying the move history to the fixed original puzzle yields exactly the
  stored facelets. Completion is derived with `isSolved`, not trusted from the
  renderer.

## 6. Save, resume, discard and reset behaviour

- **Registered auto-save:** each move or cube change triggers a save through a
  serialized promise chain, so quick moves do not race and saved progress
  survives closing the window. Saved cards show `In progress · N moves ·
  Updated <date/time>` or `Completed`.
- **Leaving an unfinished puzzle:** the `Leave puzzle` button and in-app
  navigation links (including sidebar links) open `Leave "<name>"?`. Visible
  `Discard progress` and `Save progress` choices are explained. `Keep solving`
  closes the dialog. Registered users get `Discard progress and leave` and
  `Save progress and leave`; saving waits for the write before navigating.
  Nothing is discarded silently.
- **Resume:** opening a puzzle with saved progress restores the exact cube
  state and move history and shows `Restored your saved progress.` A completed
  saved puzzle opens solved with `Completed` status; reset is still available.
- **Discard:** clears the saved row for that puzzle, ends the session and
  returns to the catalogue; the puzzle then opens from its original scramble.
- **Guest leave:** the dialog explains that guest sessions are temporary and
  the puzzle will open again from its original scramble. Only `Keep solving`
  and `Discard progress and leave` are shown; there is no save option.
- **Reset:** `Reset to original puzzle` is disabled when no moves have been
  made. Otherwise it opens `Reset "<name>"?`, warns that the original scramble
  is restored exactly and move history/saved progress is cleared, and offers
  `Keep solving` or `Reset and discard progress`. Confirming restores the exact
  original facelets, clears move history and the solver result, clears saved
  progress for registered users (and updates the catalogue card) and shows a
  confirmation message. Reset works after saving partial progress.
- **Fixed during work:** registered progress loading previously passed through
  a render where the catalogue showed no progress before the load started.
  Loading is now tied to the current access level (`progressLoadedFor`), so
  cards show the loading message until the saved progress for that access
  level arrives.

## 7. Solver integration

Puzzles uses the existing Kociemba solver through `useCubeSolver`, the shared
hook now also used by Design. `Solve cube` passes the current cube to
`solveCubeAsync`, which validates the cube, calculates a solution and verifies
it on a clone. `SolutionPanel` displays `Solution ready`, the complete
notation, the move count and the duration, plus the existing note that
Kociemba solutions are usually short but not guaranteed to be the shortest.
The solution is not auto-played (no playback component exists; none was
added). Manual turns clear a stale solution and show `The cube changed. Solve
again for a new solution.` Reset clears the solver result. Calculating a
solution does not change the cube or the original puzzle.

## 8. Guest restrictions

- Guests can browse all puzzles and filter by difficulty, start puzzles, make
  manual turns, rotate the view, request automatic solutions and reset
  puzzles.
- Guests cannot save or resume progress. The catalogue renders immediately
  with the note that guest progress cannot be saved until accounts arrive in
  Phase 7; guest sessions are in-memory only. The leave dialog offers no save
  action and explains that leaving ends the temporary session.
- Restrictions are enforced in `PuzzleService` on the desktop side: list,
  save and clear return `ACCESS_DENIED` for guest access, independent of the
  interface. This was verified by service tests and by calling the bridge from
  the guest renderer in the built app.
- **Phase 7 dependency:** there is no account system yet, so the default and
  packaged builds resolve to guest and registered progress is unavailable
  there. The registered experience was verified in the unpackaged build with
  the existing documented `MAU_CUBE_DEV_ACCESS=registered` override. No
  temporary account system was invented.

## 9. Database changes

- Migration **2 — `create_puzzle_progress`** adds:
  `puzzle_progress(puzzle_id TEXT PRIMARY KEY, current_facelets TEXT NOT NULL,
  moves TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0 CHECK (completed
  IN (0, 1)), updated_at TEXT NOT NULL)`.
- `PuzzleProgressRepository` provides list (newest updated first, then puzzle
  id), get, upsert save and clear. Malformed move JSON is treated as no
  progress. The repository uses the existing connection, transaction and
  `DatabaseError` abstractions.
- Original puzzle definitions are not stored in the database. No cloud or
  network dependency was added.
- Schema version in the built app and tests is now **2**. Existing tests that
  asserted schema version 1 or table lists were updated.

## 10. Tests and results

Final check run:

| Check | Result |
|---|---|
| `npm run format:check` | Pass |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass |
| `npm test` | Pass — 15 test files, 191 tests |
| `npm run build` | Pass |

New test files (25 tests):

- `tests/puzzles.test.ts` (7 tests): catalogue loading, nine unique stable
  IDs, three per difficulty, filter helper, scramble notation, reproducible
  scrambles matching stored originals, legal and consistent facelets, frozen
  catalogue immutability and progress draft shape validation.
- `tests/puzzle-store.test.ts` (9 tests): session access resolution for
  puzzles, migration 2 and `puzzle_progress` schema, save/list/get/clear,
  replacement and ordering, timestamp and completion derivation, rejection of
  invalid input, unknown puzzles and inconsistent state, guest denials,
  original definition immutability, and persistence across closed/reopened
  database managers.
- `tests/puzzles-ui.test.tsx` (9 tests): catalogue categories, names, badges,
  previews and difficulty filtering; saved-progress cards; starting a puzzle
  with exact original facelets and manual turns; real Kociemba solver
  integration (notation, move count, duration, stale-solution clearing);
  reset warning, cancel and exact restore; leave save/resume/discard including
  simulated app restart; guest play/solve/reset and save restrictions; and the
  navigation guard with cancel and discard paths.

Existing tests updated for the new schema version, migration table list and
bridge methods: `tests/database.test.ts`, `tests/system-service.test.ts`,
`tests/design-store.test.ts`, `tests/ui.test.tsx` and
`tests/own-design.test.tsx`. No existing tests were removed.

Failures found during this phase's own development were fixed at their cause:
a sticker-swap test that changed nothing (two identical U stickers) was
corrected to swap different stickers, and the progress-loading race described
in section 6 was fixed in `PuzzlesPage`.

Production build output: `dist/renderer/index.html` (0.66 kB),
`dist/renderer/assets/index-DrlHwGAl.css` (33.70 kB) and
`dist/renderer/assets/index-BlvwWUB0.js` (882.70 kB, gzip 237.84 kB). Vite's
existing >500 kB chunk-size warning remains; no code splitting was introduced
and no dependency was added.

## 11. Actual application inspection

The built application was launched with isolated temporary user-data
directories so the normal user database was untouched: one instance with
`MAU_CUBE_DEV_ACCESS=registered`, one with `MAU_CUBE_DEV_ACCESS=guest`. Both
logged `schema version 2`.

- **Catalogue:** nine cards in three categories, nine mini-net previews and
  486 stickers (9 × 54). Filters: `Medium (3)` showed exactly Three Face Start,
  Middle Mix and Corner Turn. Registered progress loaded with no loading
  flash.
- **Active puzzle and manual turns:** opened Right Trigger with real WebGL
  (`canvas.cube-canvas` 388 × 339, status `Cube ready`), original status
  `Original puzzle — no moves yet.` and the shared stage's Reset view button.
  A keyboard `u` turn produced move history `U`, status `In progress · 1 move`
  and automatically saved a database row with facelets
  `FUUFUULUUBLLBRRURRBRRFFUFFFDDRDDDDDDRRULLLLLLFFDBBBBBB`, moves `["U"]` and
  `completed: false`.
- **Solver:** `Solve cube` on the turned Right Trigger returned `Solution
  ready`, `4 moves · 990 ms`, notation `U' R U' R'`. The guest instance
  returned the same notation on the same state in 1298 ms. The solution did
  not change the cube or its saved state.
- **Leave and save:** the registered leave dialog showed both choices; `Save
  progress and leave` returned to the catalogue with the card showing
  `Resume puzzle` and `In progress · 1 move · Updated 01 Jan 2027, 11:37`.
  Measured dialog width 680 px, buttons 36 px high, no footer overflow.
- **Restore and restart:** reopening Right Trigger restored `In progress · 1
  move` with history `U`. A fresh process on the same data directory and a
  page reload both showed `Resume puzzle` with the saved status; the puzzle
  definition stayed unchanged.
- **Reset:** after a turn on Three Face Start, `Reset to original puzzle`
  opened `Reset "Three Face Start"?`; confirming showed `Restored the original
  puzzle and cleared your saved progress.`, emptied move history, returned
  status to `Original puzzle — no moves yet.` and removed the saved progress
  row.
- **Guest:** the guest instance showed the guest note, offered `Start puzzle`
  on all cards, allowed manual turns, solver and reset, and its leave dialog
  had no Save button (680 px wide, two buttons). After leaving, the card
  returned to `Start puzzle` and `listPuzzleProgress` returned `ACCESS_DENIED`
  with the registered-only message.
- **Compact layout:** at 850 × 640 the active puzzle used the 72 px icon rail,
  the cube canvas was 685 × 339 and the page had no horizontal overflow
  (`scrollWidth = clientWidth = 850`). The catalogue became a single 720 px
  column (cards from x = 96 to 816), the filter bar fit and there was no
  horizontal overflow; both layouts scroll vertically.
- **Console:** no application runtime errors. The only logged message was the
  pre-existing CSP meta warning about `frame-ancestors`.

## 12. Screenshots

All new screenshots are in `docs/screenshots/`:

| File | Shows |
|---|---|
| `puzzles-catalogue.png` | Full registered catalogue with categories and previews |
| `puzzles-filter-medium.png` | Medium filter active with three Medium puzzles |
| `puzzles-active.png` | Active Right Trigger puzzle on the shared cube |
| `puzzles-progress.png` | Manual move `U`, history, status and enabled reset |
| `puzzles-solution.png` | Calculated solution with notation, move count and duration |
| `puzzles-leave-dialog.png` | Registered leave dialog with discard and save choices |
| `puzzles-catalogue-resume.png` | Catalogue card showing in-progress resume state |
| `puzzles-reset-dialog.png` | Reset warning on Three Face Start |
| `puzzles-compact.png` | Compact 850 × 640 active puzzle layout |
| `puzzles-compact-catalogue.png` | Compact 850 × 640 catalogue layout |
| `puzzles-guest-catalogue.png` | Guest catalogue note and Start buttons |
| `puzzles-guest-active.png` | Guest active puzzle with temporary-session note |
| `puzzles-guest-solution.png` | Guest calculated solution |
| `puzzles-guest-leave-dialog.png` | Guest leave dialog without save option |

## 13. Known limitations

- **Registered access depends on Phase 7 accounts.** Packaged/default builds
  are guest until then; the development override is for unpackaged inspection
  only.
- **Solver output.** Kociemba is not guaranteed to return the shortest
  solution; this is stated in the interface. Solutions are shown as notation
  and are not auto-played, because no reusable playback component exists and
  Phase 6 does not require full playback.
- **Auto-save timing.** Registered progress is saved asynchronously after each
  move. If the application is killed in the same instant as a move, the last
  move may not have reached SQLite; `Save progress and leave` waits for the
  queued save before navigating.
- **Sidebar link on the active puzzle.** The Puzzles sidebar link points to
  the current route, so it does not leave an open puzzle; `Leave puzzle`
  returns to the catalogue. Other in-app links are guarded.
- **Compact layout.** The 850 × 640 active view stacks vertically and requires
  scrolling to reach the details panel; no horizontal overflow was observed.
- **Performance.** The renderer bundle includes Three.js and the solver and
  triggers Vite's existing 500 kB warning. The first solver call in a process
  builds cached tables and takes around 1 second.
- **Random Scramble not included.** It remains for a later phase; the
  Scramble page wording now says "later phase" instead of "Phase 6".
- **Completed state display.** A completed puzzle keeps its solved cube and
  `Completed` progress label until reset or further moves; reset discards that
  completion record like any other saved progress.

## 14. Remaining incomplete requirements

No Phase 6 requirement is incomplete. The registered-user experience is fully
implemented, tested and inspected under the existing development access
override, but it is **BLOCKED for default/packaged use until Phase 7 supplies
real accounts and sign-in**, which must replace the development resolver while
keeping the same service-level permission checks.

Phase 7 work has not been started. The Phase 6 checkpoint was committed
separately on the existing branch. No AI agent names or `Co-authored-by`
trailers were added; the existing human Git identity
(`Faiz Alam <faizalam45902@gmail.com>`) is used for the commit.
