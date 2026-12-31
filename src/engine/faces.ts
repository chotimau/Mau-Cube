/**
 * Face, colour and facelet index definitions.
 *
 * Face order is U, R, F, D, L, B. Each face has nine stickers in row-major
 * order as seen from outside the cube. This is the standard 54-character
 * facelet order used by Kociemba-style solvers.
 */

export type FaceLetter = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';

export type CubeColour = 'white' | 'yellow' | 'red' | 'orange' | 'blue' | 'green';

export const FACE_ORDER: readonly FaceLetter[] = ['U', 'R', 'F', 'D', 'L', 'B'];

export const FACES_PER_CUBE = 6;
export const STICKERS_PER_FACE = 9;
export const FACELET_COUNT = 54;
export const CORNER_COUNT = 8;
export const EDGE_COUNT = 12;

/** Fixed colour of each face centre, using the standard western colour scheme. */
export const FACE_COLOURS: Record<FaceLetter, CubeColour> = {
  U: 'white',
  R: 'red',
  F: 'green',
  D: 'yellow',
  L: 'orange',
  B: 'blue',
};

/** Facelet colours of a solved cube: U*9 R*9 F*9 D*9 L*9 B*9. */
export const SOLVED_FACELETS: readonly FaceLetter[] = FACE_ORDER.flatMap((face) =>
  Array<FaceLetter>(STICKERS_PER_FACE).fill(face),
);

export function faceOrderIndex(face: FaceLetter): number {
  return FACE_ORDER.indexOf(face);
}

/** Row-major facelet index (0–53) for a face row and column (0–2). */
export function faceletIndex(face: FaceLetter, row: number, col: number): number {
  if (row < 0 || row > 2 || col < 0 || col > 2) {
    throw new RangeError(`Facelet row and column must be 0–2, got ${row}, ${col}.`);
  }
  return faceOrderIndex(face) * STICKERS_PER_FACE + row * 3 + col;
}

/**
 * Facelet index for a sticker on a cubie slot at integer coordinates x, y, z
 * (each -1, 0 or 1). Coordinates: +X = R, -X = L, +Y = U, -Y = D, +Z = F, -Z = B.
 * The cubie must lie on the given face.
 */
export function faceletIndexForCubie(face: FaceLetter, x: number, y: number, z: number): number {
  let row: number;
  let col: number;

  switch (face) {
    case 'U':
      if (y !== 1) throw new RangeError('U facelet requires y = 1.');
      row = z + 1;
      col = x + 1;
      break;
    case 'R':
      if (x !== 1) throw new RangeError('R facelet requires x = 1.');
      row = 1 - y;
      col = 1 - z;
      break;
    case 'F':
      if (z !== 1) throw new RangeError('F facelet requires z = 1.');
      row = 1 - y;
      col = x + 1;
      break;
    case 'D':
      if (y !== -1) throw new RangeError('D facelet requires y = -1.');
      row = 1 - z;
      col = x + 1;
      break;
    case 'L':
      if (x !== -1) throw new RangeError('L facelet requires x = -1.');
      row = 1 - y;
      col = z + 1;
      break;
    case 'B':
      if (z !== -1) throw new RangeError('B facelet requires z = -1.');
      row = 1 - y;
      col = 1 - x;
      break;
  }

  return faceletIndex(face, row, col);
}
