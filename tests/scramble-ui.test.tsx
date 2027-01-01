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
import type { SavedScramble } from '../src/shared/scrambles';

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
  scrambles?: Array<{ id?: number; name: string; scramble: string; facelets: string }>;
}

function createBackend(options: BackendOptions = {}) {
  const access: AccountAccess = options.access ?? 'registered';
  const limit = options.limit ?? 12;
  let tick = 0;
  const now = (): string => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)).toISOString();
  const scrambles: SavedScramble[] = (options.scrambles ?? []).map((entry, index) => ({
    id: entry.id ?? index + 1,
    name: entry.name,
    scramble: entry.scramble,
    facelets: entry.facelets,
    createdAt: now(),
    updatedAt: now(),
  }));
  let nextId = Math.max(0, ...scrambles.map((entry) => entry.id)) + 1;
  const calls = {
    listSavedScrambles: 0,
    createSavedScramble: 0,
    updateSavedScramble: 0,
    deleteSavedScramble: 0,
  };
  const denied = {
    ok: false as const,
    error: {
      code: 'ACCESS_DENIED' as const,
      message: 'Saving scrambles needs a registered account.',
    },
  };
  const invalidScramble = {
    ok: false as const,
    error: {
      code: 'INVALID_SCRAMBLE' as const,
      message: 'The scramble notation does not produce the saved cube configuration.',
    },
  };

  const bridge: MauCubeApi = {
    getAppInfo: async () => ({ name: 'Mau Cube', version: '0.1.0', platform: 'win32' }),
    getDatabaseStatus: async () => ({ ready: true, schemaVersion: 3 }),
    getSessionAccess: async () => access,

    listDesigns: async () => ({ ok: true, value: { designs: [], limit: 12 } }),
    createDesign: async () => denied,
    updateDesign: async () => denied,
    deleteDesign: async () => denied,
    getDesignProgress: async () => ({ ok: true, value: null }),
    saveDesignProgress: async () => denied,
    clearDesignProgress: async () => denied,

    listPuzzleProgress: async () => denied,
    savePuzzleProgress: async () => denied,
    clearPuzzleProgress: async () => denied,

    listSavedScrambles: async () => {
      calls.listSavedScrambles += 1;
      if (access === 'guest') {
        return denied;
      }
      return {
        ok: true,
        value: {
          scrambles: scrambles
            .map((entry) => ({ ...entry }))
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
    createSavedScramble: async (input) => {
      calls.createSavedScramble += 1;
      if (access === 'guest') {
        return denied;
      }
      const name = input.name.replace(/\s+/g, ' ').trim();
      if (!name) {
        return {
          ok: false,
          error: { code: 'INVALID_NAME', message: 'Scramble name is required.' },
        };
      }
      let consistent = validateFacelets(input.facelets).valid;
      try {
        consistent =
          consistent &&
          serializeCube(applyAlgorithm(createSolvedCube(), input.scramble)) === input.facelets;
      } catch {
        consistent = false;
      }
      if (!consistent) {
        return invalidScramble;
      }
      if (scrambles.length >= limit) {
        return {
          ok: false,
          error: {
            code: 'LIBRARY_FULL',
            message: `The saved scramble library is full (${limit} of ${limit}). Delete a saved scramble before saving a new one.`,
          },
        };
      }
      const timestamp = now();
      const saved: SavedScramble = {
        id: nextId++,
        name,
        scramble: input.scramble.trim(),
        facelets: input.facelets.trim(),
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      scrambles.push(saved);
      return { ok: true, value: { ...saved } };
    },
    updateSavedScramble: async (id, input) => {
      calls.updateSavedScramble += 1;
      if (access === 'guest') {
        return denied;
      }
      const index = scrambles.findIndex((entry) => entry.id === id);
      if (index < 0) {
        return {
          ok: false,
          error: { code: 'NOT_FOUND', message: 'The saved scramble was not found.' },
        };
      }
      const current = scrambles[index]!;
      const name = input.name === undefined ? current.name : input.name.replace(/\s+/g, ' ').trim();
      if (!name) {
        return {
          ok: false,
          error: { code: 'INVALID_NAME', message: 'Scramble name is required.' },
        };
      }
      const updated: SavedScramble = { ...current, name, updatedAt: now() };
      scrambles[index] = updated;
      return { ok: true, value: { ...updated } };
    },
    deleteSavedScramble: async (id) => {
      calls.deleteSavedScramble += 1;
      if (access === 'guest') {
        return denied;
      }
      const index = scrambles.findIndex((entry) => entry.id === id);
      if (index < 0) {
        return {
          ok: false,
          error: { code: 'NOT_FOUND', message: 'The saved scramble was not found.' },
        };
      }
      scrambles.splice(index, 1);
      return { ok: true, value: { id } };
    },
  };

  return { bridge, scrambles, calls };
}

function useBridge(bridge: MauCubeApi): void {
  Object.defineProperty(window, 'mauCube', {
    value: bridge,
    configurable: true,
    writable: true,
  });
}

function button(name: string | RegExp): HTMLButtonElement {
  return screen.getByRole('button', { name }) as HTMLButtonElement;
}

function tab(name: string | RegExp): HTMLButtonElement {
  return screen.getByRole('tab', { name }) as HTMLButtonElement;
}

function notation(): string {
  return document.querySelector('.scramble-notation')?.textContent ?? '';
}

function status(): string {
  return document.querySelector('.puzzle-status')?.textContent ?? '';
}

async function showScramble(): Promise<void> {
  window.history.replaceState(null, '', '/#/scramble');
  render(<App />);
  await waitFor(() => {
    expect(screen.queryByText('Checking your account access…')).toBeNull();
    expect(screen.queryByText('Loading your saved scrambles…')).toBeNull();
    expect(
      screen.getByRole('heading', { level: 1, name: 'A fresh scramble, on demand' }),
    ).toBeTruthy();
    const instances = (CubeScene as unknown as { instances: SceneLike[] }).instances;
    expect(instances.length).toBeGreaterThan(0);
  });
}

function savedCard(name: string): HTMLElement {
  const heading = screen.getByRole('heading', { level: 3, name });
  const card = heading.closest('li');
  if (!card) {
    throw new Error(`No card for ${name}`);
  }
  return card as HTMLElement;
}

function scrambleEntry(seed: string) {
  const facelets = serializeCube(applyAlgorithm(createSolvedCube(), seed));
  return { scramble: seed, facelets };
}

const savedOne = scrambleEntry("R U F'");
const savedTwo = scrambleEntry("L2 D B'");

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  const instances = (CubeScene as unknown as { instances: SceneLike[] }).instances;
  instances.length = 0;
});

afterEach(() => {
  cleanup();
  delete (window as { mauCube?: MauCubeApi }).mauCube;
});

describe('guest random scramble', () => {
  it('generates legal scrambles, allows manual turns, solves and resets without saving', async () => {
    const backend = createBackend({ access: 'guest' });
    useBridge(backend.bridge);
    await showScramble();

    expect(
      screen.getByText(/Guest session: you can generate, solve and reset scrambles/),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Save scramble/ })).toBeNull();
    expect(screen.queryByRole('tab', { name: /Saved scrambles/ })).toBeNull();
    expect(button('Reset to original scramble').disabled).toBe(true);

    const firstNotation = notation();
    const firstFacelets = serializeCube(latestScene().getCubeState());
    expect(firstNotation.split(' ')).toHaveLength(20);
    expect(validateFacelets(firstFacelets).valid).toBe(true);
    expect(firstFacelets).toBe(serializeCube(applyAlgorithm(createSolvedCube(), firstNotation)));
    expect(serializeCube(latestScene().getCubeState())).toBe(firstFacelets);
    expect(status()).toBe('Original generated scramble — no manual moves yet.');

    // Generate a new scramble: it replaces the cube state and notation.
    fireEvent.click(button('Generate new scramble'));
    await waitFor(() => expect(notation()).not.toBe(firstNotation));
    const secondNotation = notation();
    const secondFacelets = serializeCube(latestScene().getCubeState());
    expect(secondFacelets).toBe(serializeCube(applyAlgorithm(createSolvedCube(), secondNotation)));
    expect(validateFacelets(secondFacelets).valid).toBe(true);
    expect(latestScene().options.allowFaceTurns).not.toBe(false);

    // Keyboard turn in the shared cube.
    fireEvent.keyDown(screen.getByRole('group', { name: '3D cube' }), { key: 'r' });
    await waitFor(() => expect(status()).toBe('In progress · 1 move'));
    expect(button('Reset to original scramble').disabled).toBe(false);
    expect(serializeCube(latestScene().getCubeState())).not.toBe(secondFacelets);

    // Solver integration uses the current cube state.
    const currentBeforeSolve = latestScene().getCubeState();
    fireEvent.click(button('Solve cube'));
    await screen.findByText('Solution ready', {}, { timeout: 30000 });
    const solution = document.querySelector('.design-solution__notation')?.textContent ?? '';
    expect(solution.length).toBeGreaterThan(0);
    expect(document.querySelector('.design-solution')?.textContent).toContain('Solution ready');
    expect(isSolved(applyAlgorithm(currentBeforeSolve, solution))).toBe(true);
    expect(serializeCube(latestScene().getCubeState())).toBe(serializeCube(currentBeforeSolve));

    // A manual turn clears the stale solution.
    fireEvent.keyDown(screen.getByRole('group', { name: '3D cube' }), { key: 'r' });
    await waitFor(() => expect(screen.queryByText('Solution ready')).toBeNull());
    expect(screen.getByText('The cube changed. Solve again for a new solution.')).toBeTruthy();

    // Reset warns, restores the exact original scramble and does not generate a new one.
    fireEvent.click(button('Reset to original scramble'));
    await screen.findByText(/This restores the exact original scramble/);
    expect(document.querySelector('.dialog__body')?.textContent ?? '').toContain(
      'It does not generate a new scramble.',
    );
    fireEvent.click(button('Keep solving'));
    await waitFor(() =>
      expect(screen.queryByText(/This restores the exact original scramble/)).toBeNull(),
    );
    expect(status()).toBe('In progress · 2 moves');

    fireEvent.click(button('Reset to original scramble'));
    await screen.findByText(/This restores the exact original scramble/);
    fireEvent.click(button('Reset cube'));
    await waitFor(() => expect(serializeCube(latestScene().getCubeState())).toBe(secondFacelets));
    expect(notation()).toBe(secondNotation);
    expect(status()).toBe('Original generated scramble — no manual moves yet.');
    expect(button('Reset to original scramble').disabled).toBe(true);
    expect(screen.queryByText('Solution ready')).toBeNull();
    expect(backend.calls.listSavedScrambles).toBe(0);
    expect(backend.calls.createSavedScramble).toBe(0);
    expect(backend.scrambles).toHaveLength(0);
  }, 30000);
});

describe('saved random scrambles', () => {
  it('saves explicitly, keeps saved entries unchanged, reopens, renames and deletes', async () => {
    const backend = createBackend();
    useBridge(backend.bridge);
    await showScramble();

    expect(tab('Scramble').getAttribute('aria-selected')).toBe('true');
    expect(tab('Saved scrambles (0)')).toBeTruthy();
    expect(backend.calls.listSavedScrambles).toBe(1);

    const generatedNotation = notation();
    const generatedFacelets = serializeCube(latestScene().getCubeState());
    expect(button('Save scramble').disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Scramble name'), {
      target: { value: '  Morning   warm-up  ' },
    });
    expect(button('Save scramble').disabled).toBe(false);
    fireEvent.click(button('Save scramble'));
    await screen.findByText(/Saved "Morning warm-up" to your saved scrambles/);

    expect(backend.scrambles).toHaveLength(1);
    expect(backend.scrambles[0]).toMatchObject({
      id: 1,
      name: 'Morning warm-up',
      scramble: generatedNotation,
      facelets: generatedFacelets,
    });
    expect(tab('Saved scrambles (1)')).toBeTruthy();
    expect(button('Save changes').disabled).toBe(true);
    expect(screen.getByText(/Saved as "Morning warm-up"/)).toBeTruthy();

    // Manual moves do not change the saved entry, and generating a new scramble
    // replaces only the active unsaved scramble.
    act(() => {
      latestScene().enqueueMove('R');
    });
    await waitFor(() => expect(status()).toBe('In progress · 1 move'));
    fireEvent.click(button('Generate new scramble'));
    await waitFor(() => expect(notation()).not.toBe(generatedNotation));
    expect(screen.getByText(/saved scramble "Morning warm-up" was not changed/)).toBeTruthy();
    expect(backend.scrambles).toHaveLength(1);
    expect(backend.scrambles[0]).toMatchObject({
      id: 1,
      name: 'Morning warm-up',
      scramble: generatedNotation,
      facelets: generatedFacelets,
    });

    // Saved library shows the entry with its preview and actions.
    fireEvent.click(tab('Saved scrambles (1)'));
    await screen.findByRole('heading', { name: 'Your saved scrambles' });
    expect(screen.getByText(/1 of 12 saved scrambles used/)).toBeTruthy();
    expect(savedCard('Morning warm-up').querySelectorAll('.design-mini-net__sticker')).toHaveLength(
      54,
    );
    expect(within(savedCard('Morning warm-up')).getByRole('button', { name: 'Open' })).toBeTruthy();
    expect(
      within(savedCard('Morning warm-up')).getByRole('button', { name: 'Rename' }),
    ).toBeTruthy();
    expect(
      within(savedCard('Morning warm-up')).getByRole('button', { name: 'Delete' }),
    ).toBeTruthy();

    // Reopening restores the exact original configuration and notation.
    fireEvent.click(within(savedCard('Morning warm-up')).getByRole('button', { name: 'Open' }));
    await screen.findByText('Opened saved scramble "Morning warm-up".');
    expect(notation()).toBe(generatedNotation);
    expect(serializeCube(latestScene().getCubeState())).toBe(generatedFacelets);
    expect(status()).toBe('Original saved scramble — no manual moves yet.');
    expect((screen.getByLabelText('Scramble name') as HTMLInputElement).value).toBe(
      'Morning warm-up',
    );
    expect(backend.calls.createSavedScramble).toBe(1);

    // Manual moves and reset do not change the saved record or generate new notation.
    fireEvent.keyDown(screen.getByRole('group', { name: '3D cube' }), { key: 'r' });
    await waitFor(() => expect(status()).toBe('In progress · 1 move'));
    fireEvent.click(button('Reset to original scramble'));
    await screen.findByText(/This restores the exact original scramble/);
    fireEvent.click(button('Reset cube'));
    await waitFor(() =>
      expect(serializeCube(latestScene().getCubeState())).toBe(generatedFacelets),
    );
    expect(notation()).toBe(generatedNotation);
    expect(status()).toBe('Original saved scramble — no manual moves yet.');

    // Rename uses the saved-design convention and keeps the same entry and cube.
    fireEvent.click(tab('Saved scrambles (1)'));
    await screen.findByRole('heading', { name: 'Your saved scrambles' });
    fireEvent.click(within(savedCard('Morning warm-up')).getByRole('button', { name: 'Rename' }));
    await screen.findByText('Rename saved scramble');
    fireEvent.change(screen.getByLabelText('New name'), {
      target: { value: 'Renamed scramble' },
    });
    fireEvent.click(button('Save name'));
    await screen.findByRole('heading', { level: 3, name: 'Renamed scramble' });
    expect(screen.getByText('Renamed saved scramble to "Renamed scramble".')).toBeTruthy();
    expect(backend.scrambles).toHaveLength(1);
    expect(backend.scrambles[0]).toMatchObject({
      id: 1,
      name: 'Renamed scramble',
      scramble: generatedNotation,
      facelets: generatedFacelets,
    });
    expect(backend.calls.updateSavedScramble).toBe(1);

    // Delete asks for confirmation; cancel keeps the entry, confirm removes it.
    fireEvent.click(within(savedCard('Renamed scramble')).getByRole('button', { name: 'Delete' }));
    await screen.findByText(/This permanently removes the saved scramble/);
    expect(screen.getByText('Delete "Renamed scramble"?')).toBeTruthy();
    fireEvent.click(button('Cancel'));
    await waitFor(() =>
      expect(screen.queryByText(/This permanently removes the saved scramble/)).toBeNull(),
    );
    expect(backend.scrambles).toHaveLength(1);

    fireEvent.click(within(savedCard('Renamed scramble')).getByRole('button', { name: 'Delete' }));
    await screen.findByText(/This permanently removes the saved scramble/);
    fireEvent.click(button('Delete scramble'));
    await screen.findByText(/No saved scrambles yet/);
    expect(backend.scrambles).toHaveLength(0);
    expect(tab('Saved scrambles (0)')).toBeTruthy();
    expect(screen.getByText(/active cube remains as an unsaved copy/)).toBeTruthy();
  });

  it('respects the library limit and renames an opened saved scramble in the same entry', async () => {
    const backend = createBackend({
      limit: 2,
      scrambles: [
        { id: 1, name: 'First saved', scramble: savedOne.scramble, facelets: savedOne.facelets },
        { id: 2, name: 'Second saved', scramble: savedTwo.scramble, facelets: savedTwo.facelets },
      ],
    });
    useBridge(backend.bridge);
    await showScramble();

    expect(screen.getByText(/The saved scramble library is full \(2 of 2\)/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Scramble name'), {
      target: { value: 'Third scramble' },
    });
    expect(button('Save scramble').disabled).toBe(true);
    expect(backend.calls.createSavedScramble).toBe(0);
    expect(backend.scrambles).toHaveLength(2);

    // Open a saved scramble and rename it through Save changes: same entry id.
    fireEvent.click(tab('Saved scrambles (2)'));
    await screen.findByRole('heading', { name: 'Your saved scrambles' });
    fireEvent.click(within(savedCard('First saved')).getByRole('button', { name: 'Open' }));
    await screen.findByText('Opened saved scramble "First saved".');
    expect(serializeCube(latestScene().getCubeState())).toBe(savedOne.facelets);
    expect(notation()).toBe(savedOne.scramble);
    expect((screen.getByLabelText('Scramble name') as HTMLInputElement).value).toBe('First saved');
    fireEvent.change(screen.getByLabelText('Scramble name'), {
      target: { value: 'Updated first' },
    });
    expect(button('Save changes').disabled).toBe(false);
    fireEvent.click(button('Save changes'));
    await screen.findByText('Saved the name "Updated first".');

    expect(backend.scrambles).toHaveLength(2);
    expect(backend.scrambles.find((entry) => entry.id === 1)).toMatchObject({
      id: 1,
      name: 'Updated first',
      scramble: savedOne.scramble,
      facelets: savedOne.facelets,
    });
    expect(backend.calls.createSavedScramble).toBe(0);
    expect(backend.calls.updateSavedScramble).toBe(1);
  });

  it('restores saved scrambles after the application is reopened', async () => {
    const backend = createBackend();
    useBridge(backend.bridge);
    await showScramble();

    const generatedNotation = notation();
    const generatedFacelets = serializeCube(latestScene().getCubeState());
    fireEvent.change(screen.getByLabelText('Scramble name'), {
      target: { value: 'Persisted scramble' },
    });
    fireEvent.click(button('Save scramble'));
    await screen.findByText(/Saved "Persisted scramble" to your saved scrambles/);

    // Simulated application restart: new render, same persisted bridge data.
    cleanup();
    await showScramble();
    expect(tab('Saved scrambles (1)')).toBeTruthy();
    fireEvent.click(tab('Saved scrambles (1)'));
    await screen.findByRole('heading', { name: 'Your saved scrambles' });
    expect(savedCard('Persisted scramble')).toBeTruthy();
    fireEvent.click(within(savedCard('Persisted scramble')).getByRole('button', { name: 'Open' }));
    await screen.findByText('Opened saved scramble "Persisted scramble".');
    expect(serializeCube(latestScene().getCubeState())).toBe(generatedFacelets);
    expect(notation()).toBe(generatedNotation);
    expect(status()).toBe('Original saved scramble — no manual moves yet.');
    expect(screen.getByText(/1 of 12 saved scrambles used/)).toBeTruthy();
  });
});
