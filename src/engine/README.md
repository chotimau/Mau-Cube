# Cube engine (Phase 3)

Pure TypeScript cube engine. It has no Three.js or React imports and works in
Node.js.

- `faces.ts` — face letters (`U R F D L B`), the fixed centre colours, the 54
  sticker positions and the mapping from 3D cubie coordinates to facelets.
- `cubies.ts` — corner and edge piece tables (Kociemba-compatible). Corner
  order: URF UFL ULB UBR DFR DLF DBL DRB. Edge order: UR UF UL UB DR DF DL DB
  FR FL BL BR.
- `moves.ts` — state shape (`cp/co/ep/eo`), move notation, the 18 move tables
  and sequence helpers.
- `state.ts` — solved state, clone, compare, apply, reverse, solved check,
  facelets, serialise and deserialise.
- `errors.ts` — `CubeEngineError`.
- `validation.ts` — physical legality checks for `CubeState` objects
  (`validateCubeState`) and 54-character facelet strings or arrays
  (`validateFacelets`). Returns specific issues: malformed state, incomplete
  input, facelet count, unknown colour, colour count, centre arrangement,
  corner or edge pieces, corner orientation, edge orientation and permutation
  parity. Phase 4 uses it before solving.

State shape:

```ts
interface CubeState {
  cp: number[]; // corner piece at each corner position, length 8
  co: number[]; // corner orientation 0–2 at each corner position
  ep: number[]; // edge piece at each edge position, length 12
  eo: number[]; // edge orientation 0–1 at each edge position
}
```

Centres are fixed and never stored as moving pieces. Their colours come from
`FACE_COLOURS` (U white, R red, F green, D yellow, L orange, B blue).

All state functions are pure: a move returns a new state and does not change
the input.

```ts
import {
  applyAlgorithm,
  createSolvedCube,
  isSolved,
  serializeCube,
  deserializeCube,
} from './engine';

const cube = applyAlgorithm(createSolvedCube(), "R U R' U'");
serializeCube(cube); // 54-letter facelet string, U R F D L B order
deserializeCube(serializeCube(cube)); // equal cube
```
