import { describe, expect, it } from 'vitest';

import {
  applyAlgorithm,
  createSolvedCube,
  parseMoves,
  serializeCube,
  validateFacelets,
} from '../src/engine';
import {
  appendPuzzleMove,
  createPuzzleSession,
  isPuzzleUnfinished,
  progressDraftFromSession,
  resetPuzzleSession,
} from '../src/renderer/src/features/puzzles/puzzleSession';
import {
  getPuzzle,
  isPuzzleProgressDraftShape,
  PUZZLES,
  PUZZLE_DIFFICULTY_ORDER,
  puzzlesForDifficulty,
} from '../src/shared/puzzles';

const EXPECTED_IDS = [
  'easy-first-turn',
  'easy-right-trigger',
  'easy-four-move-trigger',
  'medium-three-face-start',
  'medium-middle-mix',
  'medium-corner-turn',
  'hard-edge-tangle',
  'hard-mixed-shuffle',
  'hard-full-mix',
];

describe('predefined puzzle catalogue', () => {
  it('has stable unique ids and frozen fixed definitions', () => {
    expect(PUZZLES.map((puzzle) => puzzle.id)).toEqual(EXPECTED_IDS);
    expect(new Set(PUZZLES.map((puzzle) => puzzle.id)).size).toBe(PUZZLES.length);
    expect(Object.isFrozen(PUZZLES)).toBe(true);
    for (const puzzle of PUZZLES) {
      expect(Object.isFrozen(puzzle)).toBe(true);
      expect(getPuzzle(puzzle.id)?.facelets).toBe(puzzle.facelets);
      expect(getPuzzle(puzzle.id)?.scramble).toBe(puzzle.scramble);
    }
    expect(getPuzzle('missing-puzzle')).toBeUndefined();
  });

  it('groups the catalogue into easy, medium and hard', () => {
    expect(PUZZLE_DIFFICULTY_ORDER).toEqual(['easy', 'medium', 'hard']);
    let total = 0;
    for (const difficulty of PUZZLE_DIFFICULTY_ORDER) {
      const items = puzzlesForDifficulty(difficulty);
      expect(items.length).toBeGreaterThanOrEqual(3);
      expect(items.every((puzzle) => puzzle.difficulty === difficulty)).toBe(true);
      total += items.length;
    }
    expect(total).toBe(PUZZLES.length);
  });

  it('uses manual difficulty labels that are not sorted by move count', () => {
    const easyMax = Math.max(
      ...puzzlesForDifficulty('easy').map((puzzle) => parseMoves(puzzle.scramble).length),
    );
    const mediumMin = Math.min(
      ...puzzlesForDifficulty('medium').map((puzzle) => parseMoves(puzzle.scramble).length),
    );
    // The easy "Four Move Trigger" is longer than the medium "Three Face Start":
    // difficulty comes from pattern familiarity and planning, not move count.
    expect(easyMax).toBeGreaterThan(mediumMin);
    for (const puzzle of PUZZLES) {
      expect(puzzle.description.length).toBeGreaterThan(0);
      expect(puzzle.name.length).toBeGreaterThan(0);
    }
  });

  it('keeps every original configuration fixed, legal and reproducible from its scramble', () => {
    const solved = serializeCube(createSolvedCube());
    for (const puzzle of PUZZLES) {
      expect(puzzle.facelets).toHaveLength(54);
      expect(puzzle.facelets).not.toBe(solved);
      expect(serializeCube(applyAlgorithm(createSolvedCube(), puzzle.scramble))).toBe(
        puzzle.facelets,
      );
      expect(validateFacelets(puzzle.facelets).valid).toBe(true);
    }
  });
});

describe('puzzle session helpers', () => {
  const puzzle = getPuzzle('easy-first-turn')!;

  it('starts from the exact original and tracks moves, completion and reset', () => {
    const session = createPuzzleSession(puzzle);
    expect(serializeCube(session.current)).toBe(puzzle.facelets);
    expect(session.moves).toEqual([]);
    expect(session.completed).toBe(false);
    expect(session.restored).toBe(false);
    expect(isPuzzleUnfinished(session)).toBe(false);

    const moved = appendPuzzleMove(session, applyAlgorithm(session.current, "R'"), "R'");
    expect(serializeCube(moved.current)).toBe(serializeCube(createSolvedCube()));
    expect(moved.moves).toEqual(["R'"]);
    expect(moved.completed).toBe(true);
    // A completed puzzle is not an unfinished session.
    expect(isPuzzleUnfinished(moved)).toBe(false);
    expect(progressDraftFromSession(moved)).toEqual({
      puzzleId: puzzle.id,
      currentFacelets: serializeCube(createSolvedCube()),
      moves: ["R'"],
    });

    // The earlier session and the catalogue entry are unchanged.
    expect(serializeCube(session.current)).toBe(puzzle.facelets);
    expect(session.moves).toEqual([]);
    expect(puzzle.facelets).toBe('UUFUUFUUFRRRRRRRRRFFDFFDFFDDDBDDBDDBLLLLLLLLLUBBUBBUBB');

    const reset = resetPuzzleSession(moved);
    expect(serializeCube(reset.current)).toBe(puzzle.facelets);
    expect(reset.moves).toEqual([]);
    expect(reset.completed).toBe(false);
    expect(reset.restored).toBe(false);
  });

  it('restores saved progress without changing the original definition', () => {
    const moved = appendPuzzleMove(
      createPuzzleSession(puzzle),
      applyAlgorithm(createPuzzleSession(puzzle).current, 'U'),
      'U',
    );
    expect(isPuzzleUnfinished(moved)).toBe(true);
    const saved = {
      ...progressDraftFromSession(moved),
      completed: false,
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const restored = createPuzzleSession(puzzle, saved);
    expect(restored.restored).toBe(true);
    expect(serializeCube(restored.current)).toBe(saved.currentFacelets);
    expect(restored.moves).toEqual(['U']);
    expect(restored.completed).toBe(false);
    expect(serializeCube(restored.original)).toBe(puzzle.facelets);
    expect(puzzle.facelets).toBe('UUFUUFUUFRRRRRRRRRFFDFFDFFDDDBDDBDDBLLLLLLLLLUBBUBBUBB');
  });

  it('validates progress input shapes', () => {
    const valid = { puzzleId: puzzle.id, currentFacelets: puzzle.facelets, moves: ["R'"] };
    expect(isPuzzleProgressDraftShape(valid)).toBe(true);
    expect(isPuzzleProgressDraftShape(null)).toBe(false);
    expect(isPuzzleProgressDraftShape({ ...valid, puzzleId: '' })).toBe(false);
    expect(isPuzzleProgressDraftShape({ ...valid, currentFacelets: 'short' })).toBe(false);
    expect(isPuzzleProgressDraftShape({ ...valid, moves: ['invalid'] })).toBe(false);
    expect(isPuzzleProgressDraftShape({ ...valid, moves: 'R' })).toBe(false);
  });
});
