import { useEffect, useState } from 'react';

import type { CubeState, Move } from '../../../engine';
import { generateScramble } from '../../../scramble';
import { canUseRegisteredFeatures, type AccountAccess } from '../../../shared/access';
import {
  SCRAMBLE_LIBRARY_LIMIT,
  SCRAMBLE_NAME_MAX_LENGTH,
  normaliseScrambleName,
  type SavedScramble,
} from '../../../shared/scrambles';
import { CubePanel } from '../components/cube/CubePanel';
import { SolutionPanel } from '../components/cube/SolutionPanel';
import { DesignLibrary } from '../components/design/DesignLibrary';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { useCubeSolver } from '../features/cube/useCubeSolver';
import {
  createSavedScramble,
  deleteSavedScramble,
  listSavedScrambles,
  updateSavedScramble,
} from '../features/scramble/scrambleApi';
import {
  appendScrambleMove,
  createScrambleSession,
  isScrambleModified,
  isScrambleSolved,
  openSavedScramble,
  resetScrambleSession,
  updateScrambleState,
  type ScrambleSession,
} from '../features/scramble/scrambleSession';
import { getRoute } from '../navigation/routes';

interface ScramblePageProps {
  access: AccountAccess | null;
}

type ScrambleView = 'scramble' | 'saved';

type ScrambleDialog =
  | { kind: 'none' }
  | { kind: 'reset' }
  | { kind: 'rename'; scramble: SavedScramble }
  | { kind: 'delete'; scramble: SavedScramble };

interface ScrambleMessage {
  tone: 'info' | 'success' | 'error';
  text: string;
}

/**
 * Random Scramble: generates a fresh random scramble on demand in the shared
 * interactive cube, with view rotation, manual/keyboard turns, the Phase 4
 * solver, reset to the exact original scramble, and explicitly saved scrambles
 * for registered sessions.
 */
export function ScramblePage({ access }: ScramblePageProps) {
  const registered = access !== null && canUseRegisteredFeatures(access);

  const [view, setView] = useState<ScrambleView>('scramble');
  const [session, setSession] = useState<ScrambleSession>(() =>
    createScrambleSession(generateScramble()),
  );
  // Remounts the shared cube after a reset, open or new scramble so its
  // last-move status matches the fresh original state.
  const [cubeKey, setCubeKey] = useState(0);
  const [saveName, setSaveName] = useState('');
  const [savedScrambles, setSavedScrambles] = useState<SavedScramble[]>([]);
  const [libraryLimit, setLibraryLimit] = useState(SCRAMBLE_LIBRARY_LIMIT);
  const [loadedFor, setLoadedFor] = useState<AccountAccess | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [message, setMessage] = useState<ScrambleMessage | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<ScrambleDialog>({ kind: 'none' });
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const solver = useCubeSolver();

  // Load saved scrambles for registered sessions. The page waits for the load
  // tied to the current access level before showing saved counts or entries.
  useEffect(() => {
    if (!registered) {
      setSavedScrambles([]);
      setStorageWarning(null);
      setLoadedFor(access);
      return;
    }
    let cancelled = false;
    setSavedScrambles([]);
    void listSavedScrambles().then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setSavedScrambles(result.value.scrambles);
        setLibraryLimit(result.value.limit);
      } else {
        setStorageWarning(result.error.message);
      }
      setLoadedFor(access);
    });
    return () => {
      cancelled = true;
    };
  }, [registered, access]);

  async function refreshLibrary(): Promise<void> {
    const result = await listSavedScrambles();
    if (result.ok) {
      setSavedScrambles(result.value.scrambles);
      setLibraryLimit(result.value.limit);
    } else {
      setStorageWarning(result.error.message);
    }
  }

  // ---------- Scramble session ----------

  function handleGenerate(): void {
    if (saving) {
      return;
    }
    const previousSavedName = session.savedId !== null ? session.savedName : null;
    solver.reset();
    setSession(createScrambleSession(generateScramble()));
    setCubeKey((current) => current + 1);
    setSaveName('');
    setMessage({
      tone: 'info',
      text: previousSavedName
        ? `Generated a new scramble. The saved scramble "${previousSavedName}" was not changed.`
        : 'Generated a new scramble. The previous unsaved scramble was replaced.',
    });
    setView('scramble');
  }

  function handleCubeChange(next: CubeState, move: Move | null): void {
    if (move === null) {
      if (solver.solving || solver.solution || solver.notice) {
        solver.reset();
      }
      setSession((current) => updateScrambleState(current, next));
      return;
    }
    if (solver.solving || solver.solution) {
      solver.clear('The cube changed. Solve again for a new solution.');
    } else if (solver.notice) {
      solver.clear();
    }
    setMessage(null);
    setSession((current) => appendScrambleMove(current, next, move));
  }

  function handleSolve(): void {
    if (solver.solving) {
      return;
    }
    void solver.solve(session.current);
  }

  function handleResetRequest(): void {
    if (!isScrambleModified(session)) {
      return;
    }
    setDialog({ kind: 'reset' });
  }

  function handleResetConfirm(): void {
    solver.reset();
    setSession((current) => resetScrambleSession(current));
    setCubeKey((current) => current + 1);
    setDialog({ kind: 'none' });
    setMessage({
      tone: 'info',
      text: 'Restored the original scramble. No new scramble was generated.',
    });
  }

  function handleOpenSaved(entry: SavedScramble): void {
    solver.reset();
    setSession(openSavedScramble(entry));
    setCubeKey((current) => current + 1);
    setSaveName(entry.name);
    setView('scramble');
    setMessage({ tone: 'info', text: `Opened saved scramble "${entry.name}".` });
  }

  // ---------- Saving ----------

  async function handleSave(): Promise<void> {
    if (!registered || saving) {
      return;
    }
    const name = normaliseScrambleName(saveName);
    if (!name) {
      setMessage({ tone: 'error', text: 'Give the scramble a name before saving it.' });
      return;
    }
    const wasNew = session.savedId === null;
    if (wasNew && savedScrambles.length >= libraryLimit) {
      setMessage({
        tone: 'error',
        text: `The saved scramble library is full (${savedScrambles.length} of ${libraryLimit}). Delete a saved scramble before saving a new one.`,
      });
      return;
    }

    setSaving(true);
    setMessage(null);
    const result = wasNew
      ? await createSavedScramble({
          name,
          facelets: session.originalFacelets,
          scramble: session.notation,
        })
      : await updateSavedScramble(session.savedId as number, { name });
    setSaving(false);

    if (!result.ok) {
      setMessage({ tone: 'error', text: result.error.message });
      if (result.error.code === 'NOT_FOUND') {
        setSession((current) => ({ ...current, savedId: null, savedName: null }));
        await refreshLibrary();
      }
      return;
    }

    const saved = result.value;
    setSaveName(saved.name);
    setSession((current) => ({ ...current, savedId: saved.id, savedName: saved.name }));
    setSavedScrambles((current) => [saved, ...current.filter((entry) => entry.id !== saved.id)]);
    setMessage({
      tone: 'success',
      text: wasNew
        ? `Saved "${saved.name}" to your saved scrambles. Its original cube configuration is kept.`
        : `Saved the name "${saved.name}".`,
    });
  }

  function handleSaveNameChange(value: string): void {
    setMessage(null);
    setSaveName(value.slice(0, SCRAMBLE_NAME_MAX_LENGTH));
  }

  // ---------- Saved library management ----------

  function openRenameDialog(entry: SavedScramble): void {
    setRenameValue(entry.name);
    setRenameError(null);
    setDialog({ kind: 'rename', scramble: entry });
  }

  async function handleRenameConfirm(): Promise<void> {
    if (dialog.kind !== 'rename') {
      return;
    }
    const name = normaliseScrambleName(renameValue);
    if (!name) {
      setRenameError('Scramble name is required.');
      return;
    }
    if (name.length > SCRAMBLE_NAME_MAX_LENGTH) {
      setRenameError(`Scramble name must be ${SCRAMBLE_NAME_MAX_LENGTH} characters or fewer.`);
      return;
    }
    const result = await updateSavedScramble(dialog.scramble.id, { name });
    if (!result.ok) {
      setRenameError(result.error.message);
      if (result.error.code === 'NOT_FOUND') {
        await refreshLibrary();
      }
      return;
    }
    const saved = result.value;
    setDialog({ kind: 'none' });
    setSavedScrambles((current) => [saved, ...current.filter((entry) => entry.id !== saved.id)]);
    if (session.savedId === saved.id) {
      setSession((current) =>
        current.savedId === saved.id ? { ...current, savedName: saved.name } : current,
      );
      setSaveName(saved.name);
    }
    setMessage({ tone: 'success', text: `Renamed saved scramble to "${saved.name}".` });
  }

  function openDeleteDialog(entry: SavedScramble): void {
    setDialog({ kind: 'delete', scramble: entry });
  }

  async function handleDeleteConfirm(): Promise<void> {
    if (dialog.kind !== 'delete') {
      return;
    }
    const target = dialog.scramble;
    const result = await deleteSavedScramble(target.id);
    setDialog({ kind: 'none' });
    if (!result.ok) {
      setMessage({ tone: 'error', text: result.error.message });
      if (result.error.code === 'NOT_FOUND') {
        await refreshLibrary();
      }
      return;
    }
    setSavedScrambles((current) => current.filter((entry) => entry.id !== target.id));
    if (session.savedId === target.id) {
      setSession((current) =>
        current.savedId === target.id ? { ...current, savedId: null, savedName: null } : current,
      );
      setSaveName('');
      setMessage({
        tone: 'success',
        text: `Deleted "${target.name}". The active cube remains as an unsaved copy.`,
      });
    } else {
      setMessage({ tone: 'success', text: `Deleted "${target.name}".` });
    }
  }

  // ---------- Render ----------

  const pageHeader = (
    <PageHeader
      eyebrow={getRoute('scramble').label}
      title="A fresh scramble, on demand"
      description="Let chance mix the cube. A new scramble replaces the current one unless you choose to save it."
    />
  );

  if (access === null) {
    return (
      <div className="page-stack">
        {pageHeader}
        <section className="panel design-loading" role="status">
          Checking your account access…
        </section>
      </div>
    );
  }

  if (registered && loadedFor !== access) {
    return (
      <div className="page-stack">
        {pageHeader}
        <section className="panel design-loading" role="status">
          Loading your saved scrambles…
        </section>
      </div>
    );
  }

  const modified = isScrambleModified(session);
  const solved = isScrambleSolved(session);
  const libraryFull = session.savedId === null && savedScrambles.length >= libraryLimit;
  const cleanedName = normaliseScrambleName(saveName);
  const saveDisabled =
    saving ||
    cleanedName.length === 0 ||
    libraryFull ||
    (session.savedId !== null && cleanedName === session.savedName);

  let statusText: string;
  if (modified && solved) {
    statusText = 'Solved — the cube is back to the solved state.';
  } else if (!modified) {
    statusText =
      session.savedId !== null
        ? 'Original saved scramble — no manual moves yet.'
        : 'Original generated scramble — no manual moves yet.';
  } else {
    statusText = `In progress · ${session.moves.length} ${
      session.moves.length === 1 ? 'move' : 'moves'
    }${solved ? ' · Solved' : ''}`;
  }

  return (
    <div className="page-stack">
      {pageHeader}

      {storageWarning && (
        <p className="design-warning" role="alert">
          {storageWarning}
        </p>
      )}

      {message && (
        <p
          className={`design-message design-message--${message.tone}`}
          role={message.tone === 'error' ? 'alert' : 'status'}
        >
          {message.text}
        </p>
      )}

      {registered && (
        <div className="design-viewbar">
          <div className="design-tabs" role="tablist" aria-label="Random Scramble views">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'scramble'}
              className={`design-tab${view === 'scramble' ? ' is-active' : ''}`}
              onClick={() => setView('scramble')}
            >
              Scramble
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'saved'}
              className={`design-tab${view === 'saved' ? ' is-active' : ''}`}
              onClick={() => setView('saved')}
            >
              Saved scrambles ({savedScrambles.length})
            </button>
          </div>
        </div>
      )}

      {view === 'saved' && registered ? (
        <DesignLibrary
          designs={savedScrambles}
          limit={libraryLimit}
          loading={false}
          ariaLabel="Saved scrambles"
          eyebrow="Saved scramble library"
          heading="Your saved scrambles"
          description={`${savedScrambles.length} of ${libraryLimit} saved scrambles used. Saved scrambles keep their exact original cube configuration and are never replaced by a new scramble.`}
          newLabel="Generate new scramble"
          emptyText="No saved scrambles yet. Generate a scramble, name it and choose Save scramble."
          onNewDesign={handleGenerate}
          onOpen={handleOpenSaved}
          onRename={openRenameDialog}
          onDelete={openDeleteDialog}
        />
      ) : (
        <div className="design-layout">
          <CubePanel
            key={`scramble-cube-${cubeKey}`}
            caption={
              session.savedId !== null
                ? `The saved scramble "${session.savedName ?? ''}" restored to its exact original cube configuration. Drag a face or use the keys to turn it; drag the background to rotate the view.`
                : 'The original generated scramble in the shared interactive cube. Drag a face or use the keys to turn it; drag the background to rotate the view.'
            }
            initialState={session.original}
            state={session.current}
            showResetCube={false}
            onCubeChange={handleCubeChange}
          />

          <section
            className="panel design-solve-panel scramble-panel"
            aria-label="Active random scramble"
          >
            <div>
              <p className="design-controls__label">Random scramble</p>
              <h2 className="design-solve__title">
                {session.savedId !== null ? 'Saved scramble' : 'Fresh scramble'}
              </h2>
            </div>

            <div className="scramble-notation-row">
              <span className="design-controls__label">Scramble</span>
              <span className="scramble-notation">{session.notation}</span>
            </div>

            <p className="puzzle-status" role="status">
              {statusText}
            </p>

            {!registered && (
              <p className="scramble-guest-note">
                Guest session: you can generate, solve and reset scrambles. Saving scrambles needs a
                registered account. Accounts and sign-in are not available yet.
              </p>
            )}

            <div className="design-solve__actions">
              <Button variant="primary" disabled={saving} onClick={handleGenerate}>
                Generate new scramble
              </Button>
              <Button variant="secondary" disabled={solver.solving} onClick={handleSolve}>
                {solver.solving ? 'Solving…' : 'Solve cube'}
              </Button>
              {solver.solving && (
                <Button variant="secondary" onClick={() => solver.cancel()}>
                  Cancel solving
                </Button>
              )}
              <Button variant="ghost" disabled={!modified} onClick={handleResetRequest}>
                Reset to original scramble
              </Button>
            </div>

            <SolutionPanel
              solving={solver.solving}
              solution={solver.solution}
              notice={solver.notice}
            />

            {registered && (
              <div className="scramble-save">
                <p className="design-controls__label">Save scramble</p>
                <p className="design-hint">
                  Saving keeps the original generated cube configuration, not your manual moves. The
                  save is explicit; generated scrambles are never saved automatically.{' '}
                  {savedScrambles.length} of {libraryLimit} saved scrambles used.
                </p>
                {session.savedId !== null && (
                  <p className="design-note" role="status">
                    Saved as &quot;{session.savedName}&quot;. Generating a new scramble will not
                    change it.
                  </p>
                )}
                <div className="design-field">
                  <label className="design-field__label" htmlFor="scramble-name">
                    Scramble name
                  </label>
                  <input
                    id="scramble-name"
                    className="design-field__input"
                    type="text"
                    value={saveName}
                    maxLength={SCRAMBLE_NAME_MAX_LENGTH}
                    placeholder="For example: Friday warm-up"
                    autoComplete="off"
                    onChange={(event) => handleSaveNameChange(event.target.value)}
                  />
                </div>
                {libraryFull && (
                  <p className="design-warning" role="status">
                    The saved scramble library is full ({savedScrambles.length} of {libraryLimit}).
                    Delete a saved scramble before saving a new one. No scramble was overwritten.
                  </p>
                )}
                <div className="design-solve__actions">
                  <Button
                    variant="secondary"
                    disabled={saveDisabled}
                    onClick={() => void handleSave()}
                  >
                    {saving
                      ? 'Saving…'
                      : session.savedId !== null
                        ? 'Save changes'
                        : 'Save scramble'}
                  </Button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ---------- Dialogs ---------- */}

      <Dialog
        open={dialog.kind === 'reset'}
        title="Reset to original scramble?"
        onClose={() => setDialog({ kind: 'none' })}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog({ kind: 'none' })}>
              Keep solving
            </Button>
            <Button variant="primary" onClick={handleResetConfirm}>
              Reset cube
            </Button>
          </>
        }
      >
        <p>
          This restores the exact original scramble and clears your manual moves. It does not
          generate a new scramble. Saved scrambles are not changed.
        </p>
      </Dialog>

      <Dialog
        open={dialog.kind === 'rename'}
        title="Rename saved scramble"
        onClose={() => setDialog({ kind: 'none' })}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog({ kind: 'none' })}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void handleRenameConfirm()}>
              Save name
            </Button>
          </>
        }
      >
        <div className="design-field">
          <label className="design-field__label" htmlFor="rename-scramble-input">
            New name
          </label>
          <input
            id="rename-scramble-input"
            className="design-field__input"
            type="text"
            value={renameValue}
            maxLength={SCRAMBLE_NAME_MAX_LENGTH}
            autoComplete="off"
            onChange={(event) => {
              setRenameValue(event.target.value);
              setRenameError(null);
            }}
          />
        </div>
        {renameError && (
          <p className="design-message design-message--error" role="alert">
            {renameError}
          </p>
        )}
      </Dialog>

      <Dialog
        open={dialog.kind === 'delete'}
        title={
          dialog.kind === 'delete' ? `Delete "${dialog.scramble.name}"?` : 'Delete saved scramble?'
        }
        onClose={() => setDialog({ kind: 'none' })}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog({ kind: 'none' })}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void handleDeleteConfirm()}>
              Delete scramble
            </Button>
          </>
        }
      >
        <p>
          This permanently removes the saved scramble from your saved scrambles. It cannot be
          undone. The active cube and other saved scrambles are not changed.
        </p>
      </Dialog>
    </div>
  );
}
