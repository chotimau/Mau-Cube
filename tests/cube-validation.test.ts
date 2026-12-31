import { describe, expect, it } from 'vitest';

import {
  CORNER_DEFINITIONS,
  EDGE_DEFINITIONS,
  applyAlgorithm,
  areCubesEqual,
  createSolvedCube,
  serializeCube,
  validateCubeState,
  validateFacelets,
  type CubeState,
} from '../src/engine';

function issueCodes(result: { issues: { code: string }[] }): string[] {
  return result.issues.map((issue) => issue.code);
}

function solvedFacelets(): string[] {
  return [...serializeCube(createSolvedCube())];
}

describe('cube state validation', () => {
  it('accepts the solved cube and returns the cube', () => {
    const solved = createSolvedCube();
    const result = validateCubeState(solved);
    expect(result.valid).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.cube).toEqual(solved);
  });

  it('accepts valid unsolved cubes', () => {
    const scrambled = applyAlgorithm(createSolvedCube(), "R U R' U' F2 D L' B2");
    const result = validateCubeState(scrambled);
    expect(result.valid).toBe(true);
    expect(result.cube && areCubesEqual(result.cube, scrambled)).toBe(true);
  });

  it('rejects missing or malformed state with INVALID_STATE', () => {
    expect(validateCubeState(null as unknown as CubeState).issues[0]?.code).toBe('INVALID_STATE');
    expect(validateCubeState({} as unknown as CubeState).issues[0]?.code).toBe('INVALID_STATE');

    const short = { ...createSolvedCube(), cp: [0, 1, 2], co: [0, 0, 0] };
    expect(issueCodes(validateCubeState(short as unknown as CubeState))).toContain('INVALID_STATE');

    const badIds = { ...createSolvedCube(), cp: [0, 0, 2, 3, 4, 5, 6, 7] };
    expect(issueCodes(validateCubeState(badIds as CubeState))).toContain('INVALID_STATE');

    const outOfRange = { ...createSolvedCube(), ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12] };
    expect(issueCodes(validateCubeState(outOfRange as CubeState))).toContain('INVALID_STATE');

    const badOrientation = { ...createSolvedCube(), co: [0, 0, 0, 0, 0, 0, 0, 3] };
    expect(issueCodes(validateCubeState(badOrientation as CubeState))).toContain('INVALID_STATE');
  });

  it('detects a twisted corner', () => {
    const twisted = { ...createSolvedCube(), co: [1, 0, 0, 0, 0, 0, 0, 0] };
    const result = validateCubeState(twisted);
    expect(result.valid).toBe(false);
    expect(result.cube).toBeUndefined();
    expect(issueCodes(result)).toContain('IMPOSSIBLE_CORNER_ORIENTATION');
  });

  it('detects a single flipped edge', () => {
    const flipped = { ...createSolvedCube(), eo: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
    const result = validateCubeState(flipped);
    expect(result.valid).toBe(false);
    expect(issueCodes(result)).toContain('IMPOSSIBLE_EDGE_ORIENTATION');
  });

  it('detects odd permutation parity from swapped corners or edges', () => {
    const cornerSwap = {
      ...createSolvedCube(),
      cp: [1, 0, 2, 3, 4, 5, 6, 7],
    };
    expect(issueCodes(validateCubeState(cornerSwap as CubeState))).toContain(
      'INVALID_PERMUTATION_PARITY',
    );

    const edgeSwap = {
      ...createSolvedCube(),
      ep: [1, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    };
    expect(issueCodes(validateCubeState(edgeSwap as CubeState))).toContain(
      'INVALID_PERMUTATION_PARITY',
    );
  });
});

describe('facelet validation', () => {
  it('accepts solved and scrambled facelet strings and arrays', () => {
    const solved = serializeCube(createSolvedCube());
    const solvedResult = validateFacelets(solved);
    expect(solvedResult.valid).toBe(true);
    expect(solvedResult.cube && areCubesEqual(solvedResult.cube, createSolvedCube())).toBe(true);

    const scrambled = applyAlgorithm(createSolvedCube(), "R U2 F' L D B'");
    const text = serializeCube(scrambled);
    const result = validateFacelets(text);
    expect(result.valid).toBe(true);
    expect(result.cube && areCubesEqual(result.cube, scrambled)).toBe(true);

    expect(validateFacelets([...text]).valid).toBe(true);
  });

  it('rejects invalid and incomplete input', () => {
    expect(issueCodes(validateFacelets(42 as unknown as string))).toContain('INVALID_INPUT');
    expect(issueCodes(validateFacelets('UUU'))).toContain('INCOMPLETE_INPUT');
    expect(issueCodes(validateFacelets(serializeCube(createSolvedCube()) + 'U'))).toContain(
      'INVALID_FACELET_COUNT',
    );

    const unknown = solvedFacelets();
    unknown[0] = 'X';
    expect(issueCodes(validateFacelets(unknown))).toContain('UNKNOWN_COLOUR');
  });

  it('rejects invalid colour counts', () => {
    const facelets = solvedFacelets();
    facelets[0] = 'R';
    const result = validateFacelets(facelets);
    expect(result.valid).toBe(false);
    expect(issueCodes(result)).toContain('INVALID_COLOUR_COUNT');
    expect(result.issues.find((issue) => issue.code === 'INVALID_COLOUR_COUNT')?.details).toEqual({
      counts: { U: 8, R: 10, F: 9, D: 9, L: 9, B: 9 },
    });
  });

  it('rejects swapped centres while keeping colour counts correct', () => {
    const facelets = solvedFacelets();
    const uCentre = 4;
    const rCentre = 9 + 4;
    [facelets[uCentre], facelets[rCentre]] = [facelets[rCentre]!, facelets[uCentre]!];
    const result = validateFacelets(facelets);
    expect(result.valid).toBe(false);
    expect(issueCodes(result)).toContain('INVALID_CENTRE');
  });

  it('detects a twisted corner in facelets', () => {
    const facelets = solvedFacelets();
    const [a, b] = CORNER_DEFINITIONS[0]!.facelets;
    [facelets[a], facelets[b]] = [facelets[b]!, facelets[a]!];
    const result = validateFacelets(facelets);
    expect(result.valid).toBe(false);
    expect(issueCodes(result)).toContain('IMPOSSIBLE_CORNER_ORIENTATION');
  });

  it('detects a flipped edge in facelets', () => {
    const facelets = solvedFacelets();
    const [a, b] = EDGE_DEFINITIONS[0]!.facelets;
    [facelets[a], facelets[b]] = [facelets[b]!, facelets[a]!];
    const result = validateFacelets(facelets);
    expect(result.valid).toBe(false);
    expect(issueCodes(result)).toContain('IMPOSSIBLE_EDGE_ORIENTATION');
  });

  it('detects invalid permutation parity in facelets', () => {
    const facelets = solvedFacelets();
    const first = CORNER_DEFINITIONS[0]!.facelets;
    const second = CORNER_DEFINITIONS[1]!.facelets;
    for (let i = 0; i < 3; i += 1) {
      [facelets[first[i]!], facelets[second[i]!]] = [facelets[second[i]!]!, facelets[first[i]!]!];
    }
    const result = validateFacelets(facelets);
    expect(result.valid).toBe(false);
    expect(issueCodes(result)).toContain('INVALID_PERMUTATION_PARITY');
  });
});
