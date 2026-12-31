/**
 * Cube state utilities. All functions are pure and never import Three.js or
 * React, so the engine can be used without the visual interface.
 */

import { CORNER_DEFINITIONS, EDGE_DEFINITIONS } from './cubies';
import { CubeEngineError } from './errors';
import {
  CORNER_COUNT,
  EDGE_COUNT,
  FACELET_COUNT,
  FACE_ORDER,
  SOLVED_FACELETS,
  STICKERS_PER_FACE,
  type FaceLetter,
} from './faces';
import { applyCubieMove, getMoveDefinition, parseMoves, type CubeState, type Move } from './moves';

/** Creates a fresh solved cube. */
export function createSolvedCube(): CubeState {
  return {
    cp: Array.from({ length: CORNER_COUNT }, (_, index) => index),
    co: Array<number>(CORNER_COUNT).fill(0),
    ep: Array.from({ length: EDGE_COUNT }, (_, index) => index),
    eo: Array<number>(EDGE_COUNT).fill(0),
  };
}

/** Returns a deep copy of a cube state. */
export function cloneCube(state: CubeState): CubeState {
  return {
    cp: [...state.cp],
    co: [...state.co],
    ep: [...state.ep],
    eo: [...state.eo],
  };
}

/** True when both states have the same piece positions and orientations. */
export function areCubesEqual(a: CubeState, b: CubeState): boolean {
  for (let i = 0; i < CORNER_COUNT; i += 1) {
    if (a.cp[i] !== b.cp[i] || a.co[i] !== b.co[i]) {
      return false;
    }
  }
  for (let i = 0; i < EDGE_COUNT; i += 1) {
    if (a.ep[i] !== b.ep[i] || a.eo[i] !== b.eo[i]) {
      return false;
    }
  }
  return true;
}

/** True when the cube is in the solved state (centres are fixed). */
export function isSolved(state: CubeState): boolean {
  for (let i = 0; i < CORNER_COUNT; i += 1) {
    if (state.cp[i] !== i || state.co[i] !== 0) {
      return false;
    }
  }
  for (let i = 0; i < EDGE_COUNT; i += 1) {
    if (state.ep[i] !== i || state.eo[i] !== 0) {
      return false;
    }
  }
  return true;
}

/** Applies one standard move. Returns a new state; the input is not changed. */
export function applyMove(state: CubeState, move: Move): CubeState {
  return applyCubieMove(state, getMoveDefinition(move));
}

/** Applies a sequence of moves in order. Returns a new state. */
export function applyMoves(state: CubeState, moves: readonly Move[]): CubeState {
  let current = cloneCube(state);
  for (const move of moves) {
    current = applyCubieMove(current, getMoveDefinition(move));
  }
  return current;
}

/** Parses a move sequence such as "R U R' U'" and applies it. */
export function applyAlgorithm(state: CubeState, notation: string): CubeState {
  return applyMoves(state, parseMoves(notation));
}

/**
 * Converts a cubie state to the 54 stickers in U, R, F, D, L, B order.
 * Corner orientation rotates the three stickers within their position.
 */
export function toFacelets(state: CubeState): FaceLetter[] {
  const facelets: FaceLetter[] = [...SOLVED_FACELETS];

  for (let position = 0; position < CORNER_COUNT; position += 1) {
    const definition = CORNER_DEFINITIONS[position]!;
    const piece = CORNER_DEFINITIONS[state.cp[position]!]!;
    const orientation = state.co[position]!;
    for (let n = 0; n < 3; n += 1) {
      facelets[definition.facelets[(n + orientation) % 3]!] = piece.colours[n]!;
    }
  }

  for (let position = 0; position < EDGE_COUNT; position += 1) {
    const definition = EDGE_DEFINITIONS[position]!;
    const piece = EDGE_DEFINITIONS[state.ep[position]!]!;
    const orientation = state.eo[position]!;
    for (let n = 0; n < 2; n += 1) {
      facelets[definition.facelets[(n + orientation) % 2]!] = piece.colours[n]!;
    }
  }

  return facelets;
}

/** Returns the nine stickers of one face as rows of three. */
export function getFaceGrid(state: CubeState, face: FaceLetter): FaceLetter[][] {
  const facelets = toFacelets(state);
  const offset = FACE_ORDER.indexOf(face) * STICKERS_PER_FACE;
  return [0, 1, 2].map((row) => facelets.slice(offset + row * 3, offset + row * 3 + 3));
}

/** Serialises a cube state as a 54-character facelet string (U R F D L B). */
export function serializeCube(state: CubeState): string {
  return toFacelets(state).join('');
}

/**
 * Rebuilds a cube state from a 54-character facelet string.
 * Checks structure (length, letters, one of each corner and edge piece).
 * Physical legality checks such as parity belong to the validation phase.
 */
export function deserializeCube(text: string): CubeState {
  const facelets = [...text.trim()];
  if (facelets.length !== FACELET_COUNT) {
    throw new CubeEngineError(
      'INVALID_SERIALISATION',
      `Cube facelet text must have ${FACELET_COUNT} characters, got ${facelets.length}.`,
    );
  }
  for (const facelet of facelets) {
    if (!FACE_ORDER.includes(facelet as FaceLetter)) {
      throw new CubeEngineError(
        'INVALID_SERIALISATION',
        `Unknown cube facelet character: "${facelet}".`,
      );
    }
  }

  const cp: number[] = [];
  const co: number[] = [];
  const ep: number[] = [];
  const eo: number[] = [];

  const cornerFaces = facelets.map((value) => value as FaceLetter);

  for (let position = 0; position < CORNER_COUNT; position += 1) {
    const definition = CORNER_DEFINITIONS[position]!;
    const colours = definition.facelets.map((index) => cornerFaces[index]!);
    const pieceIndex = CORNER_DEFINITIONS.findIndex(
      (piece) =>
        colours.every((colour) => piece.colours.includes(colour)) && new Set(colours).size === 3,
    );
    if (pieceIndex === -1) {
      throw new CubeEngineError(
        'INVALID_SERIALISATION',
        `Corner ${definition.name} has an impossible set of colours.`,
      );
    }
    const piece = CORNER_DEFINITIONS[pieceIndex]!;
    const matched = [...colours].every((colour) => piece.colours.includes(colour));
    if (!matched) {
      throw new CubeEngineError(
        'INVALID_SERIALISATION',
        `Corner ${definition.name} has an impossible set of colours.`,
      );
    }
    const twist = colours.findIndex((colour) => colour === 'U' || colour === 'D');
    if (twist === -1) {
      throw new CubeEngineError(
        'INVALID_SERIALISATION',
        `Corner ${definition.name} has no U or D sticker.`,
      );
    }
    cp.push(pieceIndex);
    co.push(twist);
  }

  for (let position = 0; position < EDGE_COUNT; position += 1) {
    const definition = EDGE_DEFINITIONS[position]!;
    const colours = definition.facelets.map((index) => cornerFaces[index]!);
    const pieceIndex = EDGE_DEFINITIONS.findIndex(
      (piece) => piece.colours[0] === colours[0] && piece.colours[1] === colours[1],
    );
    const flippedIndex = EDGE_DEFINITIONS.findIndex(
      (piece) => piece.colours[0] === colours[1] && piece.colours[1] === colours[0],
    );
    if (pieceIndex === -1 && flippedIndex === -1) {
      throw new CubeEngineError(
        'INVALID_SERIALISATION',
        `Edge ${definition.name} has an impossible set of colours.`,
      );
    }
    if (pieceIndex !== -1) {
      ep.push(pieceIndex);
      eo.push(0);
    } else {
      ep.push(flippedIndex);
      eo.push(1);
    }
  }

  if (new Set(cp).size !== CORNER_COUNT) {
    throw new CubeEngineError(
      'INVALID_SERIALISATION',
      'Corner pieces appear more than once or are missing.',
    );
  }
  if (new Set(ep).size !== EDGE_COUNT) {
    throw new CubeEngineError(
      'INVALID_SERIALISATION',
      'Edge pieces appear more than once or are missing.',
    );
  }

  return { cp, co, ep, eo };
}

/** Checks that a serialised string has the right structure without keeping state. */
export function isValidSerialisation(text: string): boolean {
  try {
    deserializeCube(text);
    return true;
  } catch {
    return false;
  }
}
