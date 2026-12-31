import type { Move, MoveFace } from '../../../engine';

/**
 * Turns a sticker drag into a standard face move. Pure math; no Three.js.
 *
 * Coordinates match the 3D model: cube centre at the origin, +X = R, +Y = U,
 * +Z = F, cubie centres on the integer grid -1, 0, 1.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const FACE_NORMALS: Record<MoveFace, Vec3> = {
  U: { x: 0, y: 1, z: 0 },
  D: { x: 0, y: -1, z: 0 },
  R: { x: 1, y: 0, z: 0 },
  L: { x: -1, y: 0, z: 0 },
  F: { x: 0, y: 0, z: 1 },
  B: { x: 0, y: 0, z: -1 },
};

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v.x, v.y, v.z);
  if (length === 0) {
    return { x: 0, y: 0, z: 0 };
  }
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

function tangentAxes(normal: Vec3): [Vec3, Vec3] {
  if (Math.abs(normal.x) === 1) {
    return [
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: 1 },
    ];
  }
  if (Math.abs(normal.y) === 1) {
    return [
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 0, z: 1 },
    ];
  }
  return [
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
  ];
}

export interface FaceDragInput {
  face: MoveFace;
  /** Hit point in cube coordinates (origin at the cube centre). */
  point: Vec3;
  /** Drag in screen pixels: x right, y down. */
  dragX: number;
  dragY: number;
  /** Camera right and up vectors in cube/world coordinates. */
  cameraRight: Vec3;
  cameraUp: Vec3;
}

/**
 * Finds the face move for a drag on a sticker.
 *
 * The drag direction picks a tangent on the face. The rotation sign comes from
 * the hit point relative to the face centre, so the grabbed area moves with
 * the pointer. For a drag that starts on the centre sticker, a horizontal drag
 * turns the face clockwise for a rightward move and a vertical drag turns it
 * clockwise for a downward move.
 */
export function resolveFaceTurn(input: FaceDragInput): Move {
  const normal = FACE_NORMALS[input.face];
  const drag = { x: input.dragX, y: input.dragY };
  const [axisA, axisB] = tangentAxes(normal);

  // Screen direction of a world tangent: right is +x, up is -y in screen pixels.
  const screenDirection = (axis: Vec3): { x: number; y: number } => ({
    x: dot(axis, input.cameraRight),
    y: -dot(axis, input.cameraUp),
  });

  const dirA = screenDirection(axisA);
  const dirB = screenDirection(axisB);
  const scoreA = drag.x * dirA.x + drag.y * dirA.y;
  const scoreB = drag.x * dirB.x + drag.y * dirB.y;

  const chosenAxis = Math.abs(scoreA) >= Math.abs(scoreB) ? axisA : axisB;
  const chosenScore = Math.abs(scoreA) >= Math.abs(scoreB) ? scoreA : scoreB;
  const sign = chosenScore >= 0 ? 1 : -1;
  const tangent: Vec3 = { x: chosenAxis.x * sign, y: chosenAxis.y * sign, z: chosenAxis.z * sign };

  // Radial direction from the face centre toward the hit point.
  const radial: Vec3 = {
    x: input.point.x - normal.x,
    y: input.point.y - normal.y,
    z: input.point.z - normal.z,
  };

  let rotationDirection = dot(cross(normal, radial), tangent);

  if (Math.abs(rotationDirection) < 1e-6) {
    // Hit near the centre sticker: use the screen "up" for horizontal drags
    // and screen "right" for vertical drags, projected onto the face plane.
    const fallback = Math.abs(drag.x) >= Math.abs(drag.y) ? input.cameraUp : input.cameraRight;
    const normalComponent = dot(fallback, normal);
    const projected: Vec3 = {
      x: fallback.x - normal.x * normalComponent,
      y: fallback.y - normal.y * normalComponent,
      z: fallback.z - normal.z * normalComponent,
    };
    rotationDirection = dot(cross(normal, normalize(projected)), tangent);
  }

  if (Math.abs(rotationDirection) < 1e-6) {
    rotationDirection = -1;
  }

  // Clockwise (viewed from outside) is a negative rotation about the outward normal.
  return (rotationDirection < 0 ? input.face : `${input.face}'`) as Move;
}

/** Integer cubie positions in the layer of a face (9 slots). */
export function layerPositions(face: MoveFace): Array<[number, number, number]> {
  const normal = FACE_NORMALS[face];
  const positions: Array<[number, number, number]> = [];
  for (let x = -1; x <= 1; x += 1) {
    for (let y = -1; y <= 1; y += 1) {
      for (let z = -1; z <= 1; z += 1) {
        if (dot({ x, y, z }, normal) === 1) {
          positions.push([x, y, z]);
        }
      }
    }
  }
  return positions;
}
