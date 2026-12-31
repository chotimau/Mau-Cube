# Phase 4 — Kociemba Two-Phase Solver: Completion Report

Status: awaiting approval. Phase 5 has not started.

## 1. Solver architecture and implementation approach

The solver is pure TypeScript in `src/solver/`. It has no Three.js or React
imports, so the interface cannot slow it down and it works in Node.js tests.
It uses the existing `CubeState` (`cp`, `co`, `ep`, `eo`) and engine helpers
directly; there is no second cube-state representation.

| Module | Role |
|---|---|
| `src/engine/validation.ts` | Physical legality checks for `CubeState` and facelet strings |
| `src/solver/types.ts` | Options, result, stats, error types |
| `src/solver/coordinates.ts` | Phase-1 and phase-2 coordinate encodings |
| `src/solver/tables.ts` | Move tables, pruning tables, cached access, event-loop yield helper |
| `src/solver/search.ts` | Generator-based two-phase IDA* search |
| `src/solver/solver.ts` | Public `solveCube` / `solveCubeAsync`: options, validation, verification, result |
| `src/solver/index.ts` | Barrel export |

The solver never changes the input state. Every function returns new data; the
only cube mutations during search are on a fresh state built from the input.

Public calls:

- `solveCube(cube, options?)` — synchronous, returns `SolveResult`.
- `solveCubeAsync(cube, options?)` — same result, yields to the event loop about
  every 8 ms of search work and between table-build steps.
- `normaliseSolverOptions(options)` — option checks and defaults.
- `getSolverTables()` / `getSolverTablesAsync()` — shared cached tables.

## 2. How the two phases work

**Phase 1** searches all 18 face turns until the cube is in the subgroup where:

- all corner orientations are solved (twist = 0),
- all edge orientations are solved (flip = 0),
- all four E-slice edges (FR, FL, BL, BR) are in the middle slice.

Coordinates: corner twist (3^7 = 2187), edge flip (2^11 = 2048), E-slice edge
positions (C(12, 4) = 495). The phase-1 heuristic is the maximum of the
twist–slice and flip–slice pruning distances. Iterative deepening tries each
phase-1 depth from the heuristic upward. Moves of the same face are never
repeated, and opposite faces are tried in one canonical order.

**Candidates:** each phase-1 leaf (subgroup reached at the chosen depth) is
applied to the input cube with the engine's `applyMove`, converted to
phase-2 coordinates, and searched by phase 2. The best total length is kept.
When a shorter best solution exists, later candidates are capped at
`best total − depth − 1` phase-2 moves, and candidates whose heuristic is
already above that cap are skipped.

**Phase 2** searches only the 10 moves that preserve the subgroup: `U`, `U2`,
`U'`, `D`, `D2`, `D'`, `R2`, `L2`, `F2`, `B2`. Coordinates: corner permutation
(8! = 40320), U/D edge permutation (8! = 40320), E-slice edge permutation
(4! = 24). Permutations use Lehmer codes in lexicographic order. The
phase-2 heuristic is the maximum of the corner–slice and edge–slice pruning
distances. For each candidate, phase 2 does its own iterative deepening from
its heuristic up to the allowed limit and returns the shortest phase-2 part
for that candidate.

The final solution is the phase-1 moves followed by the phase-2 moves, using
the engine's `Move` type. The search stops early with `complete` when no
deeper phase-1 solution can improve the best one (for example a one-move
scramble found in one move).

## 3. Pruning tables: generation, storage and loading

All tables are generated in memory from the engine's move definitions in
`src/solver/tables.ts`. Nothing is read from disk or shipped as a binary file,
so no stale or corrupt table file can exist.

| Table | Size | Type | Bytes |
|---|---|---|---|
| `twistMove` | 2187 × 18 | Uint16Array | 78,732 |
| `flipMove` | 2048 × 18 | Uint16Array | 73,728 |
| `sliceMove` | 495 × 18 | Uint16Array | 17,820 |
| `cornerPermutationMove` | 40320 × 10 | Uint16Array | 806,400 |
| `edgePermutationMove` | 40320 × 10 | Uint16Array | 806,400 |
| `slicePermutationMove` | 24 × 10 | Uint8Array | 240 |
| `twistSlicePrune` | 2187 × 495 | Uint8Array | 1,082,565 |
| `flipSlicePrune` | 2048 × 495 | Uint8Array | 1,013,760 |
| `cornerSlicePrune` | 40320 × 24 | Uint8Array | 967,680 |
| `edgeSlicePrune` | 40320 × 24 | Uint8Array | 967,680 |
| **Total** | | | **5,815,005 bytes (about 5.8 MB)** |

- **Move tables:** built by decoding each coordinate (or a representative cube
  state for the coordinates) and applying each move with the engine's move
  definitions. Phase-2 tables use the 10 phase-2 moves in the order
  `PHASE2_MOVES`.
- **Pruning tables:** breadth-first search from the solved state over the
  coordinate pair. Distances are stored as `Uint8Array` bytes; 255 marks an
  unvisited state. Measured maximum distances on the full tables: phase 1
  tables reach 9, phase 2 tables reach 14.
- **Caching:** one module-level cache is shared by all solves. Tables are built
  lazily on first use and never rebuilt. `areSolverTablesReady()` reports
  whether the cache is filled.
- **First-time setup:** `getSolverTables()` builds all tables in one call.
  `getSolverTablesAsync()` awaits a shared build promise and yields between
  table builds, so two concurrent async calls do not build twice.
- **Deserialisation / validation input:** `validateCubeState` and
  `validateFacelets` convert the cube to the same `CubeState` the solver uses.
  Facelet validation additionally rejects unknown letters, incomplete input,
  wrong facelet counts, wrong colour counts and wrong centres.

## 4. Validation rules and error handling

`validateCubeState(state)` and `validateFacelets(input)` return
`{ valid, issues, cube? }`. `cube` is present only when the cube is valid.

| Code | Rule |
|---|---|
| `INVALID_INPUT` | Facelet input is neither a string nor an array |
| `INCOMPLETE_INPUT` | Fewer than 54 facelets |
| `INVALID_FACELET_COUNT` | More than 54 facelets |
| `UNKNOWN_COLOUR` | A facelet is not U, R, F, D, L or B |
| `INVALID_COLOUR_COUNT` | A colour does not appear exactly nine times |
| `INVALID_CENTRE` | Centres are not U R F D L B in face order |
| `INVALID_CORNER_PIECES` | A corner position has an impossible colour set, or a corner piece appears twice |
| `INVALID_EDGE_PIECES` | An edge position has an impossible colour pair, or an edge piece appears twice |
| `IMPOSSIBLE_CORNER_ORIENTATION` | Corner twists do not sum to 0 modulo 3 |
| `IMPOSSIBLE_EDGE_ORIENTATION` | An odd number of edges are flipped |
| `INVALID_PERMUTATION_PARITY` | Corner and edge permutations have different parity |
| `INVALID_STATE` | `CubeState` is missing arrays, has wrong lengths, wrong piece ids or wrong orientation values |

A valid but unsolved cube is accepted. Facelet validation uses the fixed
western colour scheme (U white, R red, F green, D yellow, L orange, B blue).

The solver returns a structured result for every call:

- `INVALID_OPTIONS` — with a readable message naming the bad option.
- `INVALID_CUBE` — with the issue list from `validateCubeState` in
  `error.issues`.
- `NO_SOLUTION_FOUND` — with a message that says whether the time limit,
  phase-1 depth limit or candidate limit ended the search.
- `CANCELLED` — when the `AbortSignal` was aborted.
- `INTERNAL_VERIFICATION_FAILED` — when applying the found moves to a clone
  does not solve it.

## 5. Search strategy and computation limits

Options (defaults in `DEFAULT_SOLVER_OPTIONS`):

| Option | Default | Limit |
|---|---|---|
| `timeLimitMs` | 1500 | Non-negative number or `Infinity`. Measured from the start of the search; table setup on the first call is not counted in the search budget but is included in `durationMs`. |
| `maxPhase1Depth` | 12 | Whole number 0–20 |
| `maxPhase2Depth` | 18 | Whole number 0–20 |
| `maxSolutions` | 8 | Whole number ≥ 1 or `Infinity` |
| `deterministic` | false | `true` removes the time limit so repeated calls return the same solution |
| `signal` | none | `AbortSignal` |

The search explores several phase-1 candidates (up to `maxSolutions`) and
keeps the shortest total solution instead of accepting the first. The time
limit can end the search early; if a solution was found before the limit, that
solution is returned with `stats.stopReason === 'time-limit'`. Stop reasons:
`already-solved`, `complete`, `depth-limit`, `solution-limit`, `time-limit`,
`cancelled`, `none`.

Cancellation and time checks run every 1024 visited nodes, and the generator
yields to the async driver after about 8 ms of work. `solveCubeAsync` uses
`setImmediate` in Node and `MessageChannel` in the renderer, which avoids the
1–4 ms `setTimeout` clamp.

## 6. Move-counting convention

Move count uses the **half-turn metric (HTM)**: each move token is one move.
`R`, `R'` and `R2` each count as 1. `moveCount` is the length of `solution`,
and `notation` is the same list formatted with spaces. Only the 18 standard
outer-face moves are used; there are no cube rotations, slice moves or
wide moves. This is a Phase 4 proposal for the open solver optimisation metric
decision in Master Specification Section 16.

## 7. Files created and modified

Created:

- `src/engine/validation.ts`
- `src/solver/{coordinates,tables,search,solver,types,index}.ts`
- `tests/cube-validation.test.ts`, `tests/kociemba-solver.test.ts`
- `docs/phase-4-report.md`

Modified:

- `src/engine/index.ts` — exports validation
- `src/engine/README.md` — validation documentation
- `src/solver/README.md` — solver API documentation (replaced placeholder)
- `tsconfig.web.json` — includes `src/solver` in type checking
- `README.md`, `docs/architecture.md`, `docs/decisions.md`,
  `docs/development.md`

No runtime dependency was added. No interface files were changed.

## 8. Test coverage and results

Commands (Windows 11, Node 24.21, npm 11.19):

| Check | Result |
|---|---|
| `npm run format:check` | Pass |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass |
| `npm test` | 9 files, 124 tests passed (Phase 1–3: 95; Phase 4: 29) |
| `npm run build` | Pass (same Vite chunk-size warning from Three.js as Phase 3) |

**`tests/cube-validation.test.ts` (13 tests):** solved and scrambled states
accepted; malformed states (`null`, missing arrays, wrong lengths, duplicate or
out-of-range pieces, bad orientation values); twisted corner; flipped edge;
corner-swap and edge-swap parity; facelet strings and arrays accepted; invalid
input, incomplete input, wrong facelet count, unknown colour, wrong colour
counts with reported per-colour counts, swapped centres, twisted corner,
flipped edge and parity errors in facelets.

**`tests/kociemba-solver.test.ts` (16 tests):** table caching and solved
pruning entry; solved cube; all 18 single-move scrambles (each solved in
exactly one move); six short scrambles covering all faces, inverses and
doubles; four seeded random scrambles of 15, 20, 25 and 30 moves; superflip;
deterministic repeated calls give identical moves and node counts; async call
matches the deterministic sync result; async solved cube; five invalid cube
states with expected issue codes; 14 invalid option cases; zero time limit;
phase-1 and phase-2 depth limits; candidate limit; pre-aborted cancellation;
in-flight asynchronous cancellation. Every successful solution is re-applied
to a clone of the original cube and checked with `isSolved`; every test also
checks that the original cube's serialised facelets are unchanged.

Scramble generation in the tests is independent of the solver: a seeded PRNG
picks from the 18 engine moves with no repeated face, and the cube is built
with `applyMoves`. No solver table is used to create test scrambles.

## 9. Performance measurements

Measured with Node 24.21 on the development machine, using an esbuild-bundled
script and the default options. Timings vary between runs.

- **Table build (first call, synchronous):** 613–844 ms in Node.js.
  In a vitest worker the same build took about 3–6 s.
- **Memory after tables:** about 5.3 MB heap used; process RSS about 61 MB.
- **Pruning table max distance:** 9 for both phase-1 tables, 14 for both
  phase-2 tables.

Representative solves (default options):

| Scramble | Scramble length | Solution moves | Phase 1 | Phase 2 | Candidates | Nodes | Time (ms) | Stop reason |
|---|---|---|---|---|---|---|---|---|
| `R` | 1 | 1 | 1 | 0 | 2 | 6 | 1.7 | complete |
| `F2` | 1 | 1 | 0 | 1 | 1 | 3 | 0.2 | complete |
| `R U R' U'` | 4 | 4 | 4 | 0 | 2 | 9 | 0.2 | complete |
| `F2 L' D B2 U R` | 6 | 6 | 5 | 1 | 1 | 9 | 0.2 | complete |
| seeded random | 15 | 23 | 10 | 13 | 8 | 246,934 | 284.0 | solution-limit |
| seeded random | 20 | 22 | 10 | 12 | 8 | 144,312 | 192.5 | solution-limit |
| seeded random | 25 | 22 | 10 | 12 | 8 | 19,055 | 33.1 | solution-limit |
| seeded random | 30 | 21 | 10 | 11 | 8 | 9,941 | 22.1 | solution-limit |
| superflip | 20 | 23 | 10 | 13 | 8 | 81,799 | 102.4 | solution-limit |

Other measurements:

- 10 repeated solves of the same 20-move scramble: 169 ms average per call
  with the default 8-candidate search.
- Sync vs async, same scramble (default options): random 20: 166 ms vs 175 ms;
  random 25: 25 ms vs 26 ms; a harder 25-move scramble: 344 ms vs 342 ms.
- Deterministic search on the harder 25-move scramble: 22 moves in 346 ms,
  297,928 nodes, identical result on the second call.

The default search favours reasonable solutions quickly: most scrambles
finish well inside 1.5 s, and longer scrambles often get shorter solutions
because phase 1 reaches the candidate limit at a lower depth. The 15-move
sample is the worst measured case (284 ms, 23 moves).

## 10. Known limitations and deviations from the Master Specification

- **Not globally shortest.** Kociemba's two-phase algorithm does not guarantee
  a shortest solution. Solutions are typically 20–23 moves here. The result
  and documentation do not claim optimality.
- **Default limits are a proposal.** The 1500 ms time limit, depth limits,
  8-candidate cap and HTM counting are Phase 4 choices for the open solver
  metric decision (Section 16). They may need approval or adjustment.
- **Phase-2 pruning uses two tables.** Corner–slice and edge–slice pruning are
  used; there is no additional corner–edge pruning table, which keeps memory
  at about 5.8 MB but can make deep phase-2 searches slower.
- **Table setup is paid on first use.** Tables are not saved to disk; every
  process builds them once. The sync builder blocks for the whole build. The
  async builder yields only between table builds, so one pruning-table BFS
  step can still block for roughly 0.1–0.4 s in Node.js.
- **Time limit scope.** `timeLimitMs` limits the search, not table setup.
  `durationMs` includes setup, so the very first call can take longer than the
  time limit.
- **Cancellation latency.** Abort is noticed at the next 1024-node check.
  `deterministic` with a very large `maxSolutions` or `Infinity` has no time
  limit and relies on the caller to cancel or on the depth limits.
- **Difficulty with very short but hard scrambles.** A 15-move scramble used
  the full 8-candidate budget and returned 23 moves. Increasing time or
  candidates would improve length at the cost of time.
- **No interface connection.** The solver is not wired to buttons or player
  controls; that belongs to later phases.
- **Fixed colour scheme.** Facelet validation expects the fixed U R F D L B
  centre order. Cubes with rotated centres or another colour scheme are
  rejected as `INVALID_CENTRE` / piece errors.
- **Single-threaded.** The search runs on the calling thread. The async API
  yields cooperatively; it does not use a worker.

Deviations from confirmed requirements: none.

## Before Phase 5 starts

1. Approve the Phase 4 result, or give changes.
2. Approve or adjust the default solver limits, HTM move count and the
   1500 ms / 12 / 18 / 8 defaults.
3. Give explicit approval to start Phase 5.
