// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { App } from '../src/renderer/src/App';
import type { MauCubeApi } from '../src/shared/api';

const denied = {
  ok: false as const,
  error: { code: 'ACCESS_DENIED' as const, message: 'Own Design needs a registered account.' },
};

const bridge: MauCubeApi = {
  getAppInfo: async () => ({ name: 'Mau Cube', version: '0.1.0', platform: 'win32' }),
  getDatabaseStatus: async () => ({ ready: true, schemaVersion: 3 }),
  getSessionAccess: async () => 'guest',
  listDesigns: async () => ({ ok: true, value: { designs: [], limit: 12 } }),
  createDesign: async () => denied,
  updateDesign: async () => denied,
  deleteDesign: async () => denied,
  getDesignProgress: async () => denied,
  saveDesignProgress: async () => denied,
  clearDesignProgress: async () => denied,
  listPuzzleProgress: async () => denied,
  savePuzzleProgress: async () => denied,
  clearPuzzleProgress: async () => denied,
  listSavedScrambles: async () => denied,
  createSavedScramble: async () => denied,
  updateSavedScramble: async () => denied,
  deleteSavedScramble: async () => denied,
};

function setHash(hash: string): void {
  act(() => {
    window.location.hash = hash;
  });
  fireEvent(window, new HashChangeEvent('hashchange'));
}

function mainNav(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Main navigation' });
}

function headingText(): string {
  return screen.getByRole('heading', { level: 1 }).textContent ?? '';
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  Object.defineProperty(window, 'mauCube', {
    value: bridge,
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  cleanup();
  delete (window as { mauCube?: MauCubeApi }).mauCube;
});

describe('home screen', () => {
  it('renders the home hero and three balanced section cards', async () => {
    render(<App />);
    expect(headingText()).toBe('Pick up a cube.');

    const sections = screen.getByRole('region', { name: 'Primary sections' });
    const cards = within(sections).getAllByRole('link');
    expect(cards).toHaveLength(3);
    expect(cards.map((card) => card.getAttribute('href'))).toEqual([
      '#/design',
      '#/puzzles',
      '#/scramble',
    ]);
    expect(screen.getByRole('heading', { level: 2, name: 'Own Design' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Puzzles' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Random Scramble' })).toBeTruthy();
    expect(screen.getByText(/interactive cube is available on each section page/)).toBeTruthy();

    await screen.findByText('v0.1.0 · Local storage ready');
  });

  it('shows the desktop status as unavailable without the bridge', async () => {
    delete (window as { mauCube?: MauCubeApi }).mauCube;
    render(<App />);
    await screen.findByText('Desktop status unavailable');
  });
});

describe('sidebar navigation', () => {
  it('shows Home as the active route on first load', () => {
    render(<App />);
    const home = within(mainNav()).getByRole('link', { name: 'Home' });
    expect(home.getAttribute('aria-current')).toBe('page');
    expect(
      within(mainNav()).getByRole('link', { name: 'Own Design' }).getAttribute('aria-current'),
    ).toBeNull();
  });

  it('navigates through every primary section and keeps the sidebar', async () => {
    render(<App />);
    const nav = mainNav();

    fireEvent.click(within(nav).getByRole('link', { name: 'Own Design' }));
    await waitFor(() => expect(headingText()).toBe('Create a cube from your own colours'));
    expect(
      within(mainNav()).getByRole('link', { name: 'Own Design' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(
      within(mainNav()).getByRole('link', { name: 'Home' }).getAttribute('aria-current'),
    ).toBeNull();
    await screen.findByText('Registration is required for Own Design');

    fireEvent.click(within(mainNav()).getByRole('link', { name: 'Puzzles' }));
    await waitFor(() => expect(headingText()).toBe('Pick a puzzle by difficulty'));
    expect(
      within(mainNav()).getByRole('link', { name: 'Puzzles' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(screen.getByRole('button', { name: 'Easy (3)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Medium (3)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hard (3)' })).toBeTruthy();

    fireEvent.click(within(mainNav()).getByRole('link', { name: 'Random Scramble' }));
    await waitFor(() => expect(headingText()).toBe('A fresh scramble, on demand'));
    expect(
      within(mainNav()).getByRole('link', { name: 'Random Scramble' }).getAttribute('aria-current'),
    ).toBe('page');

    fireEvent.click(within(mainNav()).getByRole('link', { name: 'Home' }));
    await waitFor(() => expect(headingText()).toBe('Pick up a cube.'));
    expect(within(mainNav()).getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('navigates from a home section card', async () => {
    render(<App />);
    const sections = screen.getByRole('region', { name: 'Primary sections' });
    fireEvent.click(within(sections).getByRole('link', { name: /Puzzles/ }));
    await waitFor(() => expect(headingText()).toBe('Pick a puzzle by difficulty'));
  });

  it('offers real links between section pages', async () => {
    render(<App />);
    setHash('#/puzzles');
    await waitFor(() => expect(headingText()).toBe('Pick a puzzle by difficulty'));

    fireEvent.click(within(mainNav()).getByRole('link', { name: 'Random Scramble' }));
    await waitFor(() => expect(headingText()).toBe('A fresh scramble, on demand'));

    fireEvent.click(within(mainNav()).getByRole('link', { name: 'Puzzles' }));
    await waitFor(() => expect(headingText()).toBe('Pick a puzzle by difficulty'));

    fireEvent.click(within(mainNav()).getByRole('link', { name: 'Home' }));
    await waitFor(() => expect(headingText()).toBe('Pick up a cube.'));
  });
});

describe('admin navigation', () => {
  it('marks Admin as restricted and shows the access gate', async () => {
    render(<App />);
    const adminLink = within(mainNav()).getByRole('link', { name: /Admin/ });
    expect(adminLink.getAttribute('aria-label')).toBe('Admin — administrator only');
    expect(adminLink.getAttribute('href')).toBe('#/admin');

    fireEvent.click(adminLink);
    await waitFor(() => expect(headingText()).toBe('Administrator access'));
    expect(screen.getByText('This area needs an administrator account')).toBeTruthy();
    expect(
      within(mainNav()).getByRole('link', { name: /Admin/ }).getAttribute('aria-current'),
    ).toBe('page');
    expect(screen.queryByRole('button', { name: /Delete|Disable|Save/ })).toBeNull();
  });

  it('opens and closes the Admin information dialog', async () => {
    render(<App />);
    setHash('#/admin');
    await waitFor(() => expect(headingText()).toBe('Administrator access'));

    const dialog = document.querySelector('dialog');
    expect(dialog).toBeTruthy();
    expect(dialog?.hasAttribute('open')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'What belongs in Admin?' }));
    await waitFor(() => expect(dialog?.hasAttribute('open')).toBe(true));
    expect(screen.getByText('Planned for the Admin section')).toBeTruthy();
    expect(screen.getByText(/Disable, reactivate or delete accounts/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(dialog?.hasAttribute('open')).toBe(false));
    expect(screen.queryByText('Planned for the Admin section')).toBeNull();
  });
});

describe('interactive cube stage', () => {
  it('shows the cube panel with controls on the Random Scramble page', async () => {
    render(<App />);
    setHash('#/scramble');
    await waitFor(() => expect(headingText()).toBe('A fresh scramble, on demand'));

    const stage = screen.getByRole('region', { name: 'Interactive cube stage' });
    expect(within(stage).getByRole('group', { name: '3D cube' })).toBeTruthy();
    expect(within(stage).getByRole('button', { name: 'Reset view' })).toBeTruthy();
    expect(within(stage).queryByRole('button', { name: 'Reset cube' })).toBeNull();
    expect(within(stage).getByText(/Drag a face to turn it/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Generate new scramble' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Solve cube' })).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Reset to original scramble' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    // jsdom has no WebGL, so the panel shows a clear fallback and disables controls.
    await within(stage).findByText(/The 3D cube could not start/);
    expect(
      (within(stage).getByRole('button', { name: 'Reset view' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});

describe('unknown routes', () => {
  it('shows a not-found page with a working link back to Home', async () => {
    render(<App />);
    setHash('#/does-not-exist');
    await waitFor(() => expect(headingText()).toBe('This page does not exist'));
    expect(
      within(mainNav()).getByRole('link', { name: 'Home' }).getAttribute('aria-current'),
    ).toBeNull();

    fireEvent.click(screen.getByRole('link', { name: 'Back to Home' }));
    await waitFor(() => expect(headingText()).toBe('Pick up a cube.'));
  });
});
