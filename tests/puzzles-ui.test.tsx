// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  applyAlgorithm,
  createSolvedCube,
  deserializeCube,
  isSolved,
  serializeCube,
  type CubeState,
  type FaceLetter,
  type Move,
} from '../src/engine';
import { App } from '../src/renderer/src/App';
import { CubeScene } from '../src/renderer/src/cube3d/CubeScene';
import type { AccountAccess } from '../src/shared/access';
import type { MauCubeApi } from '../src/shared/api';
import { getPuzzle, type PuzzleProgress } from '../src/shared/puzzles';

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
  progress?: PuzzleProgress[];
}

function createBackend(options: BackendOptions = {}) {
  const access: AccountAccess = options.access ?? 'registered';
  let tick = 0;
  const now = (): string => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)).toISOString();
  const progress = new Map<string, PuzzleProgress>();
  for (const entry of options.progress ?? []) {
    progress.set(entry.puzzleId, structuredClone(entry));
  }
  const calls = { listPuzzleProgress: 0, savePuzzleProgress: 0, clearPuzzleProgress: 0 };
  const denied = {
    ok: false as const,
    error: {
      code: 'ACCESS_DENIED' as const,
      message: 'Saving puzzle progress needs a registered account.',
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

    listPuzzleProgress: async () => {
      calls.listPuzzleProgress += 1;
      if (access === 'guest') {
        return denied;
      }
      return {
        ok: true,
        value: [...progress.values()]
          .map((entry) => structuredClone(entry))
          .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
      };
    },
    savePuzzleProgress: async (draft) => {
      calls.savePuzzleProgress += 1;
      if (access === 'guest') {
        return denied;
      }
      const entry: PuzzleProgress = {
        puzzleId: draft.puzzleId,
        currentFacelets: draft.currentFacelets,
        moves: [...draft.moves],
        completed: isSolved(deserializeCube(draft.currentFacelets)),
        updatedAt: now(),
      };
      progress.set(draft.puzzleId, entry);
      return { ok: true, value: structuredClone(entry) };
    },
    clearPuzzleProgress: async (puzzleId) => {
      calls.clearPuzzleProgress += 1;
      if (access === 'guest') {
        return denied;
      }
      return { ok: true, value: { cleared: progress.delete(puzzleId) } };
    },
    listSavedScrambles: async () => denied,
    createSavedScramble: async () => denied,
    updateSavedScramble: async () => denied,
    deleteSavedScramble: async () => denied,
  };

  return { bridge, progress, calls };
}

function useBridge(bridge: MauCubeApi): void {
  Object.defineProperty(window, 'mauCube', {
    value: bridge,
    configurable: true,
    writable: true,
  });
}

async function showPuzzles(): Promise<void> {
  window.history.replaceState(null, '', '/#/puzzles');
  render(<App />);
  await waitFor(() => {
    expect(screen.queryByText('Checking your account access…')).toBeNull();
    expect(screen.queryByText('Loading your puzzle progress…')).toBeNull();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Pick a puzzle by difficulty' }),
    ).toBeTruthy();
  });
}

function puzzleCard(name: string): HTMLElement {
  const heading = screen.getByRole('heading', { level: 3, name });
  const card = heading.closest('li');
  if (!card) {
    throw new Error(`No card for ${name}`);
  }
  return card as HTMLElement;
}

function openPuzzle(name: string): void {
  const card = puzzleCard(name);
  fireEvent.click(within(card).getByRole('button'));
}

function button(name: string | RegExp): HTMLButtonElement {
  return screen.getByRole('button', { name }) as HTMLButtonElement;
}

function exactMove(id: string, move: Move): string {
  const puzzle = getPuzzle(id);
  if (!puzzle) {
    throw new Error(`Missing puzzle ${id}`);
  }
  return serializeCube(applyAlgorithm(deserializeCube(puzzle.facelets), move));
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  const instances = (CubeScene as unknown as { instances: SceneLike[] }).instances;
  instances.length = 0;
});

afterEach(() => {
  cleanup();
  delete (window as { mauCube?: MauCubeApi }).mauCube;
});

describe('puzzle catalogue', () => {
  it('loads predefined puzzles grouped by difficulty with previews and filtering', async () => {
    const backend = createBackend({ access: 'guest' });
    useBridge(backend.bridge);
    await showPuzzles();

    expect(screen.getByRole('heading', { level: 2, name: 'Easy puzzles' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Medium puzzles' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Hard puzzles' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(9);
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      'First Turn',
      'Right Trigger',
      'Four Move Trigger',
      'Three Face Start',
      'Middle Mix',
      'Corner Turn',
      'Edge Tangle',
      'Mixed Shuffle',
      'Full Mix',
    ]);

    // Every card has the puzzle name, difficulty indicator and a small cube preview.
    expect(document.querySelectorAll('.puzzle-card .design-mini-net')).toHaveLength(9);
    expect(document.querySelectorAll('.puzzle-card .design-mini-net__sticker')).toHaveLength(
      9 * 54,
    );
    expect(within(puzzleCard('First Turn')).getByText('Easy')).toBeTruthy();
    expect(within(puzzleCard('Middle Mix')).getByText('Medium')).toBeTruthy();
    expect(within(puzzleCard('Edge Tangle')).getByText('Hard')).toBeTruthy();
    expect(within(puzzleCard('First Turn')).getByText(/Scramble:/)).toBeTruthy();
    expect(screen.getByText(/Playing as a guest/)).toBeTruthy();
    expect(backend.calls.listPuzzleProgress).toBe(0);

    // Difficulty filtering shows only the chosen category.
    fireEvent.click(button('Medium (3)'));
    expect(button('Medium (3)').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('heading', { level: 2, name: 'Easy puzzles' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Medium puzzles' })).toBeTruthy();
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Three Face Start', 'Middle Mix', 'Corner Turn']);

    fireEvent.click(button('Hard (3)'));
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Edge Tangle', 'Mixed Shuffle', 'Full Mix']);

    fireEvent.click(button('All (9)'));
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(9);
  });

  it('shows saved progress on cards for registered sessions', async () => {
    const backend = createBackend({
      progress: [
        {
          puzzleId: 'easy-right-trigger',
          currentFacelets: exactMove('easy-right-trigger', 'U'),
          moves: ['U'],
          completed: false,
          updatedAt: '2026-01-02T10:30:00.000Z',
        },
        {
          puzzleId: 'easy-first-turn',
          currentFacelets: serializeCube(createSolvedCube()),
          moves: ["R'"],
          completed: true,
          updatedAt: '2026-01-02T11:00:00.000Z',
        },
      ],
    });
    useBridge(backend.bridge);
    await showPuzzles();

    const inProgress = puzzleCard('Right Trigger');
    expect(within(inProgress).getByRole('button', { name: 'Resume puzzle' })).toBeTruthy();
    expect(within(inProgress).getByText(/In progress · 1 move/)).toBeTruthy();

    const completed = puzzleCard('First Turn');
    expect(within(completed).getByRole('button', { name: 'Open puzzle' })).toBeTruthy();
    expect(within(completed).getByText(/^Completed/)).toBeTruthy();
    expect(backend.calls.listPuzzleProgress).toBe(1);
  });
});

describe('starting and playing a puzzle', () => {
  it('loads the exact original configuration, allows manual moves and keeps the definition fixed', async () => {
    const backend = createBackend();
    useBridge(backend.bridge);
    await showPuzzles();

    openPuzzle('First Turn');
    await screen.findByRole('heading', { level: 1, name: 'First Turn' });
    const puzzle = getPuzzle('easy-first-turn')!;
    const scene = latestScene();

    expect(scene.options.allowFaceTurns).not.toBe(false);
    expect(serializeCube(scene.getCubeState())).toBe(puzzle.facelets);
    const stage = screen.getByRole('region', { name: 'Interactive cube stage' });
    expect(within(stage).getByRole('button', { name: 'Reset view' })).toBeTruthy();
    expect(within(stage).queryByRole('button', { name: 'Reset cube' })).toBeNull();
    expect(button('Reset to original puzzle').hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Original puzzle — no moves yet.')).toBeTruthy();
    expect(screen.getByText('Scramble')).toBeTruthy();

    // A manual turn updates the shared cube, history, completion and saved progress.
    act(() => {
      scene.enqueueMove("R'");
    });
    await waitFor(() =>
      expect(serializeCube(scene.getCubeState())).toBe(serializeCube(createSolvedCube())),
    );
    expect(screen.getByText('Completed — the cube is solved.')).toBeTruthy();
    expect(
      screen.getByText('Puzzle completed! The cube is back to the solved state.'),
    ).toBeTruthy();
    expect(document.querySelector('.puzzle-history__notation')?.textContent).toBe("R'");
    await waitFor(() => expect(backend.progress.get('easy-first-turn')?.completed).toBe(true));
    expect(backend.progress.get('easy-first-turn')?.moves).toEqual(["R'"]);

    // The catalogue definition never changes.
    expect(getPuzzle('easy-first-turn')?.facelets).toBe(puzzle.facelets);
    expect(getPuzzle('easy-first-turn')?.scramble).toBe('R');
  });

  it('uses the Phase 4 solver, shows notation and clears a stale solution after manual turns', async () => {
    const backend = createBackend();
    useBridge(backend.bridge);
    await showPuzzles();
    openPuzzle('First Turn');
    await screen.findByRole('heading', { level: 1, name: 'First Turn' });
    const puzzle = getPuzzle('easy-first-turn')!;
    const original = deserializeCube(puzzle.facelets);
    const scene = latestScene();

    fireEvent.click(button('Solve cube'));
    await screen.findByText('Solution ready', {}, { timeout: 30000 });
    const notation = document.querySelector('.design-solution__notation')?.textContent ?? '';
    expect(notation.length).toBeGreaterThan(0);
    expect(screen.getByText(/1 move/)).toBeTruthy();
    expect(isSolved(applyAlgorithm(original, notation))).toBe(true);
    // Calculating a solution does not change the original puzzle.
    expect(serializeCube(scene.getCubeState())).toBe(puzzle.facelets);
    expect(getPuzzle('easy-first-turn')?.facelets).toBe(puzzle.facelets);

    act(() => {
      scene.enqueueMove("R'");
    });
    await waitFor(() => expect(screen.queryByText('Solution ready')).toBeNull());
    expect(screen.getByText('The cube changed. Solve again for a new solution.')).toBeTruthy();
    expect(serializeCube(scene.getCubeState())).toBe(serializeCube(createSolvedCube()));
  }, 30000);

  it('warns before resetting and restores the exact original puzzle', async () => {
    const backend = createBackend();
    useBridge(backend.bridge);
    await showPuzzles();
    openPuzzle('Right Trigger');
    await screen.findByRole('heading', { level: 1, name: 'Right Trigger' });
    const puzzle = getPuzzle('easy-right-trigger')!;
    const scene = latestScene();

    act(() => {
      scene.enqueueMove('U');
    });
    await waitFor(() => expect(backend.progress.get('easy-right-trigger')?.moves).toEqual(['U']));
    expect(screen.getByText('In progress · 1 move')).toBeTruthy();
    expect(button('Reset to original puzzle').hasAttribute('disabled')).toBe(false);

    // Keep solving closes the warning without resetting.
    fireEvent.click(button('Reset to original puzzle'));
    await screen.findByText(/This restores the original scramble exactly/);
    expect(document.querySelector('.dialog__body')?.textContent ?? '').toContain(
      'clears your move history and saved progress for this puzzle',
    );
    fireEvent.click(button('Keep solving'));
    await waitFor(() =>
      expect(screen.queryByText(/This restores the original scramble exactly/)).toBeNull(),
    );
    expect(document.querySelector('.puzzle-history__notation')?.textContent).toBe('U');

    fireEvent.click(button('Reset to original puzzle'));
    await screen.findByText(/This restores the original scramble exactly/);
    fireEvent.click(button('Reset and discard progress'));
    await waitFor(() => expect(serializeCube(scene.getCubeState())).toBe(puzzle.facelets));
    expect(
      screen.getByText('Restored the original puzzle and cleared your saved progress.'),
    ).toBeTruthy();
    expect(screen.getByText('Original puzzle — no moves yet.')).toBeTruthy();
    expect(document.querySelector('.puzzle-history__notation')).toBeNull();
    expect(backend.progress.has('easy-right-trigger')).toBe(false);
    expect(button('Reset to original puzzle').hasAttribute('disabled')).toBe(true);
    expect(backend.calls.clearPuzzleProgress).toBeGreaterThan(0);
  });
});

describe('leaving unfinished puzzles', () => {
  it('offers discard and save choices, saves progress, resumes it and restores after a restart', async () => {
    const backend = createBackend();
    useBridge(backend.bridge);
    await showPuzzles();
    openPuzzle('Right Trigger');
    await screen.findByRole('heading', { level: 1, name: 'Right Trigger' });
    const puzzle = getPuzzle('easy-right-trigger')!;
    const scene = latestScene();
    const movedFacelets = exactMove('easy-right-trigger', 'U');

    act(() => {
      scene.enqueueMove('U');
    });
    await waitFor(() => expect(backend.progress.get('easy-right-trigger')?.moves).toEqual(['U']));

    fireEvent.click(button('Leave puzzle'));
    await screen.findByText('Leave "Right Trigger"?');
    const dialogText = document.querySelector('.dialog__body')?.textContent ?? '';
    expect(dialogText).toContain(
      'Discard progress discards the moves in this session and clears your saved progress.',
    );
    expect(dialogText).toContain(
      'Save progress keeps the exact current cube state and move history so you can resume later.',
    );
    expect(button('Discard progress and leave')).toBeTruthy();
    expect(button('Save progress and leave')).toBeTruthy();

    fireEvent.click(button('Save progress and leave'));
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 1, name: 'Pick a puzzle by difficulty' }),
      ).toBeTruthy(),
    );
    const card = puzzleCard('Right Trigger');
    expect(within(card).getByRole('button', { name: 'Resume puzzle' })).toBeTruthy();
    expect(within(card).getByText(/In progress · 1 move/)).toBeTruthy();
    expect(backend.progress.get('easy-right-trigger')).toMatchObject({
      puzzleId: 'easy-right-trigger',
      currentFacelets: movedFacelets,
      moves: ['U'],
      completed: false,
    });

    // Reopening the same puzzle resumes the exact state and move history.
    openPuzzle('Right Trigger');
    await screen.findByRole('heading', { level: 1, name: 'Right Trigger' });
    await waitFor(() => expect(serializeCube(latestScene().getCubeState())).toBe(movedFacelets));
    expect(screen.getByText('Restored your saved progress.')).toBeTruthy();
    expect(document.querySelector('.puzzle-history__notation')?.textContent).toBe('U');

    // Simulated application restart: fresh render with the same persisted bridge data.
    cleanup();
    await showPuzzles();
    expect(
      within(puzzleCard('Right Trigger')).getByRole('button', { name: 'Resume puzzle' }),
    ).toBeTruthy();
    openPuzzle('Right Trigger');
    await screen.findByRole('heading', { level: 1, name: 'Right Trigger' });
    await waitFor(() => expect(serializeCube(latestScene().getCubeState())).toBe(movedFacelets));
    expect(document.querySelector('.puzzle-history__notation')?.textContent).toBe('U');
    expect(getPuzzle('easy-right-trigger')?.facelets).toBe(puzzle.facelets);
    expect(puzzle.facelets).toBe('UUUUUUFFLBRRBRRURRRRUFFUFFFDDRDDDDDDFFDLLLLLLBLLBBBBBB');
  });

  it('discards progress and opens the puzzle from its original scramble again', async () => {
    const backend = createBackend();
    useBridge(backend.bridge);
    await showPuzzles();
    openPuzzle('Right Trigger');
    await screen.findByRole('heading', { level: 1, name: 'Right Trigger' });
    const puzzle = getPuzzle('easy-right-trigger')!;
    const scene = latestScene();

    act(() => {
      scene.enqueueMove('U');
    });
    await waitFor(() => expect(backend.progress.get('easy-right-trigger')?.moves).toEqual(['U']));

    fireEvent.click(button('Leave puzzle'));
    await screen.findByText('Leave "Right Trigger"?');
    fireEvent.click(button('Discard progress and leave'));
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 1, name: 'Pick a puzzle by difficulty' }),
      ).toBeTruthy(),
    );
    await waitFor(() => expect(backend.progress.has('easy-right-trigger')).toBe(false));
    expect(
      within(puzzleCard('Right Trigger')).getByRole('button', { name: 'Start puzzle' }),
    ).toBeTruthy();
    expect(within(puzzleCard('Right Trigger')).queryByText(/In progress/)).toBeNull();

    openPuzzle('Right Trigger');
    await screen.findByRole('heading', { level: 1, name: 'Right Trigger' });
    expect(serializeCube(latestScene().getCubeState())).toBe(puzzle.facelets);
    expect(document.querySelector('.puzzle-history__notation')).toBeNull();
    expect(screen.queryByText('Restored your saved progress.')).toBeNull();
    expect(screen.getByText('Original puzzle — no moves yet.')).toBeTruthy();
  });
});

describe('guest puzzle access', () => {
  it('lets guests play, solve and reset but not save or resume progress', async () => {
    const backend = createBackend({ access: 'guest' });
    useBridge(backend.bridge);
    await showPuzzles();
    openPuzzle('Right Trigger');
    await screen.findByRole('heading', { level: 1, name: 'Right Trigger' });
    const puzzle = getPuzzle('easy-right-trigger')!;
    const scene = latestScene();

    expect(screen.getByText(/Guest session: puzzle progress is not saved/)).toBeTruthy();
    fireEvent.click(button('Solve cube'));
    await screen.findByText('Solution ready', {}, { timeout: 30000 });
    const notation = document.querySelector('.design-solution__notation')?.textContent ?? '';
    expect(notation.length).toBeGreaterThan(0);
    expect(isSolved(applyAlgorithm(deserializeCube(puzzle.facelets), notation))).toBe(true);

    // Manual moves and reset work for guests.
    act(() => {
      scene.enqueueMove('U');
    });
    expect(screen.getByText('In progress · 1 move')).toBeTruthy();
    fireEvent.click(button('Reset to original puzzle'));
    await screen.findByText(/This restores the original scramble exactly/);
    fireEvent.click(button('Reset and discard progress'));
    await waitFor(() => expect(serializeCube(scene.getCubeState())).toBe(puzzle.facelets));
    expect(screen.getByText('Restored the original puzzle.')).toBeTruthy();

    // Leaving an unfinished guest puzzle ends the temporary session without a save option.
    act(() => {
      scene.enqueueMove('U');
    });
    fireEvent.click(button('Leave puzzle'));
    await screen.findByText('Leave "Right Trigger"?');
    const dialogText = document.querySelector('.dialog__body')?.textContent ?? '';
    expect(dialogText).toContain(
      'Guest sessions are temporary, so puzzle progress cannot be saved.',
    );
    expect(screen.queryByRole('button', { name: 'Save progress and leave' })).toBeNull();
    fireEvent.click(button('Discard progress and leave'));
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 1, name: 'Pick a puzzle by difficulty' }),
      ).toBeTruthy(),
    );
    expect(backend.calls.listPuzzleProgress).toBe(0);
    expect(backend.calls.savePuzzleProgress).toBe(0);
    expect(backend.calls.clearPuzzleProgress).toBe(0);
    expect(backend.progress.size).toBe(0);
  }, 30000);
});

describe('navigation guard', () => {
  it('asks before leaving an unfinished puzzle through the sidebar and can cancel or discard', async () => {
    const backend = createBackend();
    useBridge(backend.bridge);
    await showPuzzles();
    openPuzzle('Right Trigger');
    await screen.findByRole('heading', { level: 1, name: 'Right Trigger' });
    const scene = latestScene();

    act(() => {
      scene.enqueueMove('U');
    });
    await waitFor(() => expect(backend.progress.get('easy-right-trigger')?.moves).toEqual(['U']));

    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    fireEvent.click(within(nav).getByRole('link', { name: 'Home' }));
    await screen.findByText('Leave "Right Trigger"?');
    expect(screen.getByRole('heading', { level: 1, name: 'Right Trigger' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1, name: 'Pick up a cube.' })).toBeNull();

    // Cancel keeps the puzzle and its progress.
    fireEvent.click(button('Keep solving'));
    await waitFor(() => expect(screen.queryByText('Leave "Right Trigger"?')).toBeNull());
    expect(screen.getByRole('heading', { level: 1, name: 'Right Trigger' })).toBeTruthy();
    expect(backend.progress.get('easy-right-trigger')?.moves).toEqual(['U']);

    // Leaving again and discarding clears progress and navigates.
    fireEvent.click(within(nav).getByRole('link', { name: 'Home' }));
    await screen.findByText('Leave "Right Trigger"?');
    fireEvent.click(button('Discard progress and leave'));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: 'Pick up a cube.' })).toBeTruthy(),
    );
    expect(window.location.hash).toBe('#/');
    expect(backend.progress.has('easy-right-trigger')).toBe(false);
  });
});
