import { ALL_MOVES, FACELET_COUNT, type Move } from '../engine';

/**
 * Predefined puzzle catalogue and puzzle-progress contracts.
 *
 * The catalogue is fixed application data. Each entry stores its original
 * configuration as a 54-character facelet string (U, R, F, D, L, B) and the
 * reproducible scramble that produces it. User progress is stored separately
 * and never changes these definitions.
 */

export type PuzzleDifficulty = 'easy' | 'medium' | 'hard';

export const PUZZLE_DIFFICULTY_ORDER: readonly PuzzleDifficulty[] = Object.freeze([
  'easy',
  'medium',
  'hard',
]);

export const PUZZLE_DIFFICULTY_LABELS: Readonly<Record<PuzzleDifficulty, string>> = Object.freeze({
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
});

/** Upper bound for one saved move history. */
export const PUZZLE_MOVE_HISTORY_LIMIT = 5000;

export interface PredefinedPuzzle {
  readonly id: string;
  readonly name: string;
  readonly difficulty: PuzzleDifficulty;
  /** Reproducible scramble in standard notation. */
  readonly scramble: string;
  /** Fixed original cube configuration (54 facelets, U R F D L B order). */
  readonly facelets: string;
  readonly description: string;
}

/**
 * Curated puzzle set. Difficulty is assigned by hand from pattern familiarity,
 * recognition and planning needs; move count is not the measure.
 */
const CATALOGUE: readonly PredefinedPuzzle[] = [
  {
    id: 'easy-first-turn',
    name: 'First Turn',
    difficulty: 'easy',
    scramble: 'R',
    facelets: 'UUFUUFUUFRRRRRRRRRFFDFFDFFDDDBDDBDDBLLLLLLLLLUBBUBBUBB',
    description: 'One right-face turn. A single move to undo and a gentle start.',
  },
  {
    id: 'easy-right-trigger',
    name: 'Right Trigger',
    difficulty: 'easy',
    scramble: "R U R'",
    facelets: 'UUUUUUFFLBRRBRRURRRRUFFUFFFDDRDDDDDDFFDLLLLLLBLLBBBBBB',
    description: 'A familiar right-hand trigger. The pattern repeats in many solves.',
  },
  {
    id: 'easy-four-move-trigger',
    name: 'Four Move Trigger',
    difficulty: 'easy',
    scramble: "R U R' U'",
    facelets: 'UULUUFUUFRRUBRRURRFFDFFUFFFDDRDDDDDDBLLLLLLLLBRRBBBBBB',
    description: 'The classic four-move trigger. Short, repeated and easy to recognise.',
  },
  {
    id: 'medium-three-face-start',
    name: 'Three Face Start',
    difficulty: 'medium',
    scramble: 'F U R',
    facelets: 'LURLUFLUFUUBRRBRRBURRFFDFFDRRBDDBDDLFFFLLDLLDULDUBBUBB',
    description:
      'Only three moves, but on three different faces. Planning matters more than length.',
  },
  {
    id: 'medium-middle-mix',
    name: 'Middle Mix',
    difficulty: 'medium',
    scramble: "R2 U F'",
    facelets: 'UUUUUUFRRUBBDRRDRRRBBRFFRFFBLLDDUDDUFFDLLDLLDLLLFBBFBB',
    description: 'A half turn with two quarter turns. Watch how the middle pieces move.',
  },
  {
    id: 'medium-corner-turn',
    name: 'Corner Turn',
    difficulty: 'medium',
    scramble: "F R U R' U' F'",
    facelets: 'UULUUFUBLUUURRRRRRRUFFFFFFFDDDDDDDDDBLFLLLLLLBRRBBBBBB',
    description: 'A common front-face sequence. Recognising the two halves helps.',
  },
  {
    id: 'hard-edge-tangle',
    name: 'Edge Tangle',
    difficulty: 'hard',
    scramble: "R U R' U' F' U' F",
    facelets: 'LFUUUBUURUUFURRRRRFFBFFLFFFDDDDDDDDDBRLLLLLLLRRUBBBBBB',
    description:
      'Two linked triggers across the right, up and front faces. Careful planning pays off.',
  },
  {
    id: 'hard-mixed-shuffle',
    name: 'Mixed Shuffle',
    difficulty: 'hard',
    scramble: "U R F' L2 D B' R U2 F",
    facelets: 'FRDFUDDLBDLLURRUUFFBRFFRBLBRFLDDLFBRLDRBLULBUBDUFBRUUD',
    description: 'All six faces take part, with few easy landmarks on the up or down face.',
  },
  {
    id: 'hard-full-mix',
    name: 'Full Mix',
    difficulty: 'hard',
    scramble: "F R U2 B' L D2 R' F2 U' L' B R2",
    facelets: 'FDBUUDUBLURDRRURUURDFBFFBBFDUDDDRRBBDLFFLRBLRLFLFBLLLU',
    description: 'A long mix across every face. Best for solvers who enjoy a full scramble.',
  },
];

/** Frozen predefined puzzles, in catalogue order. */
export const PUZZLES: readonly PredefinedPuzzle[] = Object.freeze(
  CATALOGUE.map((puzzle) => Object.freeze(puzzle)),
);

export function getPuzzle(id: string): PredefinedPuzzle | undefined {
  return PUZZLES.find((puzzle) => puzzle.id === id);
}

export function puzzlesForDifficulty(difficulty: PuzzleDifficulty): PredefinedPuzzle[] {
  return PUZZLES.filter((puzzle) => puzzle.difficulty === difficulty);
}

/** Saved progress for one puzzle. The original puzzle definition is never stored here. */
export interface PuzzleProgressDraft {
  puzzleId: string;
  /** 54-character facelet string of the user's current cube state. */
  currentFacelets: string;
  /** Moves made from the original configuration, in order. */
  moves: Move[];
}

export interface PuzzleProgress extends PuzzleProgressDraft {
  /** True when the current cube state is solved. */
  completed: boolean;
  updatedAt: string;
}

export type PuzzleErrorCode =
  'ACCESS_DENIED' | 'INVALID_INPUT' | 'INVALID_STATE' | 'NOT_FOUND' | 'STORAGE_UNAVAILABLE';

export interface PuzzleError {
  code: PuzzleErrorCode;
  message: string;
}

export type PuzzleResult<T> = { ok: true; value: T } | { ok: false; error: PuzzleError };

const MOVE_TOKENS: ReadonlySet<string> = new Set<string>(ALL_MOVES);

export function isMoveToken(value: unknown): value is Move {
  return typeof value === 'string' && MOVE_TOKENS.has(value);
}

/** Runtime check for progress input from the interface. */
export function isPuzzleProgressDraftShape(value: unknown): value is PuzzleProgressDraft {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const draft = value as Partial<PuzzleProgressDraft>;
  if (typeof draft.puzzleId !== 'string' || draft.puzzleId.length === 0) {
    return false;
  }
  if (typeof draft.currentFacelets !== 'string' || draft.currentFacelets.length !== FACELET_COUNT) {
    return false;
  }
  if (!Array.isArray(draft.moves) || draft.moves.length > PUZZLE_MOVE_HISTORY_LIMIT) {
    return false;
  }
  return draft.moves.every(isMoveToken);
}
