import { useEffect, useRef, useState } from 'react';

import type { CubeState, FaceLetter, Move } from '../../../engine';
import { solveCubeAsync, type SolveResult } from '../../../solver';
import { canUseRegisteredFeatures, type AccountAccess } from '../../../shared/access';
import {
  DESIGN_LIBRARY_LIMIT,
  DESIGN_NAME_MAX_LENGTH,
  normaliseDesignName,
  type DesignDraft,
  type SavedDesign,
} from '../../../shared/designs';
import { CubePanel } from '../components/cube/CubePanel';
import { ColourPalette } from '../components/design/ColourPalette';
import { DesignLibrary } from '../components/design/DesignLibrary';
import { DesignStatusPanel, type DesignMessage } from '../components/design/DesignStatusPanel';
import { FaceEditor } from '../components/design/FaceEditor';
import { NetEditor } from '../components/design/NetEditor';
import { Icon } from '../components/icons/Icon';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import {
  clearDesignProgress,
  createDesign,
  deleteDesign,
  getDesignProgress,
  listDesigns,
  saveDesignProgress,
  updateDesign,
} from '../features/design/designApi';
import {
  assignSticker,
  clearFaceStickers,
  createBlankDraft,
  draftFromSavedDesign,
  fillWithSolvedColours,
  hasDraftWork,
} from '../features/design/designDraft';
import {
  createSolveSession,
  hasSessionMoves,
  resetSession,
  resolveSessionEdit,
  updateSessionState,
  type EditWhileSolvingChoice,
  type SolveSession,
} from '../features/design/designSession';
import { validateDraft } from '../features/design/designValidation';
import { getRoute, hashForRoute } from '../navigation/routes';

interface DesignPageProps {
  access: AccountAccess | null;
}

type DesignView = 'editor' | 'library' | 'solve';

type DesignDialog =
  | { kind: 'none' }
  | { kind: 'discard' }
  | { kind: 'delete'; design: SavedDesign }
  | { kind: 'rename'; design: SavedDesign }
  | { kind: 'edit-while-solving' };

function GuestGate() {
  return (
    <section className="panel design-gate" aria-labelledby="design-gate-title">
      <span className="design-gate__icon" aria-hidden="true">
        <Icon name="lock" size={22} />
      </span>
      <span className="badge">Registered account required</span>
      <h2 id="design-gate-title" className="panel__title">
        Registration is required for Own Design
      </h2>
      <p className="panel__text">
        Own Design lets registered users build custom cubes, keep unfinished work automatically and
        save up to {DESIGN_LIBRARY_LIMIT} named designs. You are using the app as a guest, so the
        design editor, saved designs and progress saving are not available.
      </p>
      <p className="panel__text">
        Accounts and sign-in arrive in Phase 7. You can still use the interactive cube on the other
        section pages.
      </p>
      <div className="panel__actions">
        <Button href={hashForRoute('home')} variant="primary" icon="home">
          Back to Home
        </Button>
      </div>
    </section>
  );
}

/**
 * Own Design: two sticker entry methods, live 3D preview, Phase 4 validation,
 * saved-design library, automatic draft persistence and the shared interactive
 * cube with Kociemba solving.
 */
export function DesignPage({ access }: DesignPageProps) {
  const registered = access !== null && canUseRegisteredFeatures(access);

  const [draft, setDraft] = useState<DesignDraft>(createBlankDraft);
  const [view, setView] = useState<DesignView>('editor');
  const [library, setLibrary] = useState<SavedDesign[]>([]);
  const [libraryLimit, setLibraryLimit] = useState<number>(DESIGN_LIBRARY_LIMIT);
  // Start in the loading state so the editor never flashes before saved designs
  // and unfinished progress have loaded (which could overwrite early edits).
  const [loading, setLoading] = useState(true);
  const [progressReady, setProgressReady] = useState(false);
  const [progressNote, setProgressNote] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [message, setMessage] = useState<DesignMessage | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<DesignDialog>({ kind: 'none' });
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);

  const [session, setSession] = useState<SolveSession | null>(null);
  const [solution, setSolution] = useState<SolveResult | null>(null);
  const [solveNotice, setSolveNotice] = useState<string | null>(null);
  const [solving, setSolving] = useState(false);
  const solveTokenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Initial load for registered sessions: library and unfinished draft.
  useEffect(() => {
    if (!registered) {
      setLoading(true);
      setProgressReady(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setProgressReady(false);
    void Promise.all([listDesigns(), getDesignProgress()]).then(
      ([libraryResult, progressResult]) => {
        if (cancelled) {
          return;
        }
        if (libraryResult.ok) {
          setLibrary(libraryResult.value.designs);
          setLibraryLimit(libraryResult.value.limit);
        } else {
          setStorageWarning(libraryResult.error.message);
        }
        if (progressResult.ok) {
          if (progressResult.value && hasDraftWork(progressResult.value)) {
            setDraft(progressResult.value);
            setProgressNote('Restored your unfinished design.');
          }
        } else {
          setStorageWarning(progressResult.error.message);
        }
        setLoading(false);
        setProgressReady(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [registered]);

  // Automatic progress persistence: every draft change replaces older progress.
  useEffect(() => {
    if (!registered || !progressReady || !hasDraftWork(draft)) {
      return;
    }
    let ignored = false;
    void saveDesignProgress(draft).then((result) => {
      if (ignored) {
        return;
      }
      if (!result.ok) {
        setStorageWarning(result.error.message);
      }
    });
    return () => {
      ignored = true;
    };
  }, [registered, progressReady, draft]);

  if (access === null) {
    return (
      <div className="page-stack">
        <PageHeader
          eyebrow={getRoute('design').label}
          title="Create a cube from your own colours"
          description="Set each sticker yourself, check that the cube is physically possible, then solve it in the shared cube."
        />
        <section className="panel design-loading" role="status">
          Checking your account access…
        </section>
      </div>
    );
  }

  if (!registered) {
    return (
      <div className="page-stack">
        <PageHeader
          eyebrow={getRoute('design').label}
          title="Create a cube from your own colours"
          description="Set each sticker yourself, check that the cube is physically possible, then solve it in the shared cube."
        />
        <GuestGate />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page-stack">
        <PageHeader
          eyebrow={getRoute('design').label}
          title="Create a cube from your own colours"
          description="Set each sticker yourself, check that the cube is physically possible, then solve it in the shared cube."
        />
        <section className="panel design-loading" role="status">
          Loading your designs…
        </section>
      </div>
    );
  }

  const validation = validateDraft(draft);
  const highlightStickers = new Set(
    validation.status === 'invalid' ? validation.highlightStickers : [],
  );
  const editingSaved = draft.designId !== null;

  // ---------- Draft editing ----------

  function updateDraft(updater: (current: DesignDraft) => DesignDraft): void {
    setMessage(null);
    setProgressNote(null);
    setDraft(updater);
  }

  function handleAssign(index: number): void {
    setMessage(null);
    setProgressNote(null);
    setDraft((current) => assignSticker(current, index, current.selectedColour));
  }

  function handleSelectColour(colour: FaceLetter): void {
    updateDraft((current) =>
      current.selectedColour === colour ? current : { ...current, selectedColour: colour },
    );
  }

  function handleSelectFace(face: FaceLetter): void {
    updateDraft((current) =>
      current.activeFace === face ? current : { ...current, activeFace: face },
    );
  }

  function handleEntryMode(mode: DesignDraft['entryMode']): void {
    updateDraft((current) =>
      current.entryMode === mode ? current : { ...current, entryMode: mode },
    );
  }

  function handleClearFace(face: FaceLetter): void {
    updateDraft((current) => clearFaceStickers(current, face));
  }

  function handleFillSolved(): void {
    updateDraft(fillWithSolvedColours);
  }

  function handleNameChange(name: string): void {
    setMessage(null);
    setProgressNote(null);
    setDraft((current) => ({ ...current, name: name.slice(0, DESIGN_NAME_MAX_LENGTH) }));
  }

  // ---------- Library ----------

  async function refreshLibrary(): Promise<void> {
    const result = await listDesigns();
    if (result.ok) {
      setLibrary(result.value.designs);
      setLibraryLimit(result.value.limit);
    } else {
      setStorageWarning(result.error.message);
    }
  }

  async function handleSave(): Promise<void> {
    if (saving) {
      return;
    }
    const currentValidation = validateDraft(draft);
    if (currentValidation.status !== 'valid') {
      setMessage({
        tone: 'error',
        text: 'Finish the design and make it a valid cube before saving it.',
      });
      return;
    }
    const name = normaliseDesignName(draft.name);
    if (!name) {
      setMessage({ tone: 'error', text: 'Give the design a name before saving it.' });
      return;
    }
    if (draft.designId === null && library.length >= libraryLimit) {
      setMessage({
        tone: 'error',
        text: `The saved design library is full (${library.length} of ${libraryLimit}). Delete a saved design before saving a new one.`,
      });
      return;
    }

    const wasNew = draft.designId === null;
    setSaving(true);
    setMessage(null);
    const result = wasNew
      ? await createDesign({ name, facelets: currentValidation.facelets })
      : await updateDesign(draft.designId as number, {
          name,
          facelets: currentValidation.facelets,
        });
    setSaving(false);

    if (!result.ok) {
      setMessage({ tone: 'error', text: result.error.message });
      if (result.error.code === 'NOT_FOUND' || result.error.code === 'LIBRARY_FULL') {
        await refreshLibrary();
      }
      return;
    }

    const saved = result.value;
    setDraft((current) => ({ ...current, designId: saved.id, name: saved.name }));
    setMessage({
      tone: 'success',
      text: wasNew ? `Saved "${saved.name}" to your library.` : `Saved changes to "${saved.name}".`,
    });
    await refreshLibrary();
  }

  function handleOpenDesign(design: SavedDesign): void {
    setDraft((current) => draftFromSavedDesign(design, current));
    setView('editor');
    setProgressNote(null);
    setMessage({
      tone: 'info',
      text: `Opened "${design.name}". Saving changes will update this design.`,
    });
  }

  function handleNewDesign(): void {
    setDraft(createBlankDraft());
    setView('editor');
    setProgressNote(null);
    setMessage({ tone: 'info', text: 'Started a new blank design.' });
  }

  function openRenameDialog(design: SavedDesign): void {
    setRenameValue(design.name);
    setRenameError(null);
    setDialog({ kind: 'rename', design });
  }

  async function handleRenameConfirm(): Promise<void> {
    if (dialog.kind !== 'rename') {
      return;
    }
    const name = normaliseDesignName(renameValue);
    if (!name) {
      setRenameError('Design name is required.');
      return;
    }
    if (name.length > DESIGN_NAME_MAX_LENGTH) {
      setRenameError(`Design name must be ${DESIGN_NAME_MAX_LENGTH} characters or fewer.`);
      return;
    }
    const result = await updateDesign(dialog.design.id, { name });
    if (!result.ok) {
      setRenameError(result.error.message);
      return;
    }
    const saved = result.value;
    setDialog({ kind: 'none' });
    setDraft((current) =>
      current.designId === saved.id ? { ...current, name: saved.name } : current,
    );
    setMessage({ tone: 'success', text: `Renamed to "${saved.name}".` });
    await refreshLibrary();
  }

  function openDeleteDialog(design: SavedDesign): void {
    setDialog({ kind: 'delete', design });
  }

  async function handleDeleteConfirm(): Promise<void> {
    if (dialog.kind !== 'delete') {
      return;
    }
    const design = dialog.design;
    const result = await deleteDesign(design.id);
    setDialog({ kind: 'none' });
    if (!result.ok) {
      setMessage({ tone: 'error', text: result.error.message });
      await refreshLibrary();
      return;
    }
    setLibrary((current) => current.filter((entry) => entry.id !== design.id));
    setDraft((current) =>
      current.designId === design.id ? { ...current, designId: null } : current,
    );
    setMessage({
      tone: 'success',
      text: `Deleted "${design.name}". The editor now holds an unsaved copy of its stickers.`,
    });
    await refreshLibrary();
  }

  async function handleDiscardConfirm(): Promise<void> {
    setDialog({ kind: 'none' });
    const result = await clearDesignProgress();
    if (!result.ok) {
      setStorageWarning(result.error.message);
    }
    setDraft(createBlankDraft());
    setProgressNote(null);
    setMessage({
      tone: 'info',
      text: 'Draft discarded. The editor is back to a new blank design.',
    });
  }

  // ---------- Solving session ----------

  function closeSession(): void {
    solveTokenRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setSolving(false);
    setSolution(null);
    setSolveNotice(null);
    setSession(null);
  }

  function handleContinue(): void {
    const currentValidation = validateDraft(draft);
    if (currentValidation.status !== 'valid') {
      return;
    }
    closeSession();
    setSession(createSolveSession(draft, currentValidation.cube));
    setMessage(null);
    setView('solve');
  }

  function handleSessionCubeChange(next: CubeState, move: Move | null): void {
    if (!session) {
      return;
    }
    if (move === null) {
      // The shared cube was reset to the original design (or synced externally).
      if (hasSessionMoves(session) || solving || solution || solveNotice) {
        solveTokenRef.current += 1;
        abortRef.current?.abort();
        abortRef.current = null;
        setSolving(false);
        setSolution(null);
        setSolveNotice(null);
      }
      setSession(updateSessionState(session, next));
      return;
    }
    // A manual face turn makes any previous solution outdated.
    solveTokenRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setSolving(false);
    setSolution(null);
    setSolveNotice('The cube changed. Solve again for a new solution.');
    setSession(updateSessionState(session, next));
  }

  async function handleSolve(): Promise<void> {
    if (!session || solving) {
      return;
    }
    const token = solveTokenRef.current + 1;
    solveTokenRef.current = token;
    const controller = new AbortController();
    abortRef.current = controller;
    const cubeToSolve = session.current;
    setSolving(true);
    setSolution(null);
    setSolveNotice(null);
    const result = await solveCubeAsync(cubeToSolve, { signal: controller.signal });
    if (solveTokenRef.current !== token) {
      return;
    }
    abortRef.current = null;
    setSolving(false);
    if (result.found) {
      setSolution(result);
    } else if (result.error.code === 'CANCELLED') {
      setSolveNotice('Solving was cancelled.');
    } else {
      setSolveNotice(result.error.message);
    }
  }

  function handleCancelSolve(): void {
    solveTokenRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setSolving(false);
    setSolveNotice('Solving was cancelled.');
  }

  function handleResetSession(): void {
    if (!session) {
      return;
    }
    solveTokenRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setSolving(false);
    setSolution(null);
    setSolveNotice(null);
    setSession(resetSession(session));
  }

  function finishEditSession(choice: EditWhileSolvingChoice): void {
    if (!session) {
      return;
    }
    setDraft((current) => resolveSessionEdit(current, session, choice));
    closeSession();
    setDialog({ kind: 'none' });
    setView('editor');
    setProgressNote(null);
    setMessage({
      tone: 'info',
      text:
        choice === 'current'
          ? 'Editing the current cube state. The previous solving history and original configuration were discarded.'
          : 'Editing the original design. The solving session was discarded.',
    });
  }

  function handleEditDesign(): void {
    if (!session) {
      return;
    }
    if (hasSessionMoves(session)) {
      setDialog({ kind: 'edit-while-solving' });
      return;
    }
    finishEditSession('original');
  }

  // ---------- Render ----------

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={getRoute('design').label}
        title="Create a cube from your own colours"
        description="Set each sticker yourself, check that the cube is physically possible, then solve it in the shared cube."
      />

      {storageWarning && (
        <p className="design-warning" role="alert">
          {storageWarning}
        </p>
      )}

      {view === 'solve' && session ? (
        <div className="design-layout">
          <CubePanel
            caption="Your design in the shared interactive cube. Drag a face or use the keys to turn it; drag the background to rotate the view."
            initialState={session.original}
            state={session.current}
            resetState={session.original}
            resetCubeLabel="Reset to design"
            onCubeChange={handleSessionCubeChange}
          />
          <section className="panel design-solve-panel" aria-label="Solve this design">
            <p className="design-controls__label">Solving session</p>
            <h2 className="design-solve__title">{session.name.trim() || 'Untitled design'}</h2>
            <p className="design-hint">
              Turn the cube yourself with a face drag or the U D L R F B keys. Your original design
              is not changed by these moves.
            </p>
            <div className="design-solve__actions">
              <Button variant="primary" disabled={solving} onClick={() => void handleSolve()}>
                {solving ? 'Solving…' : 'Solve cube'}
              </Button>
              {solving && (
                <Button variant="secondary" onClick={handleCancelSolve}>
                  Cancel solving
                </Button>
              )}
              <Button variant="ghost" onClick={handleResetSession}>
                Reset to original design
              </Button>
              <Button variant="ghost" onClick={handleEditDesign}>
                Edit design
              </Button>
            </div>

            <div className="design-solution" aria-live="polite">
              <p className="design-controls__label">Calculated solution</p>
              {solving && (
                <p className="design-solution__text" role="status">
                  Calculating a solution with the Kociemba two-phase solver…
                </p>
              )}
              {solution && solution.found && (
                <div className="design-solution__result" role="status">
                  <p className="design-solution__title">Solution ready</p>
                  <p className="design-solution__meta">
                    {solution.moveCount} {solution.moveCount === 1 ? 'move' : 'moves'} ·{' '}
                    {solution.durationMs.toFixed(0)} ms
                  </p>
                  {solution.moveCount === 0 ? (
                    <p className="design-solution__text">This cube is already solved.</p>
                  ) : (
                    <p className="design-solution__notation">{solution.notation}</p>
                  )}
                  <p className="design-hint">
                    Kociemba solutions are usually short, but they are not guaranteed to be the
                    shortest possible.
                  </p>
                </div>
              )}
              {solveNotice && (
                <p className="design-message design-message--info" role="status">
                  {solveNotice}
                </p>
              )}
              {!solving && !solution && !solveNotice && (
                <p className="design-solution__text">
                  Choose Solve cube to calculate a solution for the current cube state.
                </p>
              )}
            </div>
          </section>
        </div>
      ) : (
        <>
          <div className="design-viewbar">
            <div className="design-tabs" role="tablist" aria-label="Own Design views">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'editor'}
                className={`design-tab${view === 'editor' ? ' is-active' : ''}`}
                onClick={() => setView('editor')}
              >
                Design editor
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'library'}
                className={`design-tab${view === 'library' ? ' is-active' : ''}`}
                onClick={() => {
                  setView('library');
                  void refreshLibrary();
                }}
              >
                Saved designs ({library.length})
              </button>
            </div>
            {progressNote && view === 'editor' && (
              <p className="design-note" role="status">
                {progressNote}
              </p>
            )}
          </div>

          {view === 'library' ? (
            <DesignLibrary
              designs={library}
              limit={libraryLimit}
              loading={false}
              onNewDesign={handleNewDesign}
              onOpen={handleOpenDesign}
              onRename={openRenameDialog}
              onDelete={openDeleteDialog}
            />
          ) : (
            <div className="design-layout">
              <section className="panel design-editor-panel" aria-label="Design editor">
                <div className="design-method-bar">
                  <div>
                    <p className="design-controls__label">Entry method</p>
                    <h2 className="design-editor__title">Colour the stickers</h2>
                  </div>
                  <div className="design-methods" role="group" aria-label="Entry method">
                    <button
                      type="button"
                      className={`design-method${draft.entryMode === 'face' ? ' is-active' : ''}`}
                      aria-pressed={draft.entryMode === 'face'}
                      onClick={() => handleEntryMode('face')}
                    >
                      One face at a time
                    </button>
                    <button
                      type="button"
                      className={`design-method${draft.entryMode === 'net' ? ' is-active' : ''}`}
                      aria-pressed={draft.entryMode === 'net'}
                      onClick={() => handleEntryMode('net')}
                    >
                      Unfolded cube net
                    </button>
                  </div>
                </div>

                <ColourPalette
                  selectedColour={draft.selectedColour}
                  onSelect={handleSelectColour}
                />

                {draft.entryMode === 'face' ? (
                  <FaceEditor
                    draft={draft}
                    highlightStickers={highlightStickers}
                    onSelectFace={handleSelectFace}
                    onAssign={handleAssign}
                    onClearFace={handleClearFace}
                  />
                ) : (
                  <NetEditor
                    draft={draft}
                    highlightStickers={highlightStickers}
                    onAssign={handleAssign}
                  />
                )}

                <div className="design-editor__footer">
                  <Button variant="secondary" onClick={handleFillSolved}>
                    Fill solved colours
                  </Button>
                  <p className="design-hint">
                    Fills all stickers with the solved colour arrangement so you can change only the
                    stickers you want. Centres stay fixed.
                  </p>
                </div>
              </section>

              <div className="design-side">
                <CubePanel
                  caption="Live preview of your design. Drag to rotate the view; face turns are off while you design."
                  displayFacelets={draft.stickers}
                  allowFaceTurns={false}
                  showResetCube={false}
                />
                <DesignStatusPanel
                  draft={draft}
                  validation={validation}
                  libraryCount={library.length}
                  libraryLimit={libraryLimit}
                  saving={saving}
                  message={message}
                  onNameChange={handleNameChange}
                  onSave={() => void handleSave()}
                  onContinue={handleContinue}
                  onDiscard={() => setDialog({ kind: 'discard' })}
                />
              </div>
            </div>
          )}
        </>
      )}

      {/* ---------- Dialogs ---------- */}

      <Dialog
        open={dialog.kind === 'discard'}
        title="Discard this draft?"
        onClose={() => setDialog({ kind: 'none' })}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog({ kind: 'none' })}>
              Keep working
            </Button>
            <Button variant="primary" onClick={() => void handleDiscardConfirm()}>
              Discard and start new
            </Button>
          </>
        }
      >
        <p>
          This removes your unfinished design and starts a new blank design. Saved designs in your
          library are not changed.
        </p>
      </Dialog>

      <Dialog
        open={dialog.kind === 'delete'}
        title={
          dialog.kind === 'delete' ? `Delete "${dialog.design.name}"?` : 'Delete saved design?'
        }
        onClose={() => setDialog({ kind: 'none' })}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog({ kind: 'none' })}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void handleDeleteConfirm()}>
              Delete design
            </Button>
          </>
        }
      >
        <p>
          This permanently removes the saved design from your library. It cannot be undone. Other
          saved designs are not changed.
        </p>
      </Dialog>

      <Dialog
        open={dialog.kind === 'rename'}
        title="Rename design"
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
          <label className="design-field__label" htmlFor="rename-design-input">
            New name
          </label>
          <input
            id="rename-design-input"
            className="design-field__input"
            type="text"
            value={renameValue}
            maxLength={DESIGN_NAME_MAX_LENGTH}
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
        open={dialog.kind === 'edit-while-solving'}
        title="Edit during a solving session"
        onClose={() => setDialog({ kind: 'none' })}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog({ kind: 'none' })}>
              Keep solving
            </Button>
            <Button variant="secondary" onClick={() => finishEditSession('original')}>
              Return to original design
            </Button>
            <Button variant="primary" onClick={() => finishEditSession('current')}>
              Edit current cube state
            </Button>
          </>
        }
      >
        <p>
          You made moves during this solving session. Choose which configuration to edit. In both
          cases the previous solving history and original configuration are discarded.
        </p>
        <ul className="planned-list">
          <li>
            <strong>Return to original design</strong> discards the moves made in this session and
            edits the original design{editingSaved ? ' saved in your library' : ''}.
          </li>
          <li>
            <strong>Edit current cube state</strong> uses the current cube state as the new design
            configuration and discards the previous original configuration.
          </li>
        </ul>
        <p>Nothing in your library changes until you save your edits.</p>
      </Dialog>
    </div>
  );
}
