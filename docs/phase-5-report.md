# Phase 5 — Own Design: Audit and Completion Report

Status: ready for review. Phase 6 has not started.

This report covers an audit of the existing Phase 5 commit (`df3dd5b`) against
the Phase 5 requirements and Master Specification, the targeted corrections
made, and the evidence from tests, the production build and the built desktop
application.

## 1. Overall assessment

Phase 5 was already substantially and correctly implemented. The architecture
is sound and was kept: shared contracts in `src/shared/`, access and design
rules in the desktop `DesignService`, repositories in SQLite, pure draft /
validation / session helpers in `src/renderer/src/features/design/`, and the
existing engine, validation, solver and 3D scene reused without a rewrite.
No new dependencies were added.

The audit found three real implementation defects and some incomplete
deliverables:

1. **Editor flashed before stored data loaded.** `DesignPage` started with
   `loading = false`, and its guest-state effect reset loading again while
   access was still loading. The editor could therefore render briefly before
   saved designs and restored progress arrived, and restored progress could
   overwrite an early edit. Fixed by starting in the loading state and keeping
   it until the registered load completes.
2. **Discard did not really clear progress.** After `clearDesignProgress()`,
   the auto-save effect immediately saved the new blank draft back as
   progress. A blank editor could also qualify as "unfinished work" and show
   "Restored your unfinished design." after restart. Fixed with
   `hasDraftWork()`: only drafts with stickers, a name or a saved-design link
   are saved or restored.
3. **Cramped colour-count cells.** At the default 1100 px window the six
   colour counts touched each other ("White9 / 9"). Cell spacing and font size
   were adjusted; the measured cell content now fits its 94 px column with no
   overflow.

The remaining work was incomplete delivery rather than missing features:
Phase 5 had no Own Design UI tests, several earlier-phase tests were stale
after Phase 5 changed migration schema version, access helpers and the Design
page, two newly added test files failed formatting, and there was no Phase 5
report, documentation update or Phase 5 screenshots. These are now completed.

## 2. Requirements already correctly implemented

- **Design entry (A):** face editor with six face tabs and a 3×3 sticker grid;
  unfolded net with all six faces; six existing Mau Cube colours from
  `FACE_COLOURS`; fixed centres (buttons disabled, assignment helper ignores
  centres); both layouts share one 54-sticker array, so switching preserves
  work and gives the same cube configuration.
- **Live 3D preview (B):** `CubePanel` preview passes `displayFacelets`,
  `allowFaceTurns={false}` and hides Reset cube; `CubeModel.updateDisplayFacelets`
  renders partial layouts with the `--cube-empty` token; view rotation is the
  separate camera-only `ViewRotation`; pointer drags only rotate the view and
  keyboard moves are ignored while previewing.
- **Validation (C):** `validateDraft` calls the Phase 4 `validateFacelets`
  function directly (no duplicated cube logic); incomplete designs are reported
  as incomplete; complete invalid designs show readable colour-count, piece,
  edge orientation, corner orientation and parity messages with hints; sticker
  highlighting for identified pieces; validation never changes the draft.
- **Interactive cube (D):** valid draft opens `CubePanel` in the shared stage
  with `initialState`, face turns, view rotation, keyboard controls, Reset to
  design and Reset view; automatic solving calls `solveCubeAsync` from the
  Phase 4 solver and shows notation, move count and duration; the original
  design stays unchanged until the user saves.
- **Saved designs (E):** create with custom name, library list with mini-net
  previews, open, edit and save changes to the same entry (no duplicate),
  rename, delete with confirmation, configurable capacity (default 12) with a
  clear full-library warning; the server enforces the limit inside a
  transaction and does not overwrite another design.
- **Active-session editing (F):** with session moves, Edit design opens a
  dialog explaining both options; Option A restores the original design and
  discards session moves; Option B uses the current cube state, discards the
  previous original configuration and solving history, and keeps the saved
  design id so a later save updates that entry; nothing changes silently.
- **Progress persistence (G):** draft changes are auto-saved to the separate
  `design_progress` row, replaced by newer work, restored on return and kept
  apart from saved designs; explicit Discard clears it.
- **Guest restrictions (H):** `DesignService` checks access on every library
  and progress method in the desktop process; guests see a clear registration
  explanation and the real bridge returns `ACCESS_DENIED` for all design
  operations.

## 3. Genuine problems discovered

1. Loading-state race described in section 1 (editor shown before saved
   designs and restored progress loaded).
2. Discard / blank-draft progress handling described in section 1.
3. Colour-count cell text collision at the default window width.
4. Missing automated UI coverage for Own Design and stale tests from earlier
   phases:
   - `tests/navigation.test.ts` imported removed `PHASE_2_ACCESS`.
   - `tests/database.test.ts` and `tests/system-service.test.ts` expected
     schema version 0 after migration 1 exists.
   - `tests/ui.test.tsx` used an incomplete bridge and old Phase 5 placeholder
     expectations.
   - `tests/design-store.test.ts` used an invalid `'G'` test colour and an
     odd malformed-input case.
   - The two new Phase 5 test files failed `prettier --check`.
   - `tests/cube3d.test.ts` palette lacked the new `empty` token.
5. No Phase 5 report/documentation and no Phase 5 screenshots.
6. Unused draft helpers (`TOTAL_MOVABLE_STICKERS`, `hasAnySticker`) and an
   invalid `object` test shape were cleanup items; the helpers were replaced
   by `hasDraftWork()`.

## 4. Changes made to correct those problems

- `src/renderer/src/pages/DesignPage.tsx`: `loading` starts `true`; the
  non-registered effect keeps loading until the registered load completes;
  progress is restored only when it contains real work; auto-save skips
  drafts without work.
- `src/renderer/src/features/design/designDraft.ts`: added `hasDraftWork()`;
  removed unused `TOTAL_MOVABLE_STICKERS` and `hasAnySticker`.
- `src/renderer/src/styles/design.css`: tighter colour-count cell layout.
- Tests:
  - Added `tests/own-design.test.tsx` (11 tests) with a stateful in-memory
    `window.mauCube` bridge and a fake `CubeScene` to exercise real UI flows,
    including the real Kociemba solver in the solving-session test.
  - Updated stale expectations in `tests/navigation.test.ts`,
    `tests/database.test.ts`, `tests/system-service.test.ts`,
    `tests/ui.test.tsx`.
  - Fixed `tests/design-store.test.ts` and added a `hasDraftWork` assertion to
    `tests/design-logic.test.ts`.
  - Added an Own Design preview test and the `empty` palette token to
    `tests/cube3d.test.ts`.
- Documentation: created this report; updated `README.md`,
  `docs/architecture.md`, `docs/decisions.md`, `docs/development.md` and
  `docs/database.md`.
- Added Phase 5 real-app screenshots under `docs/screenshots/`.

## 5. Requirements remaining incomplete

No functional Phase 5 requirement remains incomplete within its scope.

**Dependency on Phase 7 (BLOCKED for production registered access):** there is
no account system or sign-in yet, so the default and packaged sessions resolve
to `guest` and Own Design is locked. The registered/administrator experience
was verified with the documented development-only override
`MAU_CUBE_DEV_ACCESS=registered` in an unpackaged build. This is intentional
for Phase 5 and must be replaced by the real account session in Phase 7. No
temporary account system was invented.

## 6. Database and persistence findings

- Migration 1 creates `designs` and single-row `design_progress`;
  `schema_migrations` records version 1. Verified by tests and by the real app
  log: `schema version 1`.
- `designs` stores id, name, 54-character facelets, created/updated timestamps.
  Names are not unique and new saves never overwrite existing entries.
- Capacity is enforced in `DesignRepository.create` inside a transaction using
  the configured limit (default 12, `DesignService` option, returned by the
  API as `limit`). Exceeding it returns `LIBRARY_FULL` with a readable message;
  editing or renaming an existing design still works when the library is full.
- `design_progress` stores one draft row; saving replaces it; clearing removes
  it. Corrupt or malformed progress returns no progress. Deleting a saved
  design clears only `design_progress.design_id` through the foreign key
  (`ON DELETE SET NULL`), and the service also verifies the referenced design
  exists.
- Tests use real temporary SQLite files to verify saved designs, names,
  timestamps and unfinished progress across closed/reopened managers.
- Real application restart check: after saving "Solved start" and
  "Two flipped edges", switching method, and closing the built app, a new
  process on the same temporary data directory restored the incomplete draft
  with `Restored your unfinished design.`, kept the net entry mode and both
  saved designs, and the draft was not listed as a saved design.

## 7. Guest-permission findings

- The built app launched without the development override reported
  `getSessionAccess() === "guest"` and showed the Own Design gate
  ("Registration is required for Own Design") with no editor or saved-design
  controls.
- Calling every bridge method directly from the guest renderer returned
  `ACCESS_DENIED` from the desktop service: list, create, update, delete,
  progress get, progress save and progress clear. The same is covered by
  `DesignService` unit tests.
- `resolveSessionAccess` returns `guest` for packaged builds even when
  `MAU_CUBE_DEV_ACCESS` is set, and only unpackaged builds accept the override.
- Guests have no path to persistent design storage through the interface or
  the IPC contract.

## 8. Test results before and after corrections

Before (baseline run on the Phase 5 commit, after formatting the two new test
files so the test runner could be compared):

| Check | Before | After |
|---|---|---|
| `npm run format:check` | Fail (2 test files) | Pass |
| `npm run typecheck` | Pass | Pass |
| `npm run lint` | Pass | Pass |
| `npm test` | 5 files failed, 6 tests failed, 148 passed (154) | 12 files passed, 166 tests passed |
| `npm run build` | Not reached after failing test run | Pass |

The six baseline failures were stale expectations: removed `PHASE_2_ACCESS`,
schema version `0` in two tests, old Phase 5 placeholder and design-page cube
stage expectations in `ui.test.tsx`, and the invalid `'G'` progress test value.

## 9. Production build results

`npm run build` passed: typecheck, desktop `tsc` build and Vite renderer build
all succeeded. Output: `dist/renderer/index.html` (0.66 kB),
`dist/renderer/assets/index-*.css` (29.76 kB, gzip 5.56 kB),
`dist/renderer/assets/index-*.js` (868.11 kB, gzip 233.89 kB). Vite reports the
existing chunk-size warning (>500 kB); the renderer bundle now includes
Three.js and the Kociemba solver used by Own Design. No new dependency was
added.

## 10. Actual application inspection results

The built application was launched with an isolated temporary user-data
directory (`--user-data-dir` in the system temp folder) so the user's normal
database was not used for test data.

- **Real WebGL:** the 3D preview and shared cube rendered in the real Electron
  window (`canvas.cube-canvas` present, no WebGL fallback; preview canvas
  297×339 at the default window, solve canvas 380×339). Preview status showed
  "Design preview"; solve stage showed keyboard/mouse hints and Reset to design.
- **Entry methods:** painted partial stickers in "One face at a time", switched
  faces and to "Unfolded cube net"; the same colours appeared in both layouts
  and in the 3D preview. Incomplete status changed to valid after filling
  solved colours.
- **Validation:** created an impossible flipped edge through the UI; the panel
  showed "This design cannot be a real cube", "An edge is flipped" with
  explanation and hint, all colour counts at 9/9, disabled Continue/Save, and
  the draft was not altered. Colour-count cells fit their columns
  (`scrollWidth === clientWidth`, 94 px each) after the spacing fix.
- **Saved designs:** saved "Solved start" and "Two flipped edges"; library
  showed both with mini nets, "2 of 12 saved designs used", Open/Rename/Delete
  actions; opened a saved design for editing with the "Editing a saved design"
  note; renaming, deleting and the full-library limit were covered by UI tests.
- **Solving session:** opened "Two flipped edges", continued to the shared
  cube, clicked Solve cube; real Kociemba returned "Solution ready", 16 moves,
  900 ms, notation `L R F R2 F L R' D' R2 D2 F2 L2 B2 U' R2 B2`. A keyboard
  `r` turn changed the cube, cleared the solution and showed "The cube changed.
  Solve again for a new solution." Reset to design restored the original
  configuration.
- **Edit during session:** after the manual turn, Edit design opened the
  dialog with Keep solving, Return to original design and Edit current cube
  state, with both consequences explained and "Nothing in your library
  changes until you save your edits." Choosing Return to original design
  restored the valid original design with its name and left the saved design
  unchanged. Option B is covered by the UI tests (same entry updated with
  solved facelets).
- **Restart:** a fresh process restored unfinished draft + both saved designs as
  described in section 6.
- **Guest:** a second launch without the development override showed the guest
  gate and every direct bridge call returned `ACCESS_DENIED`.
- **Compact window:** at 850×640 (emulated viewport) the layout stacked to one
  column, the sidebar used its icon rail, the preview remained visible without
  horizontal overflow (`scrollWidth = clientWidth = 850`), and the net layout
  stayed usable with vertical scrolling.
- **Console:** no Phase 5 runtime errors. The only logged message was the
  pre-existing CSP meta warning about `frame-ancestors`.
- **Usability note (not changed):** at 1100×720 the top of the editor and
  preview fill the first screen, so the sticker grid and validation panel
  require vertical scrolling. This matches the existing scrolling page layout
  and was left unchanged; the validation screenshot shows the scrolled panel.

## 11. Screenshots

All in `docs/screenshots/`:

| File | Shows |
|---|---|
| `own-design-editor.png` | One-face editor with partial stickers, palette, live preview and incomplete state |
| `own-design-net.png` | Unfolded cube net with valid solved layout and live preview |
| `own-design-valid.png` | Completed legal design and validation summary |
| `own-design-validation.png` | Scrolled validation panel with flipped-edge error, hints, colour counts and disabled actions |
| `own-design-library.png` | Saved-design library with two designs, mini nets and capacity text |
| `own-design-solve.png` | Shared cube solving session with calculated 16-move solution |
| `own-design-session-dialog.png` | Edit-during-solving dialog with both options |
| `own-design-restored.png` | Restored unfinished draft after restart with saved designs kept separate |
| `own-design-guest.png` | Guest registration gate |
| `own-design-compact.png` | Compact window layout with icon rail and stacked net |

## 12. Files modified

Source:

- `src/renderer/src/pages/DesignPage.tsx`
- `src/renderer/src/features/design/designDraft.ts`
- `src/renderer/src/styles/design.css`

Tests:

- `tests/own-design.test.tsx` (new)
- `tests/cube3d.test.ts`
- `tests/database.test.ts`
- `tests/design-logic.test.ts`
- `tests/design-store.test.ts`
- `tests/navigation.test.ts`
- `tests/system-service.test.ts`
- `tests/ui.test.tsx`

Documentation and screenshots:

- `docs/phase-5-report.md` (new)
- `docs/screenshots/own-design-*.png` (10 new screenshots)
- `README.md`
- `docs/architecture.md`
- `docs/decisions.md`
- `docs/development.md`
- `docs/database.md`

The Phase 5 implementation commit `df3dd5b` was not rewritten; corrections
are a separate checkpoint.

## 13. Remaining limitations

- **Registered access depends on Phase 7 accounts.** The production/packaged
  app is guest until then; the unpackaged `MAU_CUBE_DEV_ACCESS` override is
  only for development and inspection.
- **Solver is not guaranteed shortest.** The UI states this; the solution is
  displayed as notation and not auto-played (Phase 5 requirement is to view the
  calculated solution).
- **First solve cost.** The first solve in a process builds the solver tables
  (measured about 0.9 s in the real solving session, including setup); later
  solves reuse cached tables.
- **Validation highlights.** Corner and edge piece issues highlight the
  identified stickers; orientation/parity issues show readable messages without
  pinpointing a sticker set.
- **Bundle warning.** The renderer JS bundle (868 kB) triggers Vite's 500 kB
  warning because Three.js and the solver are included; no code splitting was
  introduced in this audit.
- **Compact layout scroll.** The compact window remains vertically scrollable;
  no horizontal overflow was observed.
- **Saved-design limit.** 12 is implemented as a configurable default; the
  final product value is still an open decision in the specification.

No AI co-author trailers were added. The repository's existing human Git
identity (`Faiz Alam <faizalam45902@gmail.com>`) is used for the checkpoint.
