// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  applyAlgorithm,
  createSolvedCube,
  isSolved,
  serializeCube,
  validateFacelets,
  type CubeState,
  type FaceLetter,
  type Move,
} from '../src/engine';
import { App } from '../src/renderer/src/App';
import { CubeScene } from '../src/renderer/src/cube3d/CubeScene';
import type { AccountAccess } from '../src/shared/access';
import type { MauCubeApi } from '../src/shared/api';
import type { DesignDraft, SavedDesign } from '../src/shared/designs';

vi.mock('../src/renderer/src/cube3d/CubeScene', async () => {
  const engine = await import('../src/engine');

  class FakeCubeScene {
    static instances: FakeCubeScene[] = [];
    readonly options: {
      initialState?: CubeState;
      allowFaceTurns?: boolean;
      onStateChange?: (state: CubeState, move: Move | null) => void;
      onBusyChange?: (busy: boolean) => void;
    };
    state: CubeState;
    displayFacelets: readonly (FaceLetter | null)[] | null = null;
    disposed = false;

    constructor(_container: HTMLElement, options: FakeCubeScene['options'] = {}) {
      this.options = options;
      this.state = options.initialState ?? engine.createSolvedCube();
      FakeCubeScene.instances.push(this);
    }

    enqueueMove(move: Move): void {
      if (this.disposed || this.options.allowFaceTurns === false) {
        return;
      }
      const next = engine.applyMove(this.state, move);
      this.state = next;
      this.options.onStateChange?.(next, move);
    }

    resetView(): void {
      // The real scene only changes the camera here.
    }

    resetCube(state: CubeState = engine.createSolvedCube()): void {
      this.setCubeState(state);
    }

    setCubeState(state: CubeState): void {
      this.state = state;
      this.options.onStateChange?.(state, null);
    }

    setDisplayFacelets(stickers: readonly (FaceLetter | null)[] | null): void {
      this.displayFacelets = stickers;
    }

    getCubeState(): CubeState {
      return this.state;
    }

    isBusy(): boolean {
      return false;
    }

    dispose(): void {
      this.disposed = true;
    }
  }

  return { CubeScene: FakeCubeScene };
});

interface SceneLike {
  options: { allowFaceTurns?: boolean };
  displayFacelets: readonly (FaceLetter | null)[] | null;
  getCubeState(): CubeState;
  enqueueMove(move: Move): void;
  resetCube(state?: CubeState): void;
}

function latestScene(): SceneLike {
  const instances = (CubeScene as unknown as { instances: SceneLike[] }).instances;
  const scene = instances.at(-1);
  if (!scene) {
    throw new Error('No fake cube scene was created.');
  }
  return scene;
}

interface BackendOptions {
  access?: AccountAccess;
  limit?: number;
  designs?: Array<{ id?: number; name: string; facelets: string }>;
  progress?: DesignDraft | null;
}

function createBackend(options: BackendOptions = {}) {
  const access: AccountAccess = options.access ?? 'registered';
  const limit = options.limit ?? 12;
  let tick = 0;
  const now = (): string => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)).toISOString();
  const designs: SavedDesign[] = (options.designs ?? []).map((design, index) => ({
    id: design.id ?? index + 1,
    name: design.name,
    facelets: design.facelets,
    createdAt: now(),
    updatedAt: now(),
  }));
  let nextId = Math.max(0, ...designs.map((design) => design.id)) + 1;
  let progress: DesignDraft | null = options.progress ?? null;
  const calls = { listDesigns: 0, createDesign: 0, updateDesign: 0, deleteDesign: 0 };

  const denied = {
    ok: false as const,
    error: { code: 'ACCESS_DENIED' as const, message: 'Own Design needs a registered account.' },
  };

  const bridge: MauCubeApi = {
    getAppInfo: async () => ({ name: 'Mau Cube', version: '0.1.0', platform: 'win32' }),
    getDatabaseStatus: async () => ({ ready: true, schemaVersion: 3 }),
    getSessionAccess: async () => access,
    listDesigns: async () => {
      calls.listDesigns += 1;
      if (access === 'guest') {
        return denied;
      }
      return {
        ok: true,
        value: {
          designs: designs
            .map((design) => ({ ...design }))
            .sort((a, b) => {
              if (a.updatedAt === b.updatedAt) {
                return b.id - a.id;
              }
              return a.updatedAt < b.updatedAt ? 1 : -1;
            }),
          limit,
        },
      };
    },
    createDesign: async (input) => {
      calls.createDesign += 1;
      if (access === 'guest') {
        return denied;
      }
      const name = input.name.replace(/\s+/g, ' ').trim();
      if (!name) {
        return { ok: false, error: { code: 'INVALID_NAME', message: 'Design name is required.' } };
      }
      const validation = validateFacelets(input.facelets);
      if (!validation.valid) {
        return {
          ok: false,
          error: {
            code: 'INVALID_DESIGN',
            message: "The design is not a physically possible Rubik's Cube configuration.",
            issues: validation.issues.map((issue) => issue.message),
          },
        };
      }
      if (designs.length >= limit) {
        return {
          ok: false,
          error: {
            code: 'LIBRARY_FULL',
            message: `The saved design library is full (${limit} of ${limit}). Delete a saved design before saving a new one.`,
          },
        };
      }
      const timestamp = now();
      const saved: SavedDesign = {
        id: nextId++,
        name,
        facelets: input.facelets.trim(),
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      designs.push(saved);
      return { ok: true, value: { ...saved } };
    },
    updateDesign: async (id, input) => {
      calls.updateDesign += 1;
      if (access === 'guest') {
        return denied;
      }
      const index = designs.findIndex((design) => design.id === id);
      if (index < 0) {
        return {
          ok: false,
          error: { code: 'NOT_FOUND', message: 'The saved design was not found.' },
        };
      }
      const current = designs[index]!;
      const name = input.name === undefined ? current.name : input.name.replace(/\s+/g, ' ').trim();
      if (!name) {
        return { ok: false, error: { code: 'INVALID_NAME', message: 'Design name is required.' } };
      }
      const facelets = input.facelets === undefined ? current.facelets : input.facelets.trim();
      if (input.facelets !== undefined && !validateFacelets(facelets).valid) {
        return {
          ok: false,
          error: {
            code: 'INVALID_DESIGN',
            message: "The design is not a physically possible Rubik's Cube configuration.",
          },
        };
      }
      const updated: SavedDesign = { ...current, name, facelets, updatedAt: now() };
      designs[index] = updated;
      return { ok: true, value: { ...updated } };
    },
    deleteDesign: async (id) => {
      calls.deleteDesign += 1;
      if (access === 'guest') {
        return denied;
      }
      const index = designs.findIndex((design) => design.id === id);
      if (index < 0) {
        return {
          ok: false,
          error: { code: 'NOT_FOUND', message: 'The saved design was not found.' },
        };
      }
      designs.splice(index, 1);
      if (progress?.designId === id) {
        progress = { ...progress, designId: null };
      }
      return { ok: true, value: { id } };
    },
    getDesignProgress: async () => {
      if (access === 'guest') {
        return denied;
      }
      return { ok: true, value: progress ? structuredClone(progress) : null };
    },
    saveDesignProgress: async (draft) => {
      if (access === 'guest') {
        return denied;
      }
      progress = structuredClone(draft);
      return { ok: true, value: { updatedAt: now() } };
    },
    clearDesignProgress: async () => {
      if (access === 'guest') {
        return denied;
      }
      progress = null;
      return { ok: true, value: { cleared: true } };
    },
    listPuzzleProgress: async () => denied,
    savePuzzleProgress: async () => denied,
    clearPuzzleProgress: async () => denied,
    listSavedScrambles: async () => denied,
    createSavedScramble: async () => denied,
    updateSavedScramble: async () => denied,
    deleteSavedScramble: async () => denied,
  };

  return {
    bridge,
    designs,
    calls,
    getProgress: () => progress,
  };
}

function useBridge(bridge: MauCubeApi): void {
  Object.defineProperty(window, 'mauCube', {
    value: bridge,
    configurable: true,
    writable: true,
  });
}

function showApp(): void {
  window.history.replaceState(null, '', '/#/design');
  render(<App />);
}

async function showDesignEditor(): Promise<void> {
  showApp();
  await waitFor(() => {
    expect(screen.queryByText('Checking your account access…')).toBeNull();
    expect(screen.queryByText('Loading your designs…')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Colour the stickers' })).toBeTruthy();
  });
}

function sticker(index: number): HTMLElement {
  const element = document.querySelector<HTMLElement>(`[data-facelet-index="${index}"]`);
  if (!element) {
    throw new Error(`Sticker ${index} is not shown.`);
  }
  return element;
}

function button(name: string | RegExp): HTMLButtonElement {
  return screen.getByRole('button', { name }) as HTMLButtonElement;
}

function tab(name: string | RegExp): HTMLButtonElement {
  return screen.getByRole('tab', { name }) as HTMLButtonElement;
}

function solvedFacelets(): string {
  return serializeCube(createSolvedCube());
}

function scrambledState(): CubeState {
  return applyAlgorithm(createSolvedCube(), 'R');
}

const savedDesigns: SavedDesign[] = [];

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  savedDesigns.length = 0;
  const instances = (CubeScene as unknown as { instances: SceneLike[] }).instances;
  instances.length = 0;
});

afterEach(() => {
  cleanup();
  delete (window as { mauCube?: MauCubeApi }).mauCube;
});

describe('guest access', () => {
  it('shows a clear registration explanation and does not load or edit designs', async () => {
    const backend = createBackend({ access: 'guest' });
    useBridge(backend.bridge);
    showApp();

    await screen.findByText('Registration is required for Own Design');
    expect(screen.getByText(/Accounts and sign-in are not available yet/)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Colour the stickers' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save design' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continue to cube' })).toBeNull();
    expect(backend.calls.listDesigns).toBe(0);
    expect(backend.calls.createDesign).toBe(0);
  });
});

describe('design entry', () => {
  it('supports faces and the unfolded net with six colours and preserved work', async () => {
    useBridge(createBackend().bridge);
    await showDesignEditor();

    expect(button('One face at a time').getAttribute('aria-pressed')).toBe('true');
    expect(button('Unfolded cube net').getAttribute('aria-pressed')).toBe('false');
    for (const name of ['White', 'Red', 'Green', 'Yellow', 'Orange', 'Blue']) {
      expect(button(name)).toBeTruthy();
    }
    for (const tab of [
      'Up face (U)',
      'Right face (R)',
      'Front face (F)',
      'Down face (D)',
      'Left face (L)',
      'Back face (B)',
    ]) {
      expect(button(tab)).toBeTruthy();
    }

    // Fixed centre stickers cannot be changed.
    expect(sticker(4).hasAttribute('disabled')).toBe(true);
    expect(sticker(4).getAttribute('aria-label')).toContain('(fixed centre)');
    expect(sticker(4).getAttribute('data-sticker')).toBe('U');
    fireEvent.click(sticker(4));
    expect(sticker(4).getAttribute('data-sticker')).toBe('U');

    // Paint stickers and correct a colour.
    fireEvent.click(button('Red'));
    fireEvent.click(sticker(0));
    expect(sticker(0).getAttribute('data-sticker')).toBe('R');
    fireEvent.click(button('Green'));
    fireEvent.click(sticker(1));
    expect(sticker(1).getAttribute('data-sticker')).toBe('F');
    fireEvent.click(button('Red'));
    fireEvent.click(sticker(1));
    expect(sticker(1).getAttribute('data-sticker')).toBe('R');

    // Switch to another face and back: entered stickers are kept.
    fireEvent.click(screen.getByRole('button', { name: 'Right face (R)' }));
    expect(screen.queryByRole('tabpanel')).toBeNull();
    expect(document.querySelectorAll('.design-face-grid .design-sticker')).toHaveLength(9);
    expect(document.querySelector('[data-facelet-index="0"]')).toBeNull();
    expect(sticker(9).getAttribute('data-sticker')).toBe('empty');
    fireEvent.click(button('Blue'));
    fireEvent.click(sticker(9));
    fireEvent.click(screen.getByRole('button', { name: 'Up face (U)' }));
    expect(sticker(0).getAttribute('data-sticker')).toBe('R');
    expect(sticker(1).getAttribute('data-sticker')).toBe('R');

    // Switch to the unfolded cube net: same sticker data, all six faces visible.
    fireEvent.click(button('Unfolded cube net'));
    expect(button('Unfolded cube net').getAttribute('aria-pressed')).toBe('true');
    const net = screen.getByRole('group', { name: 'Unfolded cube net' });
    expect(within(net).getAllByRole('group')).toHaveLength(6);
    expect(net.querySelectorAll('.design-sticker')).toHaveLength(54);
    expect(
      Array.from(net.querySelectorAll<HTMLButtonElement>('.design-sticker')).filter((element) =>
        element.hasAttribute('disabled'),
      ),
    ).toHaveLength(6);
    expect(sticker(0).getAttribute('data-sticker')).toBe('R');
    expect(sticker(1).getAttribute('data-sticker')).toBe('R');
    expect(sticker(9).getAttribute('data-sticker')).toBe('B');
    expect(sticker(4).getAttribute('data-sticker')).toBe('U');

    // Paint in the net, switch back to faces: work is still shared.
    fireEvent.click(button('White'));
    fireEvent.click(sticker(20));
    expect(sticker(20).getAttribute('data-sticker')).toBe('U');
    fireEvent.click(button('One face at a time'));
    fireEvent.click(screen.getByRole('button', { name: 'Front face (F)' }));
    expect(sticker(20).getAttribute('data-sticker')).toBe('U');
    fireEvent.click(screen.getByRole('button', { name: 'Up face (U)' }));
    expect(sticker(0).getAttribute('data-sticker')).toBe('R');

    // Clear this face keeps the centre and other faces.
    fireEvent.click(button('Clear this face'));
    expect(sticker(0).getAttribute('data-sticker')).toBe('empty');
    expect(sticker(1).getAttribute('data-sticker')).toBe('empty');
    expect(sticker(4).getAttribute('data-sticker')).toBe('U');
    fireEvent.click(screen.getByRole('button', { name: 'Right face (R)' }));
    expect(sticker(9).getAttribute('data-sticker')).toBe('B');
  });
});

describe('live 3D preview', () => {
  it('synchronises 2D edits with the 3D preview and blocks face turns', async () => {
    useBridge(createBackend().bridge);
    await showDesignEditor();

    const scene = latestScene();
    expect(scene.options.allowFaceTurns).toBe(false);
    expect(await screen.findByText('Design preview')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reset cube' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reset view' })).toBeTruthy();
    expect(scene.displayFacelets?.[0]).toBeNull();
    expect(scene.displayFacelets?.[4]).toBe('U');

    fireEvent.click(button('Red'));
    fireEvent.click(sticker(0));
    await waitFor(() => expect(scene.displayFacelets?.[0]).toBe('R'));

    fireEvent.click(button('Fill solved colours'));
    await waitFor(() => expect(scene.displayFacelets?.join('')).toBe(solvedFacelets()));
    const before = scene.displayFacelets?.join('');

    // Keyboard and pointer turn paths are off in preview mode.
    const viewport = screen.getByRole('group', { name: '3D cube' });
    fireEvent.keyDown(viewport, { key: 'r' });
    act(() => {
      scene.enqueueMove('R');
    });
    expect(scene.displayFacelets?.join('')).toBe(before);

    // Editing a sticker updates the preview without rotating the view.
    fireEvent.click(button('Blue'));
    fireEvent.click(sticker(0));
    await waitFor(() => expect(scene.displayFacelets?.[0]).toBe('B'));
  });
});

describe('validation feedback', () => {
  it('distinguishes incomplete, valid, colour-count, edge and corner errors', async () => {
    useBridge(createBackend().bridge);
    await showDesignEditor();

    expect(screen.getByText('Design is incomplete')).toBeTruthy();
    expect(screen.getByText(/48 of 48 stickers still need a colour/)).toBeTruthy();
    expect(screen.queryByText('This design cannot be a real cube')).toBeNull();
    expect(button('Continue to cube').disabled).toBe(true);
    expect(button('Save design').disabled).toBe(true);

    fireEvent.click(button('Fill solved colours'));
    expect(screen.getByText('This design is a legal cube')).toBeTruthy();
    expect(button('Continue to cube').disabled).toBe(false);
    expect(button('Save design').disabled).toBe(true);
    expect(screen.getByRole('listitem', { name: 'White: 9 of 9' })).toBeTruthy();

    // Wrong colour distribution: readable message, counts highlighted, design unchanged.
    fireEvent.click(button('Red'));
    fireEvent.click(sticker(0));
    expect(screen.getByText('This design cannot be a real cube')).toBeTruthy();
    expect(screen.getByText('Colour counts are wrong')).toBeTruthy();
    expect(screen.getByRole('listitem', { name: 'White: 8 of 9' })).toBeTruthy();
    expect(screen.getByRole('listitem', { name: 'Red: 10 of 9' })).toBeTruthy();
    expect(button('Continue to cube').disabled).toBe(true);
    expect(sticker(0).getAttribute('data-sticker')).toBe('R');
    fireEvent.click(screen.getByRole('button', { name: 'Right face (R)' }));
    expect(sticker(10).getAttribute('data-sticker')).toBe('R');
    fireEvent.click(screen.getByRole('button', { name: 'Up face (U)' }));

    // Flipped edge: impossible edge orientation.
    fireEvent.click(button('Fill solved colours'));
    fireEvent.click(button('Red'));
    fireEvent.click(sticker(5));
    fireEvent.click(screen.getByRole('button', { name: 'Right face (R)' }));
    fireEvent.click(button('White'));
    fireEvent.click(sticker(10));
    expect(screen.getByText('This design cannot be a real cube')).toBeTruthy();
    expect(screen.getByText('An edge is flipped')).toBeTruthy();
    expect(button('Continue to cube').disabled).toBe(true);

    // Twisted corner: impossible corner orientation.
    fireEvent.click(button('Fill solved colours'));
    fireEvent.click(screen.getByRole('button', { name: 'Up face (U)' }));
    fireEvent.click(button('Red'));
    fireEvent.click(sticker(8));
    fireEvent.click(screen.getByRole('button', { name: 'Right face (R)' }));
    fireEvent.click(button('White'));
    fireEvent.click(sticker(9));
    expect(screen.getByText('A corner is twisted')).toBeTruthy();
    expect(button('Continue to cube').disabled).toBe(true);
  });
});

describe('saved designs', () => {
  it('creates, renames and deletes designs from the library', async () => {
    const backend = createBackend();
    useBridge(backend.bridge);
    await showDesignEditor();

    fireEvent.click(button('Fill solved colours'));
    fireEvent.change(screen.getByLabelText('Design name'), { target: { value: 'My Cube' } });
    expect(button('Save design').disabled).toBe(false);
    fireEvent.click(button('Save design'));

    await screen.findByText('Saved "My Cube" to your library.');
    expect(backend.designs).toHaveLength(1);
    expect(backend.designs[0]).toMatchObject({ name: 'My Cube', facelets: solvedFacelets() });
    expect(button('Save changes')).toBeTruthy();

    fireEvent.click(tab(/Saved designs \(1\)/));
    await screen.findByRole('heading', { name: 'Your saved designs' });
    expect(screen.getByRole('heading', { level: 3, name: 'My Cube' })).toBeTruthy();
    expect(screen.getByText(/1 of 12 saved designs used/)).toBeTruthy();

    // Rename keeps the same entry.
    fireEvent.click(button('Rename'));
    fireEvent.change(await screen.findByLabelText('New name'), {
      target: { value: 'Renamed cube' },
    });
    fireEvent.click(button('Save name'));
    await screen.findByRole('heading', { level: 3, name: 'Renamed cube' });
    expect(backend.designs).toHaveLength(1);
    expect(backend.designs[0]?.name).toBe('Renamed cube');
    expect(backend.designs[0]?.facelets).toBe(solvedFacelets());

    // Delete requires confirmation and removes only that entry.
    fireEvent.click(button('Delete'));
    await screen.findByText(/This permanently removes the saved design/);
    fireEvent.click(button('Delete design'));
    await screen.findByText(/No saved designs yet/);
    expect(backend.designs).toHaveLength(0);
    expect(tab(/Saved designs \(0\)/)).toBeTruthy();
  });

  it('rejects a new design when the configured library limit is reached', async () => {
    const backend = createBackend({
      limit: 2,
      designs: [
        { name: 'One', facelets: solvedFacelets() },
        { name: 'Two', facelets: solvedFacelets() },
      ],
    });
    useBridge(backend.bridge);
    await showDesignEditor();

    fireEvent.click(button('Fill solved colours'));
    fireEvent.change(screen.getByLabelText('Design name'), { target: { value: 'Three' } });
    expect(button('Save design').disabled).toBe(true);
    expect(screen.getByText(/saved design library is full \(2 of 2\)/)).toBeTruthy();
    expect(backend.designs).toHaveLength(2);
    expect(backend.designs.map((design) => design.name).sort()).toEqual(['One', 'Two']);
    expect(backend.calls.createDesign).toBe(0);
  });

  it('opens and edits a saved design back into the same entry', async () => {
    const scrambled = serializeCube(scrambledState());
    const backend = createBackend({
      designs: [{ id: 5, name: 'Scrambled', facelets: scrambled }],
    });
    useBridge(backend.bridge);
    await showDesignEditor();

    fireEvent.click(tab(/Saved designs \(1\)/));
    await screen.findByRole('heading', { level: 3, name: 'Scrambled' });
    fireEvent.click(button('Open'));
    await screen.findByRole('heading', { name: 'Colour the stickers' });
    expect(screen.getByText(/Editing a saved design/)).toBeTruthy();

    fireEvent.click(button('Fill solved colours'));
    expect(button('Save changes').disabled).toBe(false);
    fireEvent.click(button('Save changes'));
    await screen.findByText('Saved changes to "Scrambled".');

    expect(backend.designs).toHaveLength(1);
    expect(backend.designs[0]).toMatchObject({
      id: 5,
      name: 'Scrambled',
      facelets: solvedFacelets(),
    });
  });
});

describe('automatic progress persistence', () => {
  it('saves unfinished work, restores it, keeps it apart from saved designs and clears it on discard', async () => {
    const backend = createBackend();
    useBridge(backend.bridge);
    await showDesignEditor();

    expect(backend.getProgress()).toBeNull();
    fireEvent.click(button('Red'));
    fireEvent.click(sticker(0));
    await waitFor(() => expect(backend.getProgress()?.stickers[0]).toBe('R'));
    expect(backend.getProgress()?.stickers[4]).toBe('U');
    expect(backend.designs).toHaveLength(0);

    // Newer work replaces older unfinished progress.
    fireEvent.click(button('Green'));
    fireEvent.click(sticker(1));
    await waitFor(() => expect(backend.getProgress()?.stickers[1]).toBe('F'));

    cleanup();
    await showDesignEditor();
    await screen.findByText('Restored your unfinished design.');
    expect(sticker(0).getAttribute('data-sticker')).toBe('R');
    expect(sticker(1).getAttribute('data-sticker')).toBe('F');
    expect(tab(/Saved designs \(0\)/)).toBeTruthy();
    expect(backend.designs).toHaveLength(0);

    // Explicit discard clears progress and returns to a blank editor.
    fireEvent.click(button('Discard draft'));
    await screen.findByText(/This removes your unfinished design/);
    fireEvent.click(button('Discard and start new'));
    await waitFor(() => expect(backend.getProgress()).toBeNull());
    expect(sticker(0).getAttribute('data-sticker')).toBe('empty');
    expect(sticker(1).getAttribute('data-sticker')).toBe('empty');
    expect(screen.getByText('Design is incomplete')).toBeTruthy();

    cleanup();
    await showDesignEditor();
    expect(screen.queryByText('Restored your unfinished design.')).toBeNull();
    expect(sticker(0).getAttribute('data-sticker')).toBe('empty');
  });
});

describe('interactive cube and solving session', () => {
  it('enters the shared cube, solves, clears stale solutions on manual turns and resets to the design', async () => {
    const original = scrambledState();
    const scrambled = serializeCube(original);
    const backend = createBackend({
      designs: [{ id: 1, name: 'One turn', facelets: scrambled }],
    });
    useBridge(backend.bridge);
    await showDesignEditor();

    fireEvent.click(tab(/Saved designs \(1\)/));
    await screen.findByRole('heading', { level: 3, name: 'One turn' });
    fireEvent.click(button('Open'));
    await screen.findByRole('heading', { name: 'Colour the stickers' });
    fireEvent.click(button('Continue to cube'));

    await screen.findByRole('heading', { name: 'One turn' });
    const stage = screen.getByRole('region', { name: 'Interactive cube stage' });
    expect(within(stage).getByRole('button', { name: 'Reset view' })).toBeTruthy();
    expect(within(stage).getByRole('button', { name: 'Reset to design' })).toBeTruthy();
    const scene = latestScene();
    expect(scene.options.allowFaceTurns).not.toBe(false);
    expect(serializeCube(scene.getCubeState())).toBe(scrambled);

    fireEvent.click(button('Solve cube'));
    await screen.findByText('Solution ready', {}, { timeout: 30000 });
    const notation = document.querySelector('.design-solution__notation')?.textContent ?? '';
    expect(notation.length).toBeGreaterThan(0);
    expect(screen.getByText(/1 move/)).toBeTruthy();
    expect(isSolved(applyAlgorithm(original, notation))).toBe(true);
    expect(backend.designs[0]?.facelets).toBe(scrambled);

    // A manual face turn makes the old solution stale and clears it.
    fireEvent.click(within(stage).getByRole('button', { name: 'Reset view' }));
    act(() => {
      scene.enqueueMove("R'");
    });
    expect(screen.queryByText('Solution ready')).toBeNull();
    expect(screen.getByText('The cube changed. Solve again for a new solution.')).toBeTruthy();
    expect(isSolved(scene.getCubeState())).toBe(true);

    // Reset to the design restores the original configuration.
    fireEvent.click(within(stage).getByRole('button', { name: 'Reset to design' }));
    expect(serializeCube(scene.getCubeState())).toBe(scrambled);
    expect(screen.queryByText('The cube changed. Solve again for a new solution.')).toBeNull();
    expect(
      screen.getByText('Choose Solve cube to calculate a solution for the current cube state.'),
    ).toBeTruthy();
    expect(backend.designs[0]?.facelets).toBe(scrambled);
  }, 30000);

  it('offers both choices when editing during a session and Option A keeps the original design', async () => {
    const scrambled = serializeCube(scrambledState());
    const backend = createBackend({
      designs: [{ id: 3, name: 'One turn', facelets: scrambled }],
    });
    useBridge(backend.bridge);
    await showDesignEditor();

    fireEvent.click(tab(/Saved designs \(1\)/));
    await screen.findByRole('heading', { level: 3, name: 'One turn' });
    fireEvent.click(button('Open'));
    await screen.findByRole('heading', { name: 'Colour the stickers' });
    fireEvent.click(button('Continue to cube'));

    await screen.findByRole('heading', { name: 'One turn' });
    act(() => {
      latestScene().enqueueMove("R'");
    });
    expect(isSolved(latestScene().getCubeState())).toBe(true);

    fireEvent.click(button('Edit design'));
    await screen.findByText('Edit during a solving session');
    const dialogText = document.querySelector('.dialog__body')?.textContent ?? '';
    expect(dialogText).toContain(
      'Return to original design discards the moves made in this session',
    );
    expect(dialogText).toContain(
      'Edit current cube state uses the current cube state as the new design configuration',
    );
    expect(dialogText).toContain('Nothing in your library changes until you save your edits.');
    // No silent replacement before the user chooses.
    expect(backend.designs[0]?.facelets).toBe(scrambled);

    fireEvent.click(button('Return to original design'));
    await screen.findByText('Editing the original design. The solving session was discarded.');
    await screen.findByRole('heading', { name: 'Colour the stickers' });
    expect(backend.designs[0]?.facelets).toBe(scrambled);
    fireEvent.click(button('Save changes'));
    await screen.findByText('Saved changes to "One turn".');
    expect(backend.designs).toHaveLength(1);
    expect(backend.designs[0]).toMatchObject({ id: 3, name: 'One turn', facelets: scrambled });
  });

  it('offers both choices when editing during a session and Option B uses the current cube state', async () => {
    const scrambled = serializeCube(scrambledState());
    const backend = createBackend({
      designs: [{ id: 3, name: 'One turn', facelets: scrambled }],
    });
    useBridge(backend.bridge);
    await showDesignEditor();

    fireEvent.click(tab(/Saved designs \(1\)/));
    await screen.findByRole('heading', { level: 3, name: 'One turn' });
    fireEvent.click(button('Open'));
    await screen.findByRole('heading', { name: 'Colour the stickers' });
    fireEvent.click(button('Continue to cube'));

    await screen.findByRole('heading', { name: 'One turn' });
    act(() => {
      latestScene().enqueueMove("R'");
    });
    expect(isSolved(latestScene().getCubeState())).toBe(true);

    fireEvent.click(button('Edit design'));
    await screen.findByText('Edit during a solving session');
    expect(backend.designs[0]?.facelets).toBe(scrambled);

    fireEvent.click(button('Edit current cube state'));
    await screen.findByText(
      'Editing the current cube state. The previous solving history and original configuration were discarded.',
    );
    await screen.findByRole('heading', { name: 'Colour the stickers' });
    expect(screen.getByText('This design is a legal cube')).toBeTruthy();
    fireEvent.click(button('Save changes'));
    await screen.findByText('Saved changes to "One turn".');
    expect(backend.designs).toHaveLength(1);
    expect(backend.designs[0]).toMatchObject({
      id: 3,
      name: 'One turn',
      facelets: solvedFacelets(),
    });
  });
});
