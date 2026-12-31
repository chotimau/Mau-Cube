/**
 * Corner and edge piece tables (Kociemba-compatible).
 *
 * Corner positions (ids 0–7): URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB.
 * Edge positions (ids 0–11): UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR.
 *
 * Corner orientation: 0–2. Edge orientation: 0–1.
 */

import { CORNER_COUNT, EDGE_COUNT, type FaceLetter, faceletIndex } from './faces';

export interface CornerPieceDefinition {
  readonly name: string;
  /** Facelet positions of the three stickers at this corner position. */
  readonly facelets: readonly [number, number, number];
  /** Colour face of each sticker when the piece is solved at this position. */
  readonly colours: readonly [FaceLetter, FaceLetter, FaceLetter];
}

export interface EdgePieceDefinition {
  readonly name: string;
  readonly facelets: readonly [number, number];
  readonly colours: readonly [FaceLetter, FaceLetter];
}

export const CORNER_DEFINITIONS: readonly CornerPieceDefinition[] = [
  {
    name: 'URF',
    facelets: [faceletIndex('U', 2, 2), faceletIndex('R', 0, 0), faceletIndex('F', 0, 2)],
    colours: ['U', 'R', 'F'],
  },
  {
    name: 'UFL',
    facelets: [faceletIndex('U', 2, 0), faceletIndex('F', 0, 0), faceletIndex('L', 0, 2)],
    colours: ['U', 'F', 'L'],
  },
  {
    name: 'ULB',
    facelets: [faceletIndex('U', 0, 0), faceletIndex('L', 0, 0), faceletIndex('B', 0, 2)],
    colours: ['U', 'L', 'B'],
  },
  {
    name: 'UBR',
    facelets: [faceletIndex('U', 0, 2), faceletIndex('B', 0, 0), faceletIndex('R', 0, 2)],
    colours: ['U', 'B', 'R'],
  },
  {
    name: 'DFR',
    facelets: [faceletIndex('D', 0, 2), faceletIndex('F', 2, 2), faceletIndex('R', 2, 0)],
    colours: ['D', 'F', 'R'],
  },
  {
    name: 'DLF',
    facelets: [faceletIndex('D', 0, 0), faceletIndex('L', 2, 2), faceletIndex('F', 2, 0)],
    colours: ['D', 'L', 'F'],
  },
  {
    name: 'DBL',
    facelets: [faceletIndex('D', 2, 0), faceletIndex('B', 2, 2), faceletIndex('L', 2, 0)],
    colours: ['D', 'B', 'L'],
  },
  {
    name: 'DRB',
    facelets: [faceletIndex('D', 2, 2), faceletIndex('R', 2, 2), faceletIndex('B', 2, 0)],
    colours: ['D', 'R', 'B'],
  },
];

export const EDGE_DEFINITIONS: readonly EdgePieceDefinition[] = [
  { name: 'UR', facelets: [faceletIndex('U', 1, 2), faceletIndex('R', 0, 1)], colours: ['U', 'R'] },
  { name: 'UF', facelets: [faceletIndex('U', 2, 1), faceletIndex('F', 0, 1)], colours: ['U', 'F'] },
  { name: 'UL', facelets: [faceletIndex('U', 1, 0), faceletIndex('L', 0, 1)], colours: ['U', 'L'] },
  { name: 'UB', facelets: [faceletIndex('U', 0, 1), faceletIndex('B', 0, 1)], colours: ['U', 'B'] },
  { name: 'DR', facelets: [faceletIndex('D', 1, 2), faceletIndex('R', 2, 1)], colours: ['D', 'R'] },
  { name: 'DF', facelets: [faceletIndex('D', 0, 1), faceletIndex('F', 2, 1)], colours: ['D', 'F'] },
  { name: 'DL', facelets: [faceletIndex('D', 1, 0), faceletIndex('L', 2, 1)], colours: ['D', 'L'] },
  { name: 'DB', facelets: [faceletIndex('D', 2, 1), faceletIndex('B', 2, 1)], colours: ['D', 'B'] },
  { name: 'FR', facelets: [faceletIndex('F', 1, 2), faceletIndex('R', 1, 0)], colours: ['F', 'R'] },
  { name: 'FL', facelets: [faceletIndex('F', 1, 0), faceletIndex('L', 1, 2)], colours: ['F', 'L'] },
  { name: 'BL', facelets: [faceletIndex('B', 1, 2), faceletIndex('L', 1, 0)], colours: ['B', 'L'] },
  { name: 'BR', facelets: [faceletIndex('B', 1, 0), faceletIndex('R', 1, 2)], colours: ['B', 'R'] },
];

if (CORNER_DEFINITIONS.length !== CORNER_COUNT || EDGE_DEFINITIONS.length !== EDGE_COUNT) {
  throw new Error('Corner or edge definition table has the wrong size.');
}
