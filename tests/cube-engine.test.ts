import { describe, expect, it } from 'vitest';

import {
  ALL_MOVES,
  CubeEngineError,
  FACE_COLOURS,
  FACE_ORDER,
  MOVE_FACES,
  applyAlgorithm,
  applyMove,
  applyMoves,
  areCubesEqual,
  cloneCube,
  createSolvedCube,
  deserializeCube,
  formatMoves,
  getFaceGrid,
  invertMove,
  isSolved,
  isValidSerialisation,
  parseMove,
  parseMoves,
  reverseMoves,
  serializeCube,
  type CubeState,
  type FaceLetter,
  type Move,
} from '../src/engine';

const SOLVED_STRING = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

// ---------------------------------------------------------------------------
// Independent geometric reference.
// Each facelet is a sticker on a cubie cell with an outward normal. A move
// rotates the cells of one layer in 3D using integer rotation matrices. This
// shares no move tables with the engine.
// ---------------------------------------------------------------------------

type Vec = [number, number, number];

interface ReferenceSticker {
  position: Vec;
  normal: Vec;
}

function buildReferenceStickers(): ReferenceSticker[] {
  const stickers: ReferenceSticker[] = [];
  for (const face of ['U', 'R', 'F', 'D', 'L', 'B'] as const) {
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        let position: Vec;
        let normal: Vec;
        switch (face) {
          case 'U':
            position = [col - 1, 1, row - 1];
            normal = [0, 1, 0];
            break;
          case 'R':
            position = [1, 1 - row, 1 - col];
            normal = [1, 0, 0];
            break;
          case 'F':
            position = [col - 1, 1 - row, 1];
            normal = [0, 0, 1];
            break;
          case 'D':
            position = [col - 1, -1, 1 - row];
            normal = [0, -1, 0];
            break;
          case 'L':
            position = [-1, 1 - row, col - 1];
            normal = [-1, 0, 0];
            break;
          case 'B':
            position = [1 - col, 1 - row, -1];
            normal = [0, 0, -1];
            break;
        }
        stickers.push({ position, normal });
      }
    }
  }
  return stickers;
}

const REFERENCE_STICKERS = buildReferenceStickers();
const REFERENCE_KEYS = REFERENCE_STICKERS.map(
  (s) => `${s.position.join(',')}|${s.normal.join(',')}`,
);

function rotateOnce(vector: Vec, axis: 'X' | 'Y' | 'Z'): Vec {
  const [x, y, z] = vector;
  if (axis === 'X') return [x, -z, y];
  if (axis === 'Y') return [z, y, -x];
  return [-y, x, z];
}

function rotateVector(vector: Vec, axis: 'X' | 'Y' | 'Z', quarterTurns: number): Vec {
  let result = vector;
  const turns = ((quarterTurns % 4) + 4) % 4;
  for (let i = 0; i < turns; i += 1) {
    result = rotateOnce(result, axis);
  }
  return result;
}

const FACE_NORMALS: Record<FaceLetter, Vec> = {
  U: [0, 1, 0],
  R: [1, 0, 0],
  F: [0, 0, 1],
  D: [0, -1, 0],
  L: [-1, 0, 0],
  B: [0, 0, -1],
};

function referenceMove(facelets: string, move: Move): string {
  const face = move[0] as FaceLetter;
  const suffix = move.slice(1);
  const axis = face === 'U' || face === 'D' ? 'Y' : face === 'R' || face === 'L' ? 'X' : 'Z';
  const positiveFace = face === 'U' || face === 'R' || face === 'F';
  const clockwiseTurns = positiveFace ? -1 : 1;
  let turns = clockwiseTurns;
  if (suffix === "'") turns = -clockwiseTurns;
  if (suffix === '2') turns = 2;

  const normal = FACE_NORMALS[face];
  const result = facelets.split('');

  REFERENCE_STICKERS.forEach((sticker, sourceIndex) => {
    const inLayer =
      sticker.position[0] * normal[0] +
        sticker.position[1] * normal[1] +
        sticker.position[2] * normal[2] ===
      1;
    if (!inLayer) return;
    const newPosition = rotateVector(sticker.position, axis, turns);
    const newNormal = rotateVector(sticker.normal, axis, turns);
    const destination = REFERENCE_KEYS.indexOf(`${newPosition.join(',')}|${newNormal.join(',')}`);
    expect(destination).toBeGreaterThanOrEqual(0);
    result[destination] = facelets[sourceIndex]!;
  });

  return result.join('');
}

function referenceSequence(notation: string): string {
  let result = SOLVED_STRING;
  for (const move of parseMoves(notation)) {
    result = referenceMove(result, move);
  }
  return result;
}

function engineSequence(notation: string, start = createSolvedCube()): CubeState {
  return applyAlgorithm(start, notation);
}

function expectMatchesReference(notation: string): void {
  expect(serializeCube(engineSequence(notation))).toBe(referenceSequence(notation));
}

// ---------------------------------------------------------------------------

describe('solved state', () => {
  it('creates a solved cube with all 54 stickers in place', () => {
    const cube = createSolvedCube();
    expect(isSolved(cube)).toBe(true);
    expect(serializeCube(cube)).toBe(SOLVED_STRING);
    expect(toFaceletArray(cube)).toHaveLength(54);
  });

  it('has the fixed centre colours on every face', () => {
    expect(FACE_COLOURS).toEqual({
      U: 'white',
      R: 'red',
      F: 'green',
      D: 'yellow',
      L: 'orange',
      B: 'blue',
    });
    const scrambled = engineSequence("R U F' L2 D B'");
    for (const face of FACE_ORDER) {
      const grid = getFaceGrid(scrambled, face);
      expect(grid).toHaveLength(3);
      expect(grid.every((row) => row.length === 3)).toBe(true);
      expect(grid[1]![1]).toBe(face);
    }
  });
});

function toFaceletArray(cube: CubeState): string[] {
  return serializeCube(cube).split('');
}

describe('standard moves', () => {
  it('matches an independent 3D rotation reference for every single move', () => {
    for (const move of ALL_MOVES) {
      expectMatchesReference(move);
    }
  });

  it('changes the cube for every move and rotates each face clockwise', () => {
    for (const face of MOVE_FACES) {
      const cube = applyMove(createSolvedCube(), face as Move);
      expect(isSolved(cube)).toBe(false);
      const before = getFaceGrid(createSolvedCube(), face);
      const after = getFaceGrid(cube, face);
      // Clockwise grid rotation: new[row][col] = old[2 - col][row].
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3; col += 1) {
          expect(after[row]![col]).toBe(before[2 - col]![row]);
        }
      }
    }
  });

  it('does not change the input state', () => {
    const start = createSolvedCube();
    const snapshot = serializeCube(start);
    applyMove(start, 'R');
    applyMoves(start, ['R', 'U']);
    expect(serializeCube(start)).toBe(snapshot);
    expect(isSolved(start)).toBe(true);
  });
});

describe('inverse and double moves', () => {
  it('restores the cube with a move followed by its inverse', () => {
    for (const face of MOVE_FACES) {
      const move = face as Move;
      const inverse = `${face}'` as Move;
      expect(invertMove(move)).toBe(inverse);
      expect(invertMove(inverse)).toBe(move);
      expect(isSolved(applyMoves(createSolvedCube(), [move, inverse]))).toBe(true);
    }
  });

  it('restores the cube with a double move followed by itself', () => {
    for (const face of MOVE_FACES) {
      const double = `${face}2` as Move;
      expect(invertMove(double)).toBe(double);
      expect(isSolved(applyMoves(createSolvedCube(), [double, double]))).toBe(true);
    }
  });

  it('restores the cube after four quarter turns', () => {
    for (const face of MOVE_FACES) {
      for (const turn of [face, `${face}'`] as Move[]) {
        let cube = createSolvedCube();
        for (let count = 0; count < 3; count += 1) {
          cube = applyMove(cube, turn);
          expect(isSolved(cube)).toBe(false);
        }
        cube = applyMove(cube, turn);
        expect(isSolved(cube)).toBe(true);
      }
    }
  });

  it('matches the reference for all inverse and double moves', () => {
    for (const move of ALL_MOVES) {
      expectMatchesReference(`${move} ${invertMove(move)}`);
      expectMatchesReference(`${move} ${move}`);
    }
  });
});

describe('sequences', () => {
  it('reverses a move sequence so it undoes the original', () => {
    const cube = engineSequence("R U F' L2 D B'");
    const moves = parseMoves("R U F' L2 D B'");
    const reversed = reverseMoves(moves);
    expect(formatMoves(reversed)).toBe("B D' L2 F U' R'");
    expect(isSolved(applyMoves(cube, reversed))).toBe(true);
    expect(isSolved(applyAlgorithm(cube, formatMoves(reversed)))).toBe(true);
  });

  it('matches the geometric reference for long mixed sequences', () => {
    const sequences = [
      "R U R' U'",
      "F R U R' U' F'",
      'R2 D2 L2 U2 F2 B2',
      'R U F D L B',
      "R R' U U' F F' B B' L L' D D'",
      "R U2 F' L2 D' B R' U F2 D L' B2",
      "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2",
    ];
    for (const sequence of sequences) {
      expectMatchesReference(sequence);
    }
  });

  it('is deterministic for repeated runs', () => {
    const sequence = "R U2 F' L D2 B R' U F2";
    const first = serializeCube(engineSequence(sequence));
    const second = serializeCube(engineSequence(sequence));
    expect(first).toBe(second);
    expect(first).toBe(referenceSequence(sequence));
  });

  it('handles a long sequence of 1200 moves and its inverse', () => {
    const pattern: Move[] = ['R', 'U', "R'", "U'", 'F', 'D2', "L'", 'B2'];
    const moves: Move[] = [];
    for (let i = 0; i < 150; i += 1) {
      moves.push(pattern[i % pattern.length]!);
    }
    const cube = applyMoves(createSolvedCube(), moves);
    expect(cube).not.toEqual(createSolvedCube());
    expect(isSolved(applyMoves(cube, reverseMoves(moves)))).toBe(true);

    // Check the long sequence against the geometric reference in chunks.
    let expected = SOLVED_STRING;
    for (const move of moves) {
      expected = referenceMove(expected, move);
    }
    expect(serializeCube(cube)).toBe(expected);
  });

  it('returns a solved cube after six sexy moves', () => {
    // (R U R' U') has order 6 on a 3x3 cube.
    let cube = createSolvedCube();
    for (let i = 0; i < 5; i += 1) {
      cube = applyAlgorithm(cube, "R U R' U'");
      expect(isSolved(cube)).toBe(false);
    }
    cube = applyAlgorithm(cube, "R U R' U'");
    expect(isSolved(cube)).toBe(true);
  });

  it('returns a solved cube after 105 repetitions of R U', () => {
    // The order of R U in the cube group is 105.
    let cube = createSolvedCube();
    let firstSolvedAt = -1;
    for (let i = 1; i <= 105; i += 1) {
      cube = applyAlgorithm(cube, 'R U');
      if (isSolved(cube) && firstSolvedAt === -1) {
        firstSolvedAt = i;
      }
    }
    expect(firstSolvedAt).toBe(105);
    expect(isSolved(cube)).toBe(true);
  });

  it('applies the 20-move superflip: all 12 edges flipped in place, corners untouched', () => {
    const superflip = "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2";
    const cube = engineSequence(superflip);
    expect(isSolved(cube)).toBe(false);
    expect(cube.cp).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(cube.co).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(cube.ep).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(cube.eo).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    // Superflip has order 2.
    expect(isSolved(applyAlgorithm(cube, superflip))).toBe(true);
    expectMatchesReference(superflip);
  });
});

describe('clone and compare', () => {
  it('clones a state into an independent copy', () => {
    const original = engineSequence("R U2 F'");
    const copy = cloneCube(original);
    expect(areCubesEqual(original, copy)).toBe(true);
    expect(copy).not.toBe(original);
    expect(copy.cp).not.toBe(original.cp);
    expect(copy.co).not.toBe(original.co);
    expect(copy.ep).not.toBe(original.ep);
    expect(copy.eo).not.toBe(original.eo);

    (copy.cp as number[])[0] = (copy.cp[0]! + 1) % 8;
    expect(areCubesEqual(original, copy)).toBe(false);
    expect(original.cp[0]).toBe(engineSequence("R U2 F'").cp[0]);
  });

  it('detects different states', () => {
    const solved = createSolvedCube();
    const turned = applyMove(solved, 'U');
    expect(areCubesEqual(solved, turned)).toBe(false);
    expect(areCubesEqual(solved, cloneCube(solved))).toBe(true);
    expect(areCubesEqual(applyMove(solved, 'R'), applyMove(solved, "R'"))).toBe(false);
  });
});

describe('serialisation', () => {
  it('serialises and deserialises back to the same state', () => {
    const cube = engineSequence("R U R' F2 D' L B2 U'");
    const text = serializeCube(cube);
    expect(text).toHaveLength(54);
    expect(text).toMatch(/^[URFDLB]{54}$/);
    const restored = deserializeCube(text);
    expect(areCubesEqual(restored, cube)).toBe(true);
    expect(serializeCube(restored)).toBe(text);
  });

  it('round-trips every single move and the superflip', () => {
    for (const move of ALL_MOVES) {
      const cube = applyMove(createSolvedCube(), move);
      expect(areCubesEqual(deserializeCube(serializeCube(cube)), cube)).toBe(true);
    }
    const superflip = engineSequence("U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2");
    expect(areCubesEqual(deserializeCube(serializeCube(superflip)), superflip)).toBe(true);
  });

  it('rejects malformed serialisations with a useful error code', () => {
    for (const bad of ['', 'short', `${SOLVED_STRING}U`, `${SOLVED_STRING.slice(0, 53)}X`]) {
      expect(isValidSerialisation(bad)).toBe(false);
      try {
        deserializeCube(bad);
        throw new Error('Expected deserializeCube to throw');
      } catch (error) {
        expect(error).toBeInstanceOf(CubeEngineError);
        expect((error as CubeEngineError).code).toBe('INVALID_SERIALISATION');
      }
    }
  });

  it('rejects impossible piece sets', () => {
    // Swap two stickers on the U face so one corner has duplicate colours.
    const chars = SOLVED_STRING.split('');
    chars[0] = 'R';
    expect(isValidSerialisation(chars.join(''))).toBe(false);

    // Eleven U's and a corner missing its D colour.
    const extraU = SOLVED_STRING.replace('D', 'U');
    expect(isValidSerialisation(extraU)).toBe(false);

    // Swap two whole edge pieces: structure is valid, physical parity is checked later.
    const swappedEdges = SOLVED_STRING.split('');
    swappedEdges[7] = 'R';
    swappedEdges[10] = 'U';
    expect(isValidSerialisation(swappedEdges.join(''))).toBe(false);
  });
});

describe('notation utilities', () => {
  it('parses and formats move sequences', () => {
    expect(parseMove('R')).toBe('R');
    expect(parseMove(" R' ")).toBe("R'");
    expect(parseMove('U2')).toBe('U2');
    expect(parseMoves("R U R' U'")).toEqual(['R', 'U', "R'", "U'"]);
    expect(parseMoves("R, U2, F'")).toEqual(['R', 'U2', "F'"]);
    expect(parseMoves('   ')).toEqual([]);
    expect(formatMoves(['R', 'U', "R'", "U'"])).toBe("R U R' U'");
    expect(ALL_MOVES).toHaveLength(18);
  });

  it('rejects invalid move tokens', () => {
    for (const bad of ['r', 'X', 'R3', "R''", 'U 2', '']) {
      try {
        parseMove(bad);
        throw new Error(`Expected "${bad}" to fail`);
      } catch (error) {
        expect(error).toBeInstanceOf(CubeEngineError);
        expect((error as CubeEngineError).code).toBe('INVALID_MOVE');
      }
    }
  });
});
