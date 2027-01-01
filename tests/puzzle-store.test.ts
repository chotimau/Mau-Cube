import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { DatabaseManager, PuzzleProgressRepository, resolveDatabasePath } from '../src/database';
import { applyAlgorithm, deserializeCube, serializeCube } from '../src/engine';
import { PuzzleService } from '../src/services/puzzleService';
import type { AccountAccess } from '../src/shared/access';
import { getPuzzle, type PuzzleProgressDraft } from '../src/shared/puzzles';

const tempDirectories: string[] = [];
const managers: DatabaseManager[] = [];

function createTempDatabaseFile(): string {
  const directory = mkdtempSync(path.join(tmpdir(), 'mau-cube-puzzles-'));
  tempDirectories.push(directory);
  return resolveDatabasePath(path.join(directory, 'userData'));
}

function createManager(location = ':memory:'): DatabaseManager {
  const manager = new DatabaseManager();
  manager.initialize(location);
  managers.push(manager);
  return manager;
}

function createService(
  manager: DatabaseManager,
  access: () => AccountAccess = () => 'registered',
  options: { now?: () => string } = {},
): PuzzleService {
  return new PuzzleService(manager, access, options);
}

function facesAfter(id: string, scramble: string): string {
  const puzzle = getPuzzle(id);
  if (!puzzle) {
    throw new Error(`Missing puzzle ${id}`);
  }
  return serializeCube(applyAlgorithm(deserializeCube(puzzle.facelets), scramble));
}

function oneMoveDraft(id = 'easy-right-trigger'): PuzzleProgressDraft {
  return { puzzleId: id, currentFacelets: facesAfter(id, 'R'), moves: ['R'] };
}

afterEach(() => {
  for (const manager of managers.splice(0)) {
    if (manager.isOpen) {
      manager.close();
    }
  }
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('puzzle progress migration and repository', () => {
  it('creates the puzzle_progress table in migration 2', () => {
    const manager = createManager();
    expect(manager.getSchemaVersion()).toBe(3);
    const tables = manager
      .getConnection()
      .getHandle()
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as Array<{ name: string }>;
    const names = tables.map((table) => table.name);
    expect(names).toContain('puzzle_progress');
    expect(names).toContain('designs');
    expect(names).toContain('design_progress');
    expect(names).toContain('schema_migrations');
  });

  it('stores one progress row per puzzle and replaces newer progress', () => {
    const manager = createManager();
    let tick = 0;
    const now = (): string => `2026-01-01T00:00:${String(tick++).padStart(2, '0')}.000Z`;
    const repository = new PuzzleProgressRepository(manager.getConnection(), now);

    const first = repository.save({
      puzzleId: 'easy-right-trigger',
      currentFacelets: facesAfter('easy-right-trigger', 'R'),
      moves: ['R'],
      completed: false,
    });
    expect(first.puzzleId).toBe('easy-right-trigger');
    expect(first.moves).toEqual(['R']);
    expect(first.completed).toBe(false);

    const second = repository.save({
      puzzleId: 'easy-first-turn',
      currentFacelets: facesAfter('easy-first-turn', "R'"),
      moves: ["R'"],
      completed: true,
    });
    expect(second.completed).toBe(true);
    expect(
      repository
        .list()
        .map((record) => record.puzzleId)
        .sort(),
    ).toEqual(['easy-first-turn', 'easy-right-trigger']);

    const newer = repository.save({
      puzzleId: 'easy-right-trigger',
      currentFacelets: facesAfter('easy-right-trigger', 'R U'),
      moves: ['R', 'U'],
      completed: false,
    });
    expect(newer.moves).toEqual(['R', 'U']);
    expect(newer.updatedAt > first.updatedAt).toBe(true);

    expect(repository.get('easy-first-turn')?.completed).toBe(true);
    expect(repository.clear('easy-right-trigger')).toBe(true);
    expect(repository.clear('easy-right-trigger')).toBe(false);
    expect(repository.get('easy-right-trigger')).toBeNull();
  });

  it('treats corrupted or invalid move history as no progress', () => {
    const manager = createManager();
    const repository = new PuzzleProgressRepository(manager.getConnection());
    repository.save({
      puzzleId: 'easy-first-turn',
      currentFacelets: facesAfter('easy-first-turn', "R'"),
      moves: ["R'"],
      completed: true,
    });
    manager
      .getConnection()
      .getHandle()
      .prepare("UPDATE puzzle_progress SET moves = '{broken' WHERE puzzle_id = 'easy-first-turn'")
      .run();
    expect(repository.get('easy-first-turn')).toBeNull();
    expect(repository.list()).toEqual([]);

    manager
      .getConnection()
      .getHandle()
      .prepare("UPDATE puzzle_progress SET moves = '[\"bad\"]' WHERE puzzle_id = 'easy-first-turn'")
      .run();
    expect(repository.get('easy-first-turn')).toBeNull();
  });
});

describe('PuzzleService', () => {
  it('denies every progress operation to guests with ACCESS_DENIED', () => {
    const manager = createManager();
    const service = createService(manager, () => 'guest');
    expect(service.listPuzzleProgress()).toMatchObject({
      ok: false,
      error: { code: 'ACCESS_DENIED' },
    });
    expect(service.getPuzzleProgress('easy-first-turn')).toMatchObject({
      ok: false,
      error: { code: 'ACCESS_DENIED' },
    });
    expect(service.savePuzzleProgress(oneMoveDraft())).toMatchObject({
      ok: false,
      error: { code: 'ACCESS_DENIED' },
    });
    expect(service.clearPuzzleProgress('easy-first-turn')).toMatchObject({
      ok: false,
      error: { code: 'ACCESS_DENIED' },
    });
    // Nothing reached local storage.
    const tables = manager
      .getConnection()
      .getHandle()
      .prepare('SELECT COUNT(*) AS count FROM puzzle_progress')
      .get() as { count: number };
    expect(tables.count).toBe(0);
  });

  it('allows registered users and administrators to save, list, get and clear progress', () => {
    const manager = createManager();
    let tick = 0;
    const now = (): string => `2026-01-01T00:00:${String(tick++).padStart(2, '0')}.000Z`;
    const service = createService(manager, () => 'registered', { now });
    const draft = oneMoveDraft();

    const saved = service.savePuzzleProgress(draft);
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.value).toMatchObject({
        puzzleId: draft.puzzleId,
        currentFacelets: draft.currentFacelets,
        moves: ['R'],
        completed: false,
      });
      expect(saved.value.updatedAt).toBe('2026-01-01T00:00:00.000Z');
    }

    const single = service.getPuzzleProgress(draft.puzzleId);
    expect(single.ok && single.value?.moves).toEqual(['R']);
    const list = service.listPuzzleProgress();
    expect(list.ok && list.value).toHaveLength(1);

    // Completion status is derived from the cube state.
    const solved: PuzzleProgressDraft = {
      puzzleId: 'easy-first-turn',
      currentFacelets: facesAfter('easy-first-turn', "R'"),
      moves: ["R'"],
    };
    const completed = service.savePuzzleProgress(solved);
    expect(completed.ok && completed.value.completed).toBe(true);
    expect(service.listPuzzleProgress().ok).toBe(true);

    expect(service.clearPuzzleProgress(draft.puzzleId)).toEqual({
      ok: true,
      value: { cleared: true },
    });
    expect(service.getPuzzleProgress(draft.puzzleId)).toEqual({ ok: true, value: null });

    const admin = createService(manager, () => 'administrator');
    expect(admin.savePuzzleProgress(oneMoveDraft()).ok).toBe(true);
    expect(admin.clearPuzzleProgress('easy-right-trigger').ok).toBe(true);
  });

  it('rejects invalid input, unknown puzzles and inconsistent state without storing anything', () => {
    const manager = createManager();
    const service = createService(manager);

    expect(service.savePuzzleProgress(null)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    expect(
      service.savePuzzleProgress({
        puzzleId: 'easy-first-turn',
        currentFacelets: 'short',
        moves: [],
      }),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
    expect(
      service.savePuzzleProgress({
        puzzleId: 'easy-first-turn',
        currentFacelets: getPuzzle('easy-first-turn')!.facelets,
        moves: ['not-a-move'],
      }),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
    expect(
      service.savePuzzleProgress({
        puzzleId: 'unknown-puzzle',
        currentFacelets: getPuzzle('easy-first-turn')!.facelets,
        moves: [],
      }),
    ).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(service.getPuzzleProgress('unknown-puzzle')).toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND' },
    });
    expect(service.clearPuzzleProgress('unknown-puzzle')).toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND' },
    });

    // Facelets that do not match the move history are rejected.
    expect(
      service.savePuzzleProgress({
        puzzleId: 'easy-right-trigger',
        currentFacelets: facesAfter('easy-right-trigger', 'U'),
        moves: ['R'],
      }),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_STATE' } });

    // Swapping two stickers breaks the legal cube state reliably.
    const swapped = getPuzzle('easy-first-turn')!.facelets.split('');
    [swapped[0], swapped[2]] = [swapped[2]!, swapped[0]!];
    expect(
      service.savePuzzleProgress({
        puzzleId: 'easy-first-turn',
        currentFacelets: swapped.join(''),
        moves: [],
      }),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_STATE' } });

    expect(service.listPuzzleProgress()).toEqual({ ok: true, value: [] });
  });

  it('keeps the original puzzle definitions separate and unchanged', () => {
    const manager = createManager();
    const service = createService(manager);
    const puzzle = getPuzzle('easy-right-trigger')!;
    const before = { ...puzzle };

    expect(service.savePuzzleProgress(oneMoveDraft()).ok).toBe(true);
    expect(service.clearPuzzleProgress(puzzle.id).ok).toBe(true);

    expect(getPuzzle(puzzle.id)).toEqual(before);
    expect(puzzle.facelets).toBe(before.facelets);
    expect(puzzle.scramble).toBe(before.scramble);
    expect(puzzle.name).toBe(before.name);
  });

  it('reports storage unavailable when the database is not ready', () => {
    const manager = new DatabaseManager();
    const service = createService(manager);
    expect(service.listPuzzleProgress()).toMatchObject({
      ok: false,
      error: { code: 'STORAGE_UNAVAILABLE' },
    });
    expect(service.savePuzzleProgress(oneMoveDraft())).toMatchObject({
      ok: false,
      error: { code: 'STORAGE_UNAVAILABLE' },
    });
  });
});

describe('puzzle progress persistence across application restarts', () => {
  it('restores saved progress and its move history from a database file', () => {
    const file = createTempDatabaseFile();
    let tick = 0;
    const now = (): string => `2026-02-03T04:05:${String(tick++).padStart(2, '0')}.000Z`;
    const draft = oneMoveDraft();

    const firstManager = new DatabaseManager();
    firstManager.initialize(file);
    managers.push(firstManager);
    const firstService = createService(firstManager, () => 'registered', { now });
    const saved = firstService.savePuzzleProgress(draft);
    expect(saved.ok).toBe(true);
    firstManager.close();

    const secondManager = new DatabaseManager();
    secondManager.initialize(file);
    managers.push(secondManager);
    const secondService = createService(secondManager, () => 'registered');
    expect(secondService.getPuzzleProgress(draft.puzzleId)).toMatchObject({
      ok: true,
      value: {
        puzzleId: draft.puzzleId,
        currentFacelets: draft.currentFacelets,
        moves: ['R'],
        completed: false,
      },
    });
    expect(secondService.listPuzzleProgress()).toMatchObject({
      ok: true,
      value: [expect.objectContaining({ puzzleId: draft.puzzleId, moves: ['R'] })],
    });
    // Original catalogue entries remain unchanged after restart.
    expect(getPuzzle('easy-right-trigger')?.facelets).toBe(
      'UUUUUUFFLBRRBRRURRRRUFFUFFFDDRDDDDDDFFDLLLLLLBLLBBBBBB',
    );
  });
});
