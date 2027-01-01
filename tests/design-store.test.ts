import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  DatabaseManager,
  DesignRepositoryError,
  DesignRepository,
  resolveDatabasePath,
} from '../src/database';
import { applyAlgorithm, createSolvedCube, serializeCube } from '../src/engine';
import {
  assignSticker,
  createBlankDraft,
  fillWithSolvedColours,
} from '../src/renderer/src/features/design/designDraft';
import { DesignService } from '../src/services/designService';
import { resolveSessionAccess } from '../src/services/sessionService';
import type { AccountAccess } from '../src/shared/access';
import { DESIGN_LIBRARY_LIMIT, type DesignDraft, type SavedDesign } from '../src/shared/designs';

const tempDirectories: string[] = [];
const managers: DatabaseManager[] = [];

function createTempDatabaseFile(): string {
  const directory = mkdtempSync(path.join(tmpdir(), 'mau-cube-designs-'));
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
): DesignService {
  return new DesignService(manager, access, options);
}

function solvedFacelets(): string {
  return serializeCube(createSolvedCube());
}

function scrambledFacelets(): string {
  return serializeCube(applyAlgorithm(createSolvedCube(), "R U R' F2 D"));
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

describe('session access', () => {
  it('is guest in packaged builds, even with the development override', () => {
    expect(
      resolveSessionAccess({
        isPackaged: true,
        env: { MAU_CUBE_DEV_ACCESS: 'registered' },
      }),
    ).toBe('guest');
    expect(resolveSessionAccess({ isPackaged: true, env: {} })).toBe('guest');
  });

  it('accepts the development override only in unpackaged builds', () => {
    expect(
      resolveSessionAccess({
        isPackaged: false,
        env: { MAU_CUBE_DEV_ACCESS: 'registered' },
      }),
    ).toBe('registered');
    expect(
      resolveSessionAccess({
        isPackaged: false,
        env: { MAU_CUBE_DEV_ACCESS: 'administrator' },
      }),
    ).toBe('administrator');
    expect(
      resolveSessionAccess({
        isPackaged: false,
        env: { MAU_CUBE_DEV_ACCESS: 'guest' },
      }),
    ).toBe('guest');
    expect(resolveSessionAccess({ isPackaged: false, env: { MAU_CUBE_DEV_ACCESS: 'owner' } })).toBe(
      'guest',
    );
    expect(resolveSessionAccess({ isPackaged: false, env: {} })).toBe('guest');
  });
});

describe('design database migration and repository', () => {
  it('creates the designs and design_progress tables in migration 1', () => {
    const manager = createManager();
    expect(manager.getSchemaVersion()).toBe(3);
    const tables = manager
      .getConnection()
      .getHandle()
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as Array<{ name: string }>;
    const names = tables.map((table) => table.name);
    expect(names).toContain('designs');
    expect(names).toContain('design_progress');
    expect(names).toContain('puzzle_progress');
    expect(names).toContain('saved_scrambles');
    expect(names).toContain('schema_migrations');
  });

  it('stores, lists, updates and removes saved designs', () => {
    const manager = createManager();
    let tick = 0;
    const now = (): string => `2026-01-01T00:00:${String(tick++).padStart(2, '0')}.000Z`;
    const repository = new DesignRepository(manager.getConnection(), now);

    const first = repository.create('First', solvedFacelets(), 12);
    const second = repository.create('Second', scrambledFacelets(), 12);
    expect(first.id).toBe(1);
    expect(second.id).toBe(2);
    expect(repository.count()).toBe(2);
    expect(repository.list().map((design) => design.name)).toEqual(['Second', 'First']);

    const renamed = repository.update(first.id, { name: 'First renamed' });
    expect(renamed.name).toBe('First renamed');
    expect(renamed.facelets).toBe(solvedFacelets());
    expect(renamed.updatedAt > first.updatedAt).toBe(true);

    const changedFacelets = repository.update(second.id, { facelets: solvedFacelets() });
    expect(changedFacelets.facelets).toBe(solvedFacelets());
    expect(changedFacelets.name).toBe('Second');

    expect(repository.get(999)).toBeNull();
    expect(repository.remove(first.id)).toBe(true);
    expect(repository.remove(first.id)).toBe(false);
    expect(repository.count()).toBe(1);
    expect(() => repository.update(999, { name: 'Missing' })).toThrowError(DesignRepositoryError);
  });

  it('refuses to create a design above the configured limit', () => {
    const manager = createManager();
    const repository = new DesignRepository(manager.getConnection());
    expect(() => repository.create('One', solvedFacelets(), 1)).not.toThrow();
    try {
      repository.create('Two', solvedFacelets(), 1);
      expect.unreachable('The library limit should reject a second design.');
    } catch (error) {
      expect(error).toBeInstanceOf(DesignRepositoryError);
      expect((error as DesignRepositoryError).code).toBe('LIBRARY_FULL');
    }
    expect(repository.count()).toBe(1);
    expect(repository.list()[0]?.name).toBe('One');
  });
});

describe('DesignService', () => {
  it('denies every operation to guests with ACCESS_DENIED', () => {
    const manager = createManager();
    const service = createService(manager, () => 'guest');
    expect(service.listDesigns()).toMatchObject({ ok: false, error: { code: 'ACCESS_DENIED' } });
    expect(service.createDesign({ name: 'X', facelets: solvedFacelets() })).toMatchObject({
      ok: false,
      error: { code: 'ACCESS_DENIED' },
    });
    expect(service.updateDesign(1, { name: 'Y' })).toMatchObject({
      ok: false,
      error: { code: 'ACCESS_DENIED' },
    });
    expect(service.deleteDesign(1)).toMatchObject({ ok: false, error: { code: 'ACCESS_DENIED' } });
    expect(service.getDesignProgress()).toMatchObject({
      ok: false,
      error: { code: 'ACCESS_DENIED' },
    });
    expect(service.saveDesignProgress(createBlankDraft())).toMatchObject({
      ok: false,
      error: { code: 'ACCESS_DENIED' },
    });
    expect(service.clearDesignProgress()).toMatchObject({
      ok: false,
      error: { code: 'ACCESS_DENIED' },
    });
  });

  it('allows registered users and administrators', () => {
    const manager = createManager();
    for (const access of ['registered', 'administrator'] as const) {
      const service = createService(manager, () => access);
      const result = service.createDesign({ name: `By ${access}`, facelets: solvedFacelets() });
      expect(result.ok).toBe(true);
    }
  });

  it('saves new designs, lists them, edits the same entry and renames it', () => {
    const manager = createManager();
    let tick = 0;
    const now = (): string => `2026-01-01T00:00:${String(tick++).padStart(2, '0')}.000Z`;
    const service = createService(manager, () => 'registered', { now });

    const created = service.createDesign({ name: '  My   Design ', facelets: solvedFacelets() });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    expect(created.value.name).toBe('My Design');
    expect(created.value.facelets).toBe(solvedFacelets());

    const library = service.listDesigns();
    expect(library.ok).toBe(true);
    if (library.ok) {
      expect(library.value.limit).toBe(DESIGN_LIBRARY_LIMIT);
      expect(library.value.designs).toHaveLength(1);
    }

    const edited = service.updateDesign(created.value.id, {
      name: 'My Edited Design',
      facelets: scrambledFacelets(),
    });
    expect(edited.ok).toBe(true);
    if (edited.ok) {
      expect(edited.value.id).toBe(created.value.id);
      expect(edited.value.name).toBe('My Edited Design');
      expect(edited.value.facelets).toBe(scrambledFacelets());
      expect(edited.value.createdAt).toBe(created.value.createdAt);
      expect(edited.value.updatedAt > created.value.updatedAt).toBe(true);
    }

    const renamed = service.updateDesign(created.value.id, { name: 'Final Name' });
    expect(renamed.ok && renamed.value.name).toBe('Final Name');
    expect(renamed.ok && renamed.value.facelets).toBe(scrambledFacelets());

    const after = service.listDesigns();
    expect(after.ok && after.value.designs).toHaveLength(1);
  });

  it('rejects invalid designs, names and missing entries', () => {
    const manager = createManager();
    const service = createService(manager);

    const twisted = fillWithSolvedColours(createBlankDraft());
    const badFacelets = [...twisted.stickers];
    [badFacelets[8], badFacelets[9]] = [badFacelets[9], badFacelets[8]];
    const invalidDesign = service.createDesign({
      name: 'Twisted',
      facelets: badFacelets.join(''),
    });
    expect(invalidDesign).toMatchObject({ ok: false, error: { code: 'INVALID_DESIGN' } });
    if (!invalidDesign.ok) {
      expect(invalidDesign.error.issues?.length).toBeGreaterThan(0);
    }

    expect(service.createDesign({ name: '  ', facelets: solvedFacelets() })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_NAME' },
    });
    expect(
      service.createDesign({ name: 'x'.repeat(61), facelets: solvedFacelets() }),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_NAME' } });
    expect(service.createDesign({ name: 'Bad', facelets: 'short' })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_DESIGN' },
    });
    expect(service.createDesign(null)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    expect(service.updateDesign(0, { name: 'X' })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    expect(service.updateDesign(1, {})).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    expect(service.updateDesign(42, { name: 'Missing' })).toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND' },
    });
    expect(service.deleteDesign(42)).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });

    // Invalid updates keep the stored design unchanged.
    const created = service.createDesign({ name: 'Valid', facelets: solvedFacelets() });
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(
        service.updateDesign(created.value.id, { facelets: badFacelets.join('') }),
      ).toMatchObject({ ok: false, error: { code: 'INVALID_DESIGN' } });
      const stored = service.listDesigns();
      expect(stored.ok && stored.value.designs[0]?.facelets).toBe(solvedFacelets());
    }
  });

  it('enforces the default capacity of 12 and never overwrites a design', () => {
    const manager = createManager();
    const service = createService(manager);
    expect(service.getLibraryLimit()).toBe(12);

    const saved: SavedDesign[] = [];
    for (let i = 1; i <= DESIGN_LIBRARY_LIMIT; i += 1) {
      const result = service.createDesign({ name: `Design ${i}`, facelets: solvedFacelets() });
      expect(result.ok).toBe(true);
      if (result.ok) {
        saved.push(result.value);
      }
    }
    expect(saved).toHaveLength(12);

    const full = service.createDesign({ name: 'Design 13', facelets: solvedFacelets() });
    expect(full).toMatchObject({ ok: false, error: { code: 'LIBRARY_FULL' } });
    if (!full.ok) {
      expect(full.error.message).toContain('12 of 12');
    }

    const library = service.listDesigns();
    expect(library.ok && library.value.designs).toHaveLength(12);
    expect(library.ok && library.value.designs.some((design) => design.name === 'Design 13')).toBe(
      false,
    );

    // Editing an existing saved design still works when the library is full.
    if (saved[0]) {
      const edited = service.updateDesign(saved[0].id, { name: 'Design 1 edited' });
      expect(edited.ok && edited.value.name).toBe('Design 1 edited');
    }

    // Deleting one opens a slot for exactly one new design.
    if (saved[1]) {
      expect(service.deleteDesign(saved[1].id)).toEqual({ ok: true, value: { id: saved[1].id } });
    }
    expect(service.createDesign({ name: 'Design 13', facelets: solvedFacelets() }).ok).toBe(true);
    expect(service.createDesign({ name: 'Design 14' })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
  });

  it('supports a configurable library capacity', () => {
    const manager = createManager();
    const service = createService(manager, () => 'registered', { limit: 2 });
    expect(service.createDesign({ name: 'A', facelets: solvedFacelets() }).ok).toBe(true);
    expect(service.createDesign({ name: 'B', facelets: solvedFacelets() }).ok).toBe(true);
    expect(service.createDesign({ name: 'C', facelets: solvedFacelets() })).toMatchObject({
      ok: false,
      error: { code: 'LIBRARY_FULL' },
    });
    const library = service.listDesigns();
    expect(library.ok && library.value.limit).toBe(2);
  });

  it('saves unfinished progress separately, replaces it and clears it', () => {
    const manager = createManager();
    let tick = 0;
    const now = (): string => `2026-01-01T00:00:${String(tick++).padStart(2, '0')}.000Z`;
    const service = createService(manager, () => 'registered', { now });

    const empty = service.getDesignProgress();
    expect(empty).toEqual({ ok: true, value: null });

    const partial: DesignDraft = {
      ...assignSticker(createBlankDraft(), 0, 'R'),
      entryMode: 'net',
      activeFace: 'F',
      selectedColour: 'B',
      name: 'Work in progress',
    };
    const saved = service.saveDesignProgress(partial);
    expect(saved.ok).toBe(true);

    // Progress is not a saved design.
    const library = service.listDesigns();
    expect(library.ok && library.value.designs).toHaveLength(0);

    const restored = service.getDesignProgress();
    expect(restored).toEqual({ ok: true, value: partial });

    const newer: DesignDraft = {
      ...assignSticker(partial, 1, 'U'),
      entryMode: 'face',
      name: 'Newer work',
    };
    expect(service.saveDesignProgress(newer).ok).toBe(true);
    expect(service.getDesignProgress()).toEqual({ ok: true, value: newer });

    expect(service.clearDesignProgress()).toEqual({ ok: true, value: { cleared: true } });
    expect(service.getDesignProgress()).toEqual({ ok: true, value: null });
  });

  it('rejects malformed progress without changing stored progress', () => {
    const manager = createManager();
    const service = createService(manager);
    const valid = assignSticker(createBlankDraft(), 0, 'R');
    expect(service.saveDesignProgress(valid).ok).toBe(true);
    expect(service.saveDesignProgress({ ...valid, stickers: ['U'] })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    const wrongCentre = [...valid.stickers];
    wrongCentre[4] = 'D';
    expect(service.saveDesignProgress({ ...valid, stickers: wrongCentre })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    expect(service.saveDesignProgress({ ...valid, entryMode: 'grid' })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    expect(service.getDesignProgress()).toEqual({ ok: true, value: valid });
  });

  it('clears the draft reference when its saved design is deleted', () => {
    const manager = createManager();
    const service = createService(manager);
    const created = service.createDesign({ name: 'Linked', facelets: solvedFacelets() });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    const draft: DesignDraft = {
      ...fillWithSolvedColours(createBlankDraft()),
      designId: created.value.id,
      name: 'Linked',
    };
    expect(service.saveDesignProgress(draft).ok).toBe(true);
    expect(service.deleteDesign(created.value.id).ok).toBe(true);
    const restored = service.getDesignProgress();
    expect(restored.ok).toBe(true);
    if (restored.ok && restored.value) {
      expect(restored.value.designId).toBeNull();
      expect(restored.value.stickers).toEqual(draft.stickers);
    }
  });

  it('treats corrupted or unreadable progress as no progress', () => {
    const manager = createManager();
    const service = createService(manager);
    const draft = assignSticker(createBlankDraft(), 0, 'R');
    expect(service.saveDesignProgress(draft).ok).toBe(true);
    manager.getConnection().exec("UPDATE design_progress SET stickers = '{broken' WHERE id = 1");
    expect(service.getDesignProgress()).toEqual({ ok: true, value: null });

    manager.getConnection().exec("UPDATE design_progress SET stickers = '[]' WHERE id = 1");
    expect(service.getDesignProgress()).toEqual({ ok: true, value: null });
  });

  it('reports storage unavailable when the database is not ready', () => {
    const manager = new DatabaseManager();
    const service = createService(manager);
    expect(service.listDesigns()).toMatchObject({
      ok: false,
      error: { code: 'STORAGE_UNAVAILABLE' },
    });
    expect(service.saveDesignProgress(createBlankDraft())).toMatchObject({
      ok: false,
      error: { code: 'STORAGE_UNAVAILABLE' },
    });
  });
});

describe('design persistence across application restarts', () => {
  it('keeps saved designs, names and timestamps in a database file', () => {
    const file = createTempDatabaseFile();
    let tick = 0;
    const now = (): string => `2026-02-03T04:05:${String(tick++).padStart(2, '0')}.000Z`;

    const firstManager = new DatabaseManager();
    firstManager.initialize(file);
    managers.push(firstManager);
    const firstService = createService(firstManager, () => 'registered', { now });
    const created = firstService.createDesign({ name: 'Persisted', facelets: scrambledFacelets() });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    const savedAt = created.value.updatedAt;
    firstService.updateDesign(created.value.id, { name: 'Persisted Renamed' });
    firstManager.close();

    const secondManager = new DatabaseManager();
    secondManager.initialize(file);
    managers.push(secondManager);
    const secondService = createService(secondManager, () => 'registered');
    const library = secondService.listDesigns();
    expect(library.ok).toBe(true);
    if (library.ok) {
      expect(library.value.designs).toHaveLength(1);
      expect(library.value.designs[0]).toMatchObject({
        id: created.value.id,
        name: 'Persisted Renamed',
        facelets: scrambledFacelets(),
        createdAt: savedAt,
      });
      expect(library.value.designs[0]?.updatedAt >= savedAt).toBe(true);
    }
  });

  it('restores unfinished progress after a restart', () => {
    const file = createTempDatabaseFile();
    const draft: DesignDraft = {
      ...assignSticker(createBlankDraft(), 10, 'L'),
      entryMode: 'net',
      activeFace: 'R',
      selectedColour: 'L',
      name: 'Half done',
    };

    const firstManager = new DatabaseManager();
    firstManager.initialize(file);
    managers.push(firstManager);
    const firstService = createService(firstManager);
    expect(firstService.saveDesignProgress(draft).ok).toBe(true);
    firstManager.close();

    const secondManager = new DatabaseManager();
    secondManager.initialize(file);
    managers.push(secondManager);
    const secondService = createService(secondManager);
    expect(secondService.getDesignProgress()).toEqual({ ok: true, value: draft });
    expect(secondService.listDesigns()).toEqual({ ok: true, value: { designs: [], limit: 12 } });
  });
});
