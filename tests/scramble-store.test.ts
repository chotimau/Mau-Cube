import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  DatabaseManager,
  DesignRepository,
  ScrambleRepository,
  ScrambleRepositoryError,
  resolveDatabasePath,
} from '../src/database';
import { applyAlgorithm, createSolvedCube, serializeCube } from '../src/engine';
import { generateScramble } from '../src/scramble';
import { ScrambleService } from '../src/services/scrambleService';
import type { AccountAccess } from '../src/shared/access';
import { SCRAMBLE_LIBRARY_LIMIT, type SavedScramble } from '../src/shared/scrambles';

const tempDirectories: string[] = [];
const managers: DatabaseManager[] = [];

function createTempDatabaseFile(): string {
  const directory = mkdtempSync(path.join(tmpdir(), 'mau-cube-scrambles-'));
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
  options: { limit?: number; now?: () => string } = {},
): ScrambleService {
  return new ScrambleService(manager, access, options);
}

function seededScramble(seed: number) {
  let state = seed >>> 0;
  const random = (): number => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return generateScramble({ random });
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

describe('saved scramble database migration and repository', () => {
  it('creates saved_scrambles in migration 3 without changing existing tables', () => {
    const manager = createManager();
    expect(manager.getSchemaVersion()).toBe(3);
    const tables = manager
      .getConnection()
      .getHandle()
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as Array<{ name: string }>;
    const names = tables.map((table) => table.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'designs',
        'design_progress',
        'puzzle_progress',
        'saved_scrambles',
        'schema_migrations',
      ]),
    );
  });

  it('stores, lists, updates and removes saved scrambles with a configurable limit', () => {
    const manager = createManager();
    let tick = 0;
    const now = (): string => `2026-01-01T00:00:${String(tick++).padStart(2, '0')}.000Z`;
    const repository = new ScrambleRepository(manager.getConnection(), now);
    const first = seededScramble(1);
    const second = seededScramble(2);

    const one = repository.create({
      name: 'First',
      scramble: first.notation,
      facelets: first.facelets,
      limit: 12,
    });
    const two = repository.create({
      name: 'Second',
      scramble: second.notation,
      facelets: second.facelets,
      limit: 12,
    });
    expect(one.id).toBe(1);
    expect(two.id).toBe(2);
    expect(repository.count()).toBe(2);
    expect(repository.list().map((entry) => entry.name)).toEqual(['Second', 'First']);

    const renamed = repository.update(one.id, { name: 'First renamed' });
    expect(renamed.name).toBe('First renamed');
    expect(renamed.facelets).toBe(first.facelets);
    expect(renamed.scramble).toBe(first.notation);
    expect(renamed.updatedAt > one.updatedAt).toBe(true);

    expect(repository.get(999)).toBeNull();
    expect(repository.remove(one.id)).toBe(true);
    expect(repository.remove(one.id)).toBe(false);
    expect(repository.count()).toBe(1);
    expect(() => repository.update(999, { name: 'Missing' })).toThrowError(ScrambleRepositoryError);

    expect(() =>
      repository.create({
        name: 'Third',
        scramble: seededScramble(3).notation,
        facelets: seededScramble(3).facelets,
        limit: 1,
      }),
    ).toThrowError(ScrambleRepositoryError);
    expect(repository.count()).toBe(1);
  });
});

describe('saved scramble service', () => {
  it('lets registered sessions create, list, rename and delete saved scrambles', () => {
    const manager = createManager();
    let tick = 0;
    const now = (): string => `2026-01-02T00:00:${String(tick++).padStart(2, '0')}.000Z`;
    const service = createService(manager, () => 'registered', { now });
    const generated = seededScramble(11);

    const created = service.createSavedScramble({
      name: '  Morning   warm-up  ',
      facelets: generated.facelets,
      scramble: generated.notation,
    });
    expect(created).toMatchObject({
      ok: true,
      value: {
        id: 1,
        name: 'Morning warm-up',
        facelets: generated.facelets,
        scramble: generated.notation,
      },
    });

    const listed = service.listSavedScrambles();
    expect(listed).toMatchObject({
      ok: true,
      value: { limit: SCRAMBLE_LIBRARY_LIMIT, scrambles: [{ name: 'Morning warm-up' }] },
    });

    const renamed = service.updateSavedScramble(1, { name: 'Renamed scramble' });
    expect(renamed).toMatchObject({
      ok: true,
      value: {
        id: 1,
        name: 'Renamed scramble',
        facelets: generated.facelets,
        scramble: generated.notation,
      },
    });

    expect(service.deleteSavedScramble(1)).toEqual({ ok: true, value: { id: 1 } });
    expect(service.listSavedScrambles()).toEqual({
      ok: true,
      value: { scrambles: [], limit: SCRAMBLE_LIBRARY_LIMIT },
    });
  });

  it('enforces the saved-design limit for saved scrambles', () => {
    const manager = createManager();
    const service = createService(manager, () => 'registered', { limit: 2 });
    const first = seededScramble(21);
    const second = seededScramble(22);
    const third = seededScramble(23);

    expect(
      service.createSavedScramble({
        name: 'One',
        facelets: first.facelets,
        scramble: first.notation,
      }),
    ).toMatchObject({ ok: true });
    expect(
      service.createSavedScramble({
        name: 'Two',
        facelets: second.facelets,
        scramble: second.notation,
      }),
    ).toMatchObject({ ok: true });
    expect(
      service.createSavedScramble({
        name: 'Three',
        facelets: third.facelets,
        scramble: third.notation,
      }),
    ).toMatchObject({
      ok: false,
      error: { code: 'LIBRARY_FULL', message: expect.stringContaining('full (2 of 2)') },
    });
    expect(service.listSavedScrambles()).toMatchObject({
      ok: true,
      value: { scrambles: [{ name: 'Two' }, { name: 'One' }], limit: 2 },
    });
  });

  it('rejects invalid input, inconsistent notation and unknown ids without storing anything', () => {
    const manager = createManager();
    const service = createService(manager);
    const valid = seededScramble(31);
    const other = seededScramble(32);

    expect(service.createSavedScramble(null)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    expect(
      service.createSavedScramble({
        name: '   ',
        facelets: valid.facelets,
        scramble: valid.notation,
      }),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_NAME' } });
    expect(
      service.createSavedScramble({
        name: 'x'.repeat(61),
        facelets: valid.facelets,
        scramble: valid.notation,
      }),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_NAME' } });
    expect(service.createSavedScramble({ name: 'Bad', facelets: valid.facelets })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    expect(
      service.createSavedScramble({
        name: 'Bad notation',
        facelets: valid.facelets,
        scramble: 'R X X',
      }),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_SCRAMBLE' } });
    expect(
      service.createSavedScramble({
        name: 'Mismatch',
        facelets: valid.facelets,
        scramble: other.notation,
      }),
    ).toMatchObject({
      ok: false,
      error: {
        code: 'INVALID_SCRAMBLE',
        message: expect.stringContaining('does not produce'),
      },
    });
    expect(
      service.createSavedScramble({
        name: 'Impossible',
        facelets: valid.facelets.slice(0, 53) + 'U',
        scramble: valid.notation,
      }),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_SCRAMBLE' } });

    const saved = service.createSavedScramble({
      name: 'Good',
      facelets: valid.facelets,
      scramble: valid.notation,
    });
    expect(saved).toMatchObject({ ok: true });

    expect(
      service.updateSavedScramble(1, { name: 'Fixed', facelets: valid.facelets }),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
    expect(
      service.updateSavedScramble(1, {
        name: 'Fixed',
        scramble: other.notation,
        facelets: valid.facelets,
      }),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_SCRAMBLE' } });
    expect(service.updateSavedScramble(1, {})).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    expect(service.updateSavedScramble(999, { name: 'Missing' })).toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND' },
    });
    expect(service.updateSavedScramble('1', { name: 'Bad id' })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    expect(service.deleteSavedScramble(999)).toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND' },
    });
    expect(service.deleteSavedScramble(0)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });

    // The failed operations did not add or alter stored entries.
    expect(service.listSavedScrambles()).toMatchObject({
      ok: true,
      value: { scrambles: [{ id: 1, name: 'Good', facelets: valid.facelets }] },
    });
  });

  it('rejects guest sessions in the service layer for every saved-scramble operation', () => {
    const manager = createManager();
    const guest = createService(manager, () => 'guest');
    const valid = seededScramble(41);

    for (const result of [
      guest.listSavedScrambles(),
      guest.createSavedScramble({
        name: 'Guest',
        facelets: valid.facelets,
        scramble: valid.notation,
      }),
      guest.updateSavedScramble(1, { name: 'Guest' }),
      guest.deleteSavedScramble(1),
    ]) {
      expect(result).toMatchObject({ ok: false, error: { code: 'ACCESS_DENIED' } });
    }

    const admin = createService(manager, () => 'administrator');
    expect(
      admin.createSavedScramble({
        name: 'Admin saved',
        facelets: valid.facelets,
        scramble: valid.notation,
      }),
    ).toMatchObject({ ok: true });
  });

  it('reports storage unavailable when the database is not ready', () => {
    const manager = new DatabaseManager();
    const service = createService(manager);
    expect(service.listSavedScrambles()).toMatchObject({
      ok: false,
      error: { code: 'STORAGE_UNAVAILABLE' },
    });
  });

  it('persists saved scrambles across application restarts without touching designs', () => {
    const location = createTempDatabaseFile();
    const generated = seededScramble(51);

    const firstManager = new DatabaseManager();
    firstManager.initialize(location);
    managers.push(firstManager);
    const firstService = createService(firstManager);
    const design = new DesignRepository(firstManager.getConnection()).create(
      'A design',
      serializeCube(applyAlgorithm(createSolvedCube(), "R U R'")),
      12,
    );
    const created = firstService.createSavedScramble({
      name: 'Restart scramble',
      facelets: generated.facelets,
      scramble: generated.notation,
    });
    expect(created).toMatchObject({ ok: true });
    firstManager.close();

    const secondManager = new DatabaseManager();
    secondManager.initialize(location);
    managers.push(secondManager);
    const secondService = createService(secondManager);
    const listed = secondService.listSavedScrambles();
    expect(listed).toMatchObject({
      ok: true,
      value: {
        scrambles: [
          {
            id: 1,
            name: 'Restart scramble',
            facelets: generated.facelets,
            scramble: generated.notation,
          },
        ],
      },
    });
    // The saved-design library remains separate and unchanged.
    expect(new DesignRepository(secondManager.getConnection()).list()).toMatchObject([
      { id: design.id, name: 'A design', facelets: design.facelets },
    ]);

    // Reopening the saved scramble gives the exact original configuration.
    const stored = (listed as { ok: true; value: { scrambles: SavedScramble[] } }).value
      .scrambles[0]!;
    expect(serializeCube(applyAlgorithm(createSolvedCube(), stored.scramble))).toBe(
      stored.facelets,
    );
    expect(stored.facelets).toBe(generated.facelets);
  });
});
