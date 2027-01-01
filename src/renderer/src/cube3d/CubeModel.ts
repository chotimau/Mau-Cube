import * as THREE from 'three';

import {
  FACE_COLOURS,
  faceletIndexForCubie,
  toFacelets,
  type CubeState,
  type FaceLetter,
  type MoveFace,
} from '../../../engine';
import { FACE_NORMALS, dot, type Vec3 } from './faceTurn';
import { buildCubieDescriptors } from './model';
import type { CubePalette } from './palette';

interface SlotSticker {
  mesh: THREE.Mesh;
  face: MoveFace;
}

interface CubieSlot {
  position: THREE.Vector3;
  group: THREE.Group;
  stickers: SlotSticker[];
}

const CUBIE_SIZE = 0.96;
const STICKER_SIZE = 0.8;
const STICKER_OFFSET = 0.484;

function createStickerGeometry(): THREE.ShapeGeometry {
  const half = STICKER_SIZE / 2;
  const radius = 0.1;
  const shape = new THREE.Shape();
  shape.moveTo(-half + radius, -half);
  shape.lineTo(half - radius, -half);
  shape.quadraticCurveTo(half, -half, half, -half + radius);
  shape.lineTo(half, half - radius);
  shape.quadraticCurveTo(half, half, half - radius, half);
  shape.lineTo(-half + radius, half);
  shape.quadraticCurveTo(-half, half, -half, half - radius);
  shape.lineTo(-half, -half + radius);
  shape.quadraticCurveTo(-half, -half, -half + radius, -half);
  return new THREE.ShapeGeometry(shape, 6);
}

function placeSticker(mesh: THREE.Mesh, face: MoveFace): void {
  switch (face) {
    case 'F':
      mesh.position.set(0, 0, STICKER_OFFSET);
      break;
    case 'B':
      mesh.position.set(0, 0, -STICKER_OFFSET);
      mesh.rotation.y = Math.PI;
      break;
    case 'R':
      mesh.position.set(STICKER_OFFSET, 0, 0);
      mesh.rotation.y = Math.PI / 2;
      break;
    case 'L':
      mesh.position.set(-STICKER_OFFSET, 0, 0);
      mesh.rotation.y = -Math.PI / 2;
      break;
    case 'U':
      mesh.position.set(0, STICKER_OFFSET, 0);
      mesh.rotation.x = -Math.PI / 2;
      break;
    case 'D':
      mesh.position.set(0, -STICKER_OFFSET, 0);
      mesh.rotation.x = Math.PI / 2;
      break;
  }
}

/**
 * Three.js model of the 26 visible cubies: a dark plastic body per cubie and a
 * rounded sticker on each outer face. Sticker colours and positions always
 * come from the mathematical cube state passed to update().
 */
export class CubeModel {
  readonly group = new THREE.Group();

  private readonly slots: CubieSlot[] = [];
  private readonly stickerMeshes: THREE.Mesh[] = [];
  private readonly stickerMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly bodyGeometry: THREE.BoxGeometry;
  private readonly stickerGeometry: THREE.ShapeGeometry;
  private readonly bodyMaterial: THREE.MeshStandardMaterial;
  private readonly palette: CubePalette;

  constructor(state: CubeState, palette: CubePalette) {
    this.palette = palette;
    this.group.name = 'mau-cube';
    this.bodyGeometry = new THREE.BoxGeometry(CUBIE_SIZE, CUBIE_SIZE, CUBIE_SIZE);
    this.stickerGeometry = createStickerGeometry();
    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: palette.plastic,
      roughness: 0.85,
      metalness: 0.05,
    });

    const descriptors = buildCubieDescriptors(state);

    for (const descriptor of descriptors) {
      const [x, y, z] = descriptor.position;
      const slotGroup = new THREE.Group();
      slotGroup.position.set(x, y, z);
      slotGroup.name = `cubie-${x},${y},${z}`;

      const body = new THREE.Mesh(this.bodyGeometry, this.bodyMaterial);
      slotGroup.add(body);

      const stickers: SlotSticker[] = [];
      for (const sticker of descriptor.stickers) {
        const material = new THREE.MeshStandardMaterial({
          color: palette.colours[sticker.colour],
          roughness: 0.52,
          metalness: 0.02,
        });
        const mesh = new THREE.Mesh(this.stickerGeometry, material);
        placeSticker(mesh, sticker.face);
        mesh.name = `sticker-${sticker.face}-${x},${y},${z}`;
        mesh.userData = {
          sticker: true,
          face: sticker.face,
          cubiePosition: [x, y, z] as [number, number, number],
        };
        this.stickerMaterials.push(material);
        this.stickerMeshes.push(mesh);
        slotGroup.add(mesh);
        stickers.push({ mesh, face: sticker.face });
      }

      this.group.add(slotGroup);
      this.slots.push({ position: new THREE.Vector3(x, y, z), group: slotGroup, stickers });
    }
  }

  /** Updates every sticker colour from the mathematical state. */
  update(state: CubeState): void {
    const facelets = toFacelets(state);
    for (const slot of this.slots) {
      const [x, y, z] = [slot.position.x, slot.position.y, slot.position.z];
      for (const sticker of slot.stickers) {
        const index = faceletIndexForCubie(sticker.face, x, y, z);
        const colour = FACE_COLOURS[facelets[index]!];
        (sticker.mesh.material as THREE.MeshStandardMaterial).color.set(
          this.palette.colours[colour],
        );
      }
    }
  }

  /**
   * Updates sticker colours from an Own Design sticker layout. Empty stickers
   * (null) use the empty colour token, so partial designs preview correctly.
   */
  updateDisplayFacelets(stickers: readonly (FaceLetter | null)[]): void {
    for (const slot of this.slots) {
      const [x, y, z] = [slot.position.x, slot.position.y, slot.position.z];
      for (const sticker of slot.stickers) {
        const index = faceletIndexForCubie(sticker.face, x, y, z);
        const letter = stickers[index];
        const colour =
          letter === null || letter === undefined
            ? this.palette.empty
            : this.palette.colours[FACE_COLOURS[letter]];
        (sticker.mesh.material as THREE.MeshStandardMaterial).color.set(colour);
      }
    }
  }

  /** Moves the nine cubies of a face layer into a pivot group at the origin. */
  beginLayerTurn(face: MoveFace): THREE.Group {
    const normal: Vec3 = FACE_NORMALS[face];
    const pivot = new THREE.Group();
    pivot.name = `pivot-${face}`;

    for (const slot of this.slots) {
      if (dot({ x: slot.position.x, y: slot.position.y, z: slot.position.z }, normal) === 1) {
        this.group.remove(slot.group);
        slot.group.position.set(0, 0, 0);
        slot.group.quaternion.identity();
        pivot.add(slot.group);
      }
    }

    this.group.add(pivot);
    return pivot;
  }

  /** Returns the cubies of a layer to their slots. Call update() after this. */
  finishLayerTurn(pivot: THREE.Group): void {
    for (const slot of this.slots) {
      if (slot.group.parent === pivot) {
        pivot.remove(slot.group);
        slot.group.position.copy(slot.position);
        slot.group.quaternion.identity();
        this.group.add(slot.group);
      }
    }
    this.group.remove(pivot);
  }

  getStickerMeshes(): readonly THREE.Mesh[] {
    return this.stickerMeshes;
  }

  getCubieCount(): number {
    return this.slots.length;
  }

  dispose(): void {
    this.bodyGeometry.dispose();
    this.stickerGeometry.dispose();
    this.bodyMaterial.dispose();
    for (const material of this.stickerMaterials) {
      material.dispose();
    }
    this.group.clear();
  }
}
