import { describe, expect, it } from 'vitest';

import {
  ALL_MOVES,
  applyAlgorithm,
  createSolvedCube,
  formatMoves,
  isSolved,
  parseMoves,
  serializeCube,
  validateFacelets,
  type Move,
  type MoveFace,
} from '../src/engine';
import { SCRAMBLE_DEFAULT_LENGTH, SCRAMBLE_MAX_LENGTH, generateScramble } from '../src/scramble';

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const AXIS: Record<MoveFace, number> = {
  U: 0,
  D: 0,
  L: 1,
  R: 1,
  F: 2,
  B: 2,
};

describe('random scramble generation', () => {
  it('generates a default 20-move standard scramble and its legal cube state', () => {
    const generated = generateScramble({ random: mulberry32(42) });

    expect(SCRAMBLE_DEFAULT_LENGTH).toBe(20);
    expect(generated.moves).toHaveLength(20);
    expect(generated.notation).toBe(formatMoves(generated.moves));
    expect(parseMoves(generated.notation)).toEqual(generated.moves);
    expect(generated.moves.every((move) => ALL_MOVES.includes(move))).toBe(true);

    // Consecutive moves never share an axis, so common cancelling patterns are avoided.
    for (let index = 1; index < generated.moves.length; index += 1) {
      const previous = generated.moves[index - 1]![0] as MoveFace;
      const current = generated.moves[index]![0] as MoveFace;
      expect(AXIS[current]).not.toBe(AXIS[previous]);
    }

    // The facelets are a legally reachable cube state produced by the engine.
    const verification = validateFacelets(generated.facelets);
    expect(verification.valid).toBe(true);
    expect(generated.facelets).toBe(
      serializeCube(applyAlgorithm(createSolvedCube(), generated.notation)),
    );
    expect(parseMoves(generated.notation).length).toBe(20);
  });

  it('is deterministic for the same random source and varies with different sources', () => {
    const first = generateScramble({ random: mulberry32(7) });
    const same = generateScramble({ random: mulberry32(7) });
    const different = generateScramble({ random: mulberry32(8) });

    expect(same).toEqual(first);
    expect(different.notation).not.toBe(first.notation);
    expect(different.facelets).not.toBe(first.facelets);

    // Two real generations in a row differ (the sequence space is huge).
    const a = generateScramble();
    const b = generateScramble();
    expect(a.notation).not.toBe(b.notation);
  });

  it('allows every move and turn type across generated scrambles', () => {
    const seen = new Set<Move>();
    const seenFaces = new Set<string>();
    const seenSuffixes = new Set<string>();

    for (let seed = 1; seed <= 40; seed += 1) {
      const generated = generateScramble({ random: mulberry32(seed), length: 30 });
      expect(validateFacelets(generated.facelets).valid).toBe(true);
      for (const move of generated.moves) {
        seen.add(move);
        seenFaces.add(move[0]!);
        seenSuffixes.add(move.slice(1));
      }
    }

    expect(seenFaces).toEqual(new Set(['U', 'D', 'L', 'R', 'F', 'B']));
    expect(seenSuffixes).toEqual(new Set(['', "'", '2']));
    expect(seen.size).toBe(18);
  });

  it('supports short and long scramble lengths, including a constant random source', () => {
    const trivial = generateScramble({ length: 1, random: () => 0 });
    expect(trivial.moves).toHaveLength(1);
    expect(validateFacelets(trivial.facelets).valid).toBe(true);

    const long = generateScramble({ length: SCRAMBLE_MAX_LENGTH, random: mulberry32(99) });
    expect(long.moves).toHaveLength(SCRAMBLE_MAX_LENGTH);
    expect(validateFacelets(long.facelets).valid).toBe(true);

    // A constant random source must not cause an infinite rejection loop.
    const constant = generateScramble({ length: 8, random: () => 0.5 });
    expect(constant.moves).toHaveLength(8);
    expect(parseMoves(constant.notation)).toHaveLength(8);

    // Trivial output is allowed and not filtered by any difficulty rule.
    expect(isSolved(applyAlgorithm(createSolvedCube(), 'R'))).toBe(false);
  });

  it('rejects invalid scramble lengths', () => {
    expect(() => generateScramble({ length: 0 })).toThrowError(RangeError);
    expect(() => generateScramble({ length: -1 })).toThrowError(RangeError);
    expect(() => generateScramble({ length: 2.5 })).toThrowError(RangeError);
    expect(() => generateScramble({ length: SCRAMBLE_MAX_LENGTH + 1 })).toThrowError(RangeError);
  });

  it('is reproducible from its notation alone', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const generated = generateScramble({ random: mulberry32(seed * 13) });
      const rebuilt = serializeCube(applyAlgorithm(createSolvedCube(), generated.notation));
      expect(rebuilt).toBe(generated.facelets);
    }
  });

  it('does not mutate shared engine state while generating', () => {
    const solved = createSolvedCube();
    const solvedFacelets = serializeCube(solved);
    generateScramble({ random: mulberry32(5) });
    expect(serializeCube(solved)).toBe(solvedFacelets);
    expect(isSolved(solved)).toBe(true);
  });
});
