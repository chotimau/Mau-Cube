import {
  FACE_COLOURS,
  faceletIndexForCubie,
  toFacelets,
  type CubeColour,
  type CubeState,
  type FaceLetter,
  type MoveFace,
} from '../../../engine';
import { FACE_NORMALS } from './faceTurn';

/**
 * Pure description of the 3D cube model, independent of Three.js.
 * Used by the renderer and by tests that check the visual matches the math state.
 */

export interface StickerDescriptor {
  face: MoveFace;
  faceletIndex: number;
  colour: CubeColour;
}

export interface CubieDescriptor {
  position: [number, number, number];
  stickers: StickerDescriptor[];
}

/** Coordinates of the 26 visible cubies (all grid slots except the hidden centre). */
export const CUBIE_POSITIONS: readonly [number, number, number][] = (() => {
  const positions: Array<[number, number, number]> = [];
  for (let x = -1; x <= 1; x += 1) {
    for (let y = -1; y <= 1; y += 1) {
      for (let z = -1; z <= 1; z += 1) {
        if (x !== 0 || y !== 0 || z !== 0) {
          positions.push([x, y, z]);
        }
      }
    }
  }
  return positions;
})();

/** Outer faces of a cubie slot. A slot can have 1, 2 or 3 stickers. */
export function facesForPosition(
  x: number,
  y: number,
  z: number,
): Array<{ face: FaceLetter; normal: { x: number; y: number; z: number } }> {
  const faces: Array<{ face: FaceLetter; normal: { x: number; y: number; z: number } }> = [];
  if (y === 1) faces.push({ face: 'U', normal: FACE_NORMALS.U });
  if (y === -1) faces.push({ face: 'D', normal: FACE_NORMALS.D });
  if (x === 1) faces.push({ face: 'R', normal: FACE_NORMALS.R });
  if (x === -1) faces.push({ face: 'L', normal: FACE_NORMALS.L });
  if (z === 1) faces.push({ face: 'F', normal: FACE_NORMALS.F });
  if (z === -1) faces.push({ face: 'B', normal: FACE_NORMALS.B });
  return faces;
}

/**
 * Builds the sticker layout for a state. There are always 26 cubies and 54
 * stickers. The colour of each sticker comes from the matching facelet of the
 * mathematical state.
 */
export function buildCubieDescriptors(state: CubeState): CubieDescriptor[] {
  const facelets = toFacelets(state);

  return CUBIE_POSITIONS.map(([x, y, z]) => {
    const stickers: StickerDescriptor[] = facesForPosition(x, y, z).map(({ face }) => {
      const index = faceletIndexForCubie(face, x, y, z);
      return {
        face: face as MoveFace,
        faceletIndex: index,
        colour: FACE_COLOURS[facelets[index]!],
      };
    });
    return { position: [x, y, z], stickers };
  });
}
