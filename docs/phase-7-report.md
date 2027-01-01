# Phase 7 — Random Scramble: Completion Report

Status: complete within the Random Scramble brief; Phase 8 has not started.

This report covers the Phase 7 Random Scramble implementation, architecture,
tests, production build and inspection of the built desktop application.

## Requirement classification

| Requirement | Status |
|---|---|
| Generate a new valid random scramble on request with standard notation | PASS |
| Produce a legally reachable cube state using the existing engine | PASS |
| Display the notation and load the state into the shared 3D cube | PASS |
| Do not classify random scrambles by difficulty | PASS |
| Generating a new scramble replaces the current unsaved scramble | PASS |
| Preserve an immutable original state for each active session | PASS |
| Manual turns, keyboard turns, view rotation and Kociemba solving | PASS |
| Reset to the exact original generated scramble without generating a new one | PASS |
| Explicit save with a user-editable name | PASS |
| Saved scrambles keep the exact original configuration and can be reopened | PASS |
| Rename and delete saved scrambles with saved-design conventions and confirmations | PASS |
| Saved scrambles stay unchanged when a new scramble is generated | PASS |
| Respect the saved-design limit (12) and permission rules | PASS |
| Guest generate, manual solve, automatic solve and reset | PASS |
| Guest cannot persist saved scrambles | PASS |
| Registered save, reopen, rename, delete and retain across restarts | PASS |
| Permissions enforced in the desktop/main process | PASS |
| Dedicated Random Scramble interface reusing existing components | PASS |
| Automated tests, formatting, typecheck, lint and production build | PASS |
| Built desktop application inspection and documentation screenshots | PASS |
| Reset dialog wording typo found during work | FIXED |
| Stale “Phase 7” account wording in guest and Home copy | FIXED |
| Registered saved scrambles in default/packaged builds (accounts) | BLOCKED |

No Phase 7 Random Scramble requirement is INCOMPLETE. The single BLOCKED item
is the production account dependency described in sections 7 and 13.

## 1. Architecture and implementation

Phase 7 follows the existing three-layer Mau Cube architecture and adds no
runtime dependency.

- **Generator:** `src/scramble/generator.ts` (exported from
  `src/scramble/index.ts`) is pure TypeScript with no React or Three.js
  imports.
- **Shared contracts:** `src/shared/scrambles.ts` defines `SavedScramble`
  (extending `SavedDesign` with `scramble`), `ScrambleLibrary`, result/error
  types, name rules re-exported from saved designs and
  `SCRAMBLE_LIBRARY_LIMIT = DESIGN_LIBRARY_LIMIT` (12).
- **Desktop process:**
  - `src/services/scrambleService.ts` enforces registered access, name rules,
    configuration validity and the library limit. It follows the saved-design
    service conventions and runs behind IPC, not inside the renderer.
  - Migration 3 in `src/database/migrations.ts` creates `saved_scrambles`;
    `src/database/repositories/scrambleRepository.ts` owns all SQL and enforces
    the limit in a transaction.
  - `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts` and
    `src/main/ipc.ts` expose `scrambles:list`, `scrambles:create`,
    `scrambles:update` and `scrambles:delete`.
- **Renderer:**
  - `src/renderer/src/features/scramble/scrambleApi.ts` wraps the bridge and
    `scrambleSession.ts` holds pure session helpers (create from a generated
    scramble, append a move, detect modification, reset to the original, open a
    saved scramble).
  - `src/renderer/src/pages/ScramblePage.tsx` and
    `src/renderer/src/styles/scramble.css` implement the dedicated page using
    the existing layout, buttons, dialog, panel, `CubePanel`, `CubeMiniNet`,
    `useCubeSolver` and `SolutionPanel` components.
  - `DesignLibrary` is now generic over the saved entry type and accepts
    optional wording props. Own Design keeps its previous defaults; saved
    scrambles provide their own labels, empty state and description.
- **Reused unchanged in behaviour:** the Phase 3 cube engine, Phase 4
  validation and Kociemba solver, the shared 3D cube and keyboard controls, and
  the existing hash navigation and layout shell. The previous placeholder
  Scramble page was replaced.

## 2. Scramble-generation approach

`generateScramble({ length, random })` creates a random sequence of standard
moves from all 18 face-turn moves (`U D L R F B` with plain, `'` and `2`
turns). It starts from a solved cube and applies the moves in order with the
existing engine (`applyMoves(createSolvedCube(), moves)`), then returns:

- `moves` — the move list in application order;
- `notation` — standard space-separated notation, formatted with
  `formatMoves`;
- `facelets` — the resulting 54-character state in `U, R, F, D, L, B` order,
  produced by `serializeCube`.

Therefore every generated state is legally reachable by construction, and no
second cube-state representation is created. Two consecutive moves never share
a turning axis (U/D, L/R or F/B), which avoids obvious cancelling patterns such
as `R L R'`, while every move and turn type remains possible. The default
length is 20 moves; the maximum is 100; invalid lengths throw `RangeError`.
`random` is injectable for deterministic tests. There is no difficulty
classification, length filter or quality rejection: easy or trivial-looking
results are valid random results. The generator does not mutate shared engine
state or store anything.

## 3. Original-state preservation

`createScrambleSession(generated)` stores an immutable original `CubeState`,
the original facelets and the generated notation for the active session,
alongside the current cube and manual move history.

- Manual drag turns and keyboard turns update only the current state and move
  history; keyboard controls and view rotation come from the existing shared
  `CubePanel`/`CubeScene`.
- Solving uses the current cube state and does not change the original or the
  cube. Manual turns clear a stale solution through the shared solver hook.
- `Reset to original scramble` is disabled until the cube changes. It opens a
  warning dialog explaining that it restores the exact original and does not
  generate a new one. Confirming remounts the shared cube at the exact original
  state and restored notation, clears move history and the solver result, and
  leaves the notation unchanged.
- Generating a new scramble replaces only the active unsaved session. If the
  active session is linked to a saved scramble, the saved row is not changed;
  the message says so explicitly.

## 4. Saved scramble management

Saving is always explicit and requires a non-empty, trimmed name. A new
scramble is saved with its exact original generated facelets and notation even
if the user made manual moves first. After saving, the active session is linked
to that saved entry and `Save changes` updates only the name of the same entry.

`ScrambleService` validates:

- registered access for list, create, update and delete;
- names with the shared saved-design rules (`SCRAMBLE_NAME_MAX_LENGTH`, same as
  designs: 60 characters);
- input shape and positive integer ids;
- cube legality with the existing `validateFacelets`;
- that parsing the notation and applying it to a solved cube with the existing
  engine produces exactly the stored facelets.

Validation failures return typed error codes (`INVALID_NAME`, `INVALID_INPUT`,
`INVALID_SCRAMBLE`, `LIBRARY_FULL`, `NOT_FOUND`, `ACCESS_DENIED`,
`STORAGE_UNAVAILABLE`). The library holds 12 saved scrambles by default
(shared with the saved-design limit and configurable through the service). A
create is refused with a clear message when full and never overwrites an
existing entry; the limit is checked inside the database transaction.

The saved library UI reuses `DesignLibrary`: each card shows a 54-sticker
`CubeMiniNet` preview of the exact original configuration, name, updated time
and `Open`, `Rename` and `Delete` actions. Rename uses `Rename saved scramble`
with `New name`. Delete uses a confirmation dialog (`Delete "<name>"?`) with
`Cancel` and `Delete scramble`; deleting the active saved scramble leaves the
cube as an unsaved copy.

## 5. Guest and registered permissions

Both access levels use the existing `session:get-access` desktop resolver and
`canUseRegisteredFeatures`. No account system was created.

- **Guests** can generate, use the shared cube, make manual/keyboard turns,
  rotate the view, request solutions and reset to the original scramble. They
  see a guest note saying saving needs a registered account and that accounts
  and sign-in are not available yet. No save control or saved-scramble tab is
  shown. `ScrambleService` independently returns `ACCESS_DENIED` for list,
  create, update and delete, so hiding controls is not the security boundary.
- **Registered sessions** (and administrators) can perform all guest actions
  and explicitly save, reopen, rename and delete saved scrambles. Saved rows
  are stored in SQLite and survived a real second-process restart on the same
  data directory during inspection.

## 6. Database changes

Migration **3 — `create_saved_scrambles`** adds:

```
saved_scrambles(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  scramble TEXT NOT NULL,
  facelets TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)
```

Each row stores the reproducible notation and the exact original 54-character
facelets; cube state is derived with the engine. The table is separate from
`designs`, `design_progress` and `puzzle_progress`; existing tables and data
are untouched. `ScrambleRepository` lists newest-updated first, counts,
creates within a transaction enforcing the configured limit, updates one entry
and removes one entry. `getSchemaVersion` now returns **3**; existing schema
version and table-list assertions in the test suite were updated from 2 to 3.

## 7. Solver integration

The page uses the shared `useCubeSolver` hook and `SolutionPanel`, the same
integration used by Own Design and Puzzles. `Solve cube` passes the current
cube state to the existing Kociemba solver, which validates the cube, searches,
and verifies the solution on a clone. The panel shows `Solution ready`, the
complete notation, move count and duration, plus the existing note that
Kociemba solutions are usually short but not guaranteed to be the shortest.
The solution is not auto-played; manual turns clear a stale solution and show
the existing changed-cube notice; reset clears the solution result. No second
solver or playback component was added.

## 8. UI implementation

- **Dedicated page:** the Random Scramble route now renders
  `ScramblePage` with the standard `PageHeader` title “A fresh scramble, on
  demand”. Its actions are `Generate new scramble` (primary), `Solve cube` /
  `Cancel solving`, `Reset to original scramble` and, for registered sessions,
  `Save scramble` / `Save changes`.
- **Notation and cube:** the active scramble appears in a monospaced notation
  block; the shared `CubePanel` shows the 3D cube with view rotation, drag and
  keyboard turns and its `Reset view` button. The panel's built-in reset cube
  button is hidden so the page supplies its own guarded reset.
- **Registered tabs:** `Scramble` and `Saved scrambles (N)` tabs switch between
  the active cube and the saved library. The save area includes the name
  input, explicit-save explanation, library count, linked-saved note and full
  library warning.
- **Dialogs:** confirmation dialogs are used for reset (`Keep solving` /
  `Reset cube`), rename (`Cancel` / `Save name`) and delete (`Cancel` /
  `Delete scramble`).
- **Visual identity:** existing tokens, panels, buttons, tabs, dialog, cards
  and mini-net preview are reused; no existing page was redesigned.
- **Copy fixed during work:** the reset dialog initially had a wording typo
  (“original quest scramble”); it now says “original scramble”. Guest and Home
  copy that referred to features arriving “in Phase 7” was updated to the
  current wording (“Accounts and sign-in are not available yet” / Random
  Scramble now ready).

## 9. Tests and results

Final check run:

| Check | Result |
|---|---|
| `npm run format:check` | Pass |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass |
| `npm test` | Pass — 18 test files, 210 tests |
| `npm run build` | Pass |

New test files (19 tests):

- `tests/scramble.test.ts` (7 tests): default 20-move standard scramble,
  deterministic seeded generation, all 18 move types across seeds, no
  consecutive same-axis moves, short/long/constant-random lengths, invalid
  length rejection, facelet legality via the existing validator, notation
  reproducibility with the engine, and no mutation of shared engine state.
- `tests/scramble-store.test.ts` (8 tests): migration 3 and table list without
  changing existing tables; repository create/list/update/remove and limit;
  service create/list/rename/delete; configurable library limit and full
  message; invalid input, invalid name, invalid notation, mismatched facelets
  and impossible cube rejection with nothing stored; guest `ACCESS_DENIED` for
  every operation including administrator access; storage unavailable;
  persistence across closed/reopened database managers while saved designs stay
  separate and unchanged.
- `tests/scramble-ui.test.tsx` (4 tests): guest generation, legality, new
  scramble replacement, keyboard turn, real Kociemba solver integration,
  stale-solution clearing, reset warning/cancel/confirm and exact restore
  without generation; registered explicit save, new scramble leaving saved
  entries unchanged, saved library preview/actions, open exact restore, reset
  on saved scramble, rename, delete cancel and confirm; library limit and
  rename via `Save changes` on the same entry; restored saved scramble after a
  simulated application reopen.

Existing tests updated for schema version 3, the new bridge methods and the
new Scramble page UI: `tests/database.test.ts`, `tests/system-service.test.ts`,
`tests/design-store.test.ts`, `tests/puzzle-store.test.ts`,
`tests/ui.test.tsx`, `tests/own-design.test.tsx`, `tests/puzzles-ui.test.tsx`.
No existing tests were removed; the baseline was 15 files and 191 tests before
Phase 7.

Production build output: `dist/renderer/index.html` (0.66 kB),
`dist/renderer/assets/index-C-K591Gv.css` (34.25 kB) and
`dist/renderer/assets/index-CtxLvt_p.js` (893.03 kB, gzip 239.58 kB). Vite's
existing >500 kB chunk-size warning remains; no code splitting or dependency
was introduced.

## 10. Actual application inspection

The built application (`npm run build`, then `npm start` equivalent via the
Electron binary) was launched with isolated temporary user-data directories so
the normal user database was untouched. It was inspected with Chrome DevTools
Protocol in three passes: a registered session, a second registered process on
the same data directory (restart persistence), and a guest session. Both
registered passes logged database schema version 3; the guest pass also logged
schema version 3.

### Registered pass

- **Initial screen:** a fresh 20-move scramble was shown in the shared cube
  (`canvas.cube-canvas` measured 380 × 339 CSS px), status `Original generated
  scramble — no manual moves yet.`, tabs `Scramble` and `Saved scrambles (0)`,
  buttons `Generate new scramble`, `Solve cube`, `Reset to original scramble`
  (disabled) and `Save scramble`. No guest note was shown.
- **Generate new scramble:** the notation changed from the initial scramble to
  `B U2 L U R2 F' L F U2 B' D' F2 D2 B2 R F' U L D F'` (20 moves) and the
  message confirmed the previous unsaved scramble was replaced.
- **Cube interaction:** focusing the real WebGL cube stage and sending a
  keyboard `u` turn produced `In progress · 1 move`, `Last move U`, enabled
  `Reset to original scramble`, and left the scramble notation unchanged.
- **Solver:** `Solve cube` returned `Solution ready` after 1211 ms with
  `21 moves · 1211 ms` and notation
  `D' B' U' L2 B' U L' U2 B' R' U2 R2 U2 F2 D' L2 U' R2 D F2 R2`. The cube
  and status stayed on `In progress · 1 move`.
- **Reset:** `Reset to original scramble` opened `Reset to original scramble?`
  (539 × 190 px; footer buttons 36 px high) explaining that it restores the
  exact original and does not generate a new scramble. Confirming restored
  `Original generated scramble — no manual moves yet.`, kept the exact same
  20-move notation, re-disabled reset and showed `Restored the original
  scramble. No new scramble was generated.`.
- **Save:** entering `Morning warm-up` enabled `Save scramble`. Saving showed
  `Saved "Morning warm-up" to your saved scrambles. Its original cube
  configuration is kept.`, changed the tab to `Saved scrambles (1)`, showed the
  linked note, disabled unchanged `Save changes` and displayed `1 of 12 saved
  scrambles used`.
- **New scramble after save:** generating a new scramble changed the notation
  and showed `Generated a new scramble. The saved scramble "Morning warm-up"
  was not changed.`; the saved tab stayed at 1.
- **Saved library:** the `Saved scrambles (1)` view showed `Your saved
  scrambles`, `1 of 12 saved scrambles used`, one card with a 54-sticker
  preview, `Open`, `Rename`, `Delete` actions and a `Generate new scramble`
  button. Opening restored the exact saved notation, `Original saved scramble —
  no manual moves yet.`, panel title `Saved scramble` and the saved name in the
  input. A keyboard turn then reset restored the same saved notation and
  original saved status.
- **Rename:** `Rename` opened `Rename saved scramble` (539 × 205 px, 36 px
  buttons). Saving `Renamed warm-up` updated the card and showed `Renamed saved
  scramble to "Renamed warm-up".`.
- **Compact layout (850 × 640):** the page used the 72 px icon rail, the cube
  canvas measured 685 × 339 CSS px, and there was no horizontal overflow
  (`scrollWidth = clientWidth = 850`). The compact saved library also had no
  horizontal overflow and showed the single card.
- **Restart persistence (second process on the same data directory):** the
  saved tab loaded `Saved scrambles (1)` with the `Renamed warm-up` card and 54
  stickers. Opening it restored the exact saved notation captured before the
  restart, status `Original saved scramble — no manual moves yet.`, panel title
  `Saved scramble` and the saved name.
- **Delete:** `Delete` opened `Delete "Renamed warm-up"?` (539 × 213 px, 36 px
  buttons) stating the removal cannot be undone. `Cancel` kept the card and
  count 1. Confirming `Delete scramble` removed the card, changed the tab to
  `Saved scrambles (0)`, showed the empty-library text and the message that the
  active cube remains as an unsaved copy.

### Guest pass

- **Initial screen:** a fresh 20-move scramble was shown with the guest note
  “Guest session: you can generate, solve and reset scrambles. Saving
  scrambles needs a registered account. Accounts and sign-in are not available
  yet.” There were no tabs, no `Save scramble` button, and only `Generate new
  scramble`, `Solve cube` and disabled `Reset to original scramble`.
- **Desktop permissions:** calling `listSavedScrambles`,
  `createSavedScramble`, `updateSavedScramble` and `deleteSavedScramble` from
  the guest renderer each returned `ACCESS_DENIED: Saving scrambles needs a
  registered account. Guests can still generate, solve and reset scrambles.`.
- **Operations:** generating replaced the scramble with a new 20-move notation;
  a real keyboard `u` turn produced `In progress · 1 move` and `Last move U`;
  the solver returned `Solution ready`, `20 moves · 1136 ms` with a verified
  solution; reset opened the same warning dialog and, after confirming,
  restored `Original generated scramble — no manual moves yet.` with the exact
  same notation and no save control.

### Console and runtime

No application exceptions were recorded in any pass. The only console message
was the pre-existing Content Security Policy `frame-ancestors` meta warning.

## 11. Screenshots

All new screenshots are in `docs/screenshots/` (the earlier `scramble.png`
placeholder was left untouched):

| File | Shows |
|---|---|
| `scramble-registered.png` | Registered Random Scramble page with fresh 20-move notation, shared cube, tabs and controls |
| `scramble-active.png` | Manual keyboard turn `U`, `In progress · 1 move` and enabled reset |
| `scramble-solution.png` | Calculated Kociemba solution with notation, move count and duration |
| `scramble-reset-dialog.png` | Reset warning explaining that no new scramble is generated |
| `scramble-saved.png` | Explicit save confirmation, linked note and `Saved scrambles (1)` tab |
| `scramble-library.png` | Saved scramble library with 54-sticker preview and actions |
| `scramble-rename-dialog.png` | Rename dialog over the saved library |
| `scramble-delete-dialog.png` | Delete confirmation dialog |
| `scramble-compact.png` | Compact 850 × 640 active Random Scramble layout |
| `scramble-compact-library.png` | Compact 850 × 640 saved scramble library |
| `scramble-guest.png` | Guest session note and controls without save or saved tabs |
| `scramble-guest-solution.png` | Guest calculated solution and manual-turn state |

## 12. Known limitations

- **Accounts, sign-in and Admin remain unimplemented.** The Master
  Specification groups accounts and administration under “Phase 7”, while this
  brief defines Phase 7 as Random Scramble. No temporary account system was
  introduced. The default/packaged build therefore runs as a guest, and saved
  scrambles for registered users are inspected with the existing unpackaged
  `MAU_CUBE_DEV_ACCESS=registered` override. The existing Admin entry keeps its
  previous `Restricted · Phase 7` label and gate; it was not part of this
  brief and was not changed.
- **Save panel placement.** At the default 1100 × 720 window size the right-hand
  panel is taller than the viewport, so the save controls sit below the solver
  area and need vertical scrolling; no horizontal overflow was measured. The
  compact layout stacks the panels vertically and scrolls.
- **Solver output.** Kociemba is not guaranteed to return the shortest solution;
  the interface states this. Solutions are displayed as notation and are not
  auto-played, consistent with Phases 5 and 6.
- **Saved configuration means the original scramble.** Saving after manual moves
  intentionally stores the exact original generated configuration and notation,
  not the manual moves; the interface explains this before saving.
- **Generator pattern avoidance.** Consecutive moves on the same axis are
  avoided to remove obvious cancelling patterns. This is a generation rule, not
  difficulty classification; all 18 standard moves remain possible.
- **Performance.** The renderer bundle includes Three.js and the solver and
  still triggers Vite's 500 kB chunk-size warning. The first solver call in a
  process builds cached tables and takes around 1 second.
- **Compact layout.** The 850 × 640 active view stacks vertically and requires
  scrolling to reach the full controls; no horizontal overflow was observed.

## 13. Incomplete or blocked requirements

No Random Scramble requirement is incomplete. The registered saved-scramble
experience is fully implemented, tested and inspected under the existing
development access override, but it is **BLOCKED for default/packaged use
until real accounts and sign-in are implemented** in a later accounts/
administration phase, which must replace the development access resolver while
keeping the same service-level permission checks.

Phase 8 work has not been started. Phase 7 was committed separately on the
existing branch containing Phases 5 and 6, with the existing human Git identity
(`Faiz Alam <faizalam45902@gmail.com>`) and no AI agent names or
`Co-authored-by` trailers.
