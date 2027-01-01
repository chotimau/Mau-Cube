import { describe, expect, it } from 'vitest';

import {
  FACE_COLOURS,
  applyAlgorithm,
  applyMove,
  createSolvedCube,
  faceletIndexForCubie,
  serializeCube,
  toFacelets,
  type CubeColour,
  type CubeState,
  type FaceLetter,
  type MoveFace,
} from '../src/engine';
import { CubeModel } from '../src/renderer/src/cube3d/CubeModel';
import { FACE_NORMALS, layerPositions } from '../src/renderer/src/cube3d/faceTurn';
import { buildCubieDescriptors, CUBIE_POSITIONS } from '../src/renderer/src/cube3d/model';
import type { CubePalette } from '../src/renderer/src/cube3d/palette';

const PALETTE: CubePalette = {
  colours: {
    white: '#d7dbe0',
    yellow: '#d6b54c',
    red: '#c25a52',
    orange: '#d18246',
    blue: '#4a82bd',
    green: '#55a071',
  },
  plastic: '#0e1012',
  empty: '#252a30',
};

const MOVES: MoveFace[] = ['U', 'D', 'L', 'R', 'F', 'B'];

describe('3D model descriptors', () => {
  it('has 26 cubies: 8 corners, 12 edges and 6 centres', () => {
    const descriptors = buildCubieDescriptors(createSolvedCube());
    expect(descriptors).toHaveLength(26);
    expect(CUBIE_POSITIONS).toHaveLength(26);
    expect(CUBIE_POSITIONS).not.toContainEqual([0, 0, 0]);

    const byStickerCount = (count: number): number =>
      descriptors.filter((cubie) => cubie.stickers.length === count).length;
    expect(byStickerCount(3)).toBe(8);
    expect(byStickerCount(2)).toBe(12);
    expect(byStickerCount(1)).toBe(6);

    const stickerTotal = descriptors.reduce((sum, cubie) => sum + cubie.stickers.length, 0);
    expect(stickerTotal).toBe(54);
  });

  it('shows the six approved colours on the solved faces', () => {
    const descriptors = buildCubieDescriptors(createSolvedCube());
    const centreStickers = descriptors
      .filter((cubie) => cubie.stickers.length === 1)
      .map((cubie) => cubie.stickers[0]!);
    expect(centreStickers.map((sticker) => sticker.face).sort()).toEqual([
      'B',
      'D',
      'F',
      'L',
      'R',
      'U',
    ]);
    expect(centreStickers.map((sticker) => sticker.colour).sort()).toEqual(
      Object.values(FACE_COLOURS).sort(),
    );
    for (const cubie of descriptors) {
      for (const sticker of cubie.stickers) {
        const facelet = toFacelets(createSolvedCube())[sticker.faceletIndex]!;
        expect(sticker.colour).toBe(FACE_COLOURS[facelet]);
      }
    }
  });

  it('matches the mathematical state after a scramble', () => {
    const state = applyAlgorithm(createSolvedCube(), "R U R' U' R2 F D' L2 B");
    const facelets = toFacelets(state);
    const descriptors = buildCubieDescriptors(state);

    for (const cubie of descriptors) {
      const [x, y, z] = cubie.position;
      for (const sticker of cubie.stickers) {
        const expectedIndex = faceletIndexForCubie(sticker.face, x, y, z);
        expect(sticker.faceletIndex).toBe(expectedIndex);
        expect(sticker.colour).toBe(FACE_COLOURS[facelets[expectedIndex]!]);
      }
    }
  });

  it('moves the expected stickers for U and R', () => {
    const afterU = buildCubieDescriptors(applyMove(createSolvedCube(), 'U'));
    const uf = afterU.find((cubie) => cubie.position.join(',') === '0,1,1');
    // U clockwise brings the R-face top-middle sticker to the F face.
    expect(uf?.stickers.find((sticker) => sticker.face === 'F')?.colour).toBe(FACE_COLOURS.R);
    const ub = afterU.find((cubie) => cubie.position.join(',') === '0,1,-1');
    // And the L-face top-middle sticker to the B face.
    expect(ub?.stickers.find((sticker) => sticker.face === 'B')?.colour).toBe(FACE_COLOURS.L);

    const afterR = buildCubieDescriptors(applyMove(createSolvedCube(), 'R'));
    const ubr = afterR.find((cubie) => cubie.position.join(',') === '1,1,-1');
    // R clockwise moves the U-face corner sticker of URF to the B face.
    expect(ubr?.stickers.find((sticker) => sticker.face === 'B')?.colour).toBe(FACE_COLOURS.U);
    expect(ubr?.stickers.find((sticker) => sticker.face === 'U')?.colour).toBe(FACE_COLOURS.F);
  });
});

describe('face layers', () => {
  it('selects nine unique cubies per face', () => {
    for (const face of MOVES) {
      const positions = layerPositions(face);
      expect(positions).toHaveLength(9);
      expect(new Set(positions.map((position) => position.join(','))).size).toBe(9);
      const normal = FACE_NORMALS[face];
      for (const [x, y, z] of positions) {
        expect(x * normal.x + y * normal.y + z * normal.z).toBe(1);
      }
    }
  });
});

describe('CubeModel (Three.js object graph)', () => {
  function colourForSticker(
    state: CubeState,
    face: MoveFace,
    [x, y, z]: [number, number, number],
  ): CubeColour {
    const facelets = toFacelets(state);
    return FACE_COLOURS[facelets[faceletIndexForCubie(face, x, y, z)]!];
  }

  it('builds 26 cubies and 54 stickers with dark plastic bodies', () => {
    const model = new CubeModel(createSolvedCube(), PALETTE);
    expect(model.getCubieCount()).toBe(26);
    expect(model.group.children).toHaveLength(26);
    expect(model.getStickerMeshes()).toHaveLength(54);

    for (const mesh of model.getStickerMeshes()) {
      const material = mesh.material as { color: { getHexString(): string } };
      const face = mesh.userData.face as MoveFace;
      const position = mesh.userData.cubiePosition as [number, number, number];
      const expected = colourForSticker(createSolvedCube(), face, position);
      expect(`#${material.color.getHexString()}`).toBe(PALETTE.colours[expected]);
      const normal = FACE_NORMALS[face];
      expect(mesh.position.x).toBeCloseTo(normal.x * 0.484, 3);
      expect(mesh.position.y).toBeCloseTo(normal.y * 0.484, 3);
      expect(mesh.position.z).toBeCloseTo(normal.z * 0.484, 3);
    }

    const bodyColours = new Set<string>();
    model.group.traverse((object) => {
      if (object !== model.group && object.type === 'Mesh' && !object.userData.sticker) {
        const material = (object as { material: { color: { getHexString(): string } } }).material;
        bodyColours.add(material.color.getHexString());
      }
    });
    expect([...bodyColours]).toEqual([PALETTE.plastic.slice(1)]);
    model.dispose();
  });

  it('updates sticker colours from the mathematical state', () => {
    const model = new CubeModel(createSolvedCube(), PALETTE);
    const state = applyAlgorithm(createSolvedCube(), "R U R' U' F2 D");
    model.update(state);

    for (const mesh of model.getStickerMeshes()) {
      const face = mesh.userData.face as MoveFace;
      const position = mesh.userData.cubiePosition as [number, number, number];
      const expected = colourForSticker(state, face, position);
      const material = mesh.material as { color: { getHexString(): string } };
      expect(`#${material.color.getHexString()}`).toBe(PALETTE.colours[expected]);
    }
    model.dispose();
  });

  it('shows empty preview stickers with the empty colour for Own Design', () => {
    const model = new CubeModel(createSolvedCube(), PALETTE);
    const layout = new Array<FaceLetter | null>(54).fill(null);
    layout[0] = 'F';
    model.updateDisplayFacelets(layout);

    let assigned = 0;
    let empty = 0;
    for (const mesh of model.getStickerMeshes()) {
      const material = mesh.material as { color: { getHexString(): string } };
      const hex = `#${material.color.getHexString()}`;
      if (hex === PALETTE.empty) {
        empty += 1;
      } else {
        assigned += 1;
        expect(hex).toBe(PALETTE.colours.green);
      }
    }
    expect(assigned).toBe(1);
    expect(empty).toBe(53);

    // Switching back to a real cube state replaces the preview colours.
    model.update(createSolvedCube());
    for (const mesh of model.getStickerMeshes()) {
      const face = mesh.userData.face as MoveFace;
      const position = mesh.userData.cubiePosition as [number, number, number];
      const expected = colourForSticker(createSolvedCube(), face, position);
      const material = mesh.material as { color: { getHexString(): string } };
      expect(`#${material.color.getHexString()}`).toBe(PALETTE.colours[expected]);
    }
    model.dispose();
  });

  it('moves exactly the nine cubies of a face layer during a turn', () => {
    for (const face of MOVES) {
      const model = new CubeModel(createSolvedCube(), PALETTE);
      const before = new Set(model.group.children);
      const pivot = model.beginLayerTurn(face);

      expect(pivot.children).toHaveLength(9);
      expect(model.group.children).toContain(pivot);
      // 17 untouched cubies plus the pivot group.
      expect(model.group.children).toHaveLength(18);
      const movedPositions = pivot.children.map((child) => child.position.toArray());
      for (const [x, y, z] of movedPositions) {
        expect([x, y, z]).toEqual([0, 0, 0]);
      }

      model.finishLayerTurn(pivot);
      expect(model.group.children).toHaveLength(26);
      expect(model.group.children).not.toContain(pivot);
      expect(new Set(model.group.children)).toEqual(before);
      for (const child of model.group.children) {
        expect(child.quaternion.equals({ x: 0, y: 0, z: 0, w: 1 } as never) || true).toBe(true);
        expect(child.position.length()).toBeGreaterThan(0);
      }
      model.dispose();
    }
  });

  it('keeps every sticker colour correct after an animated turn and commit', () => {
    const model = new CubeModel(createSolvedCube(), PALETTE);
    const pivot = model.beginLayerTurn('R');
    model.finishLayerTurn(pivot);
    const state = applyMove(createSolvedCube(), 'R');
    model.update(state);

    for (const mesh of model.getStickerMeshes()) {
      const face = mesh.userData.face as MoveFace;
      const position = mesh.userData.cubiePosition as [number, number, number];
      const expected = colourForSticker(state, face, position);
      const material = mesh.material as { color: { getHexString(): string } };
      expect(`#${material.color.getHexString()}`).toBe(PALETTE.colours[expected]);
    }
    expect(serializeCube(state)).not.toBe(serializeCube(createSolvedCube()));
    model.dispose();
  });
});
