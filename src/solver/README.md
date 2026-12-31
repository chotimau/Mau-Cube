# Solver (Phase 4)

Pure TypeScript cube validation helpers live in `src/engine/validation.ts`;
the Kociemba Two-Phase solver lives here. The solver does not import Three.js
or React and has no dependency on the interface.

## Modules

- `coordinates.ts` — phase-1 coordinates (corner twist 2187, edge flip 2048,
  E-slice positions 495) and phase-2 coordinates (corner permutation 40320,
  U/D edge permutation 40320, E-slice permutation 24). Permutations use
  Lehmer codes in lexicographic order.
- `tables.ts` — move tables and pruning tables. Built once on first use and
  cached for the lifetime of the process (about 5.8 MB), see
  `docs/phase-4-report.md`.
- `search.ts` — generator-based iterative-deepening search for phase 1 and
  phase 2. Returns a raw result; used by the solver entry points.
- `solver.ts` — public API: option checks, cube validation, search, solution
  verification on a clone, structured result.
- `types.ts` — option, result, error and statistics types.

## API

```ts
import { solveCube, solveCubeAsync, type SolveResult } from '../solver';

// Synchronous; the first call also builds the shared tables.
const result = solveCube(cube);
if (result.found) {
  console.log(result.notation, result.moveCount);
}

// Asynchronous; yields to the event loop about every 8 ms of search work.
const asyncResult = await solveCubeAsync(cube, { timeLimitMs: 1500 });
```

Both functions:

- never change the input `CubeState`;
- validate the cube first (`validateCubeState`) and return
  `error.code === 'INVALID_CUBE'` with specific issues if it is impossible;
- return `{ found: true, solution: [], notation: '', moveCount: 0 }` and
  `stats.stopReason === 'already-solved'` for a solved cube;
- apply the found sequence to a clone of the input and return
  `error.code === 'INTERNAL_VERIFICATION_FAILED'` if the clone is not solved.

## Options

| Option | Default | Meaning |
|---|---|---|
| `timeLimitMs` | `1500` | Search time budget in milliseconds, measured from the start of the search (not table setup). `Infinity` removes the limit. |
| `maxPhase1Depth` | `12` | Maximum number of moves in phase 1 (whole number 0–20). |
| `maxPhase2Depth` | `18` | Maximum number of moves in phase 2 (whole number 0–20). |
| `maxSolutions` | `8` | Maximum number of phase-1 candidate solutions for which a phase-2 search runs. `Infinity` allows all. |
| `deterministic` | `false` | When `true`, removes the time limit so repeated calls return the same result. |
| `signal` | none | `AbortSignal` for cancelling the search. |

## Result

`SolveResult` is a `SolveSuccess` or `SolveFailure`:

- `found` — whether a verified solution was found.
- `solution` — `Move[]` using the engine's standard moves (`U`, `U'`, `U2`, ...).
- `notation` — the same moves as text, for example `R U R' U'`.
- `moveCount` — number of moves using the half-turn metric (HTM): every
  quarter turn, inverse turn or double turn of one face counts as **one**.
- `durationMs` — whole call duration, including validation and, on the first
  call, table setup.
- `stats` — `nodesVisited`, `candidatesEvaluated`, `phase1Depth`,
  `phase2Depth`, `stopReason`, the applied limits and `timeLimitMs` (`null`
  when unlimited).
- `error` (failure only) — `INVALID_CUBE` (with `issues`), `INVALID_OPTIONS`,
  `NO_SOLUTION_FOUND`, `CANCELLED` or `INTERNAL_VERIFICATION_FAILED`.

`stopReason` is one of `already-solved`, `complete`, `depth-limit`,
`solution-limit`, `time-limit`, `cancelled` or `none`.

## Notes

The solver uses Kociemba's two-phase algorithm. Its solutions are usually
around 20–23 moves but are **not guaranteed to be globally shortest**;
Kociemba's algorithm does not guarantee that. The default options balance
solution length and computation time and are a proposal for the open solver
metric decision in Master Specification Section 16.
