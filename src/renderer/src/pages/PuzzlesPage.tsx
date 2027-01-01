import { useEffect, useRef, useState } from 'react';

import { formatMoves, type CubeState, type Move } from '../../../engine';
import { canUseRegisteredFeatures, type AccountAccess } from '../../../shared/access';
import {
  PUZZLES,
  PUZZLE_DIFFICULTY_LABELS,
  PUZZLE_DIFFICULTY_ORDER,
  puzzlesForDifficulty,
  type PredefinedPuzzle,
  type PuzzleDifficulty,
  type PuzzleProgress,
} from '../../../shared/puzzles';
import { CubeMiniNet } from '../components/cube/CubeMiniNet';
import { CubePanel } from '../components/cube/CubePanel';
import { SolutionPanel } from '../components/cube/SolutionPanel';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { useCubeSolver } from '../features/cube/useCubeSolver';
import {
  clearPuzzleProgress,
  listPuzzleProgress,
  savePuzzleProgress,
} from '../features/puzzles/puzzleApi';
import {
  appendPuzzleMove,
  createPuzzleSession,
  isPuzzleUnfinished,
  progressDraftFromSession,
  resetPuzzleSession,
  updatePuzzleCurrent,
  type PuzzleSession,
} from '../features/puzzles/puzzleSession';
import { setNavigationGuard } from '../navigation/navigationGuard';
import { getRoute } from '../navigation/routes';

interface PuzzlesPageProps {
  access: AccountAccess | null;
}

type DifficultyFilter = PuzzleDifficulty | 'all';

type PendingNavigation = { kind: 'hash'; hash: string } | { kind: 'catalogue' };

type PuzzleDialog = { kind: 'none' } | { kind: 'reset' } | { kind: 'leave' };

interface PuzzleMessage {
  tone: 'info' | 'success' | 'error';
  text: string;
}

const DIFFICULTY_DESCRIPTIONS: Record<PuzzleDifficulty, string> = {
  easy: 'Short, familiar turns and repeated patterns. A good place to start.',
  medium: 'Patterns that need a little planning or less familiar faces.',
  hard: 'Longer combinations across several faces with fewer easy landmarks.',
};

const DIFFICULTY_FILTERS: readonly { value: DifficultyFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  ...PUZZLE_DIFFICULTY_ORDER.map((difficulty) => ({
    value: difficulty,
    label: PUZZLE_DIFFICULTY_LABELS[difficulty],
  })),
];

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return `${date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })}, ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

function puzzleButtonLabel(progress: PuzzleProgress | undefined): string {
  if (!progress) {
    return 'Start puzzle';
  }
  return progress.completed ? 'Open puzzle' : 'Resume puzzle';
}

/**
 * Puzzles: predefined catalogue grouped by curated difficulty, the shared
 * interactive cube, Kociemba solving and separate per-puzzle progress for
 * registered sessions.
 */
export function PuzzlesPage({ access }: PuzzlesPageProps) {
  const registered = access !== null && canUseRegisteredFeatures(access);

  const [filter, setFilter] = useState<DifficultyFilter>('all');
  const [savedProgress, setSavedProgress] = useState<PuzzleProgress[]>([]);
  const [progressLoadedFor, setProgressLoadedFor] = useState<AccountAccess | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [session, setSession] = useState<PuzzleSession | null>(null);
  const [message, setMessage] = useState<PuzzleMessage | null>(null);
  const [dialog, setDialog] = useState<PuzzleDialog>({ kind: 'none' });
  const [pendingNavigation, setPendingNavigation] = useState<PendingNavigation | null>(null);
  const solver = useCubeSolver();

  const activeRef = useRef<PuzzleSession | null>(null);
  activeRef.current = session;
  const allowNextRef = useRef<string | null>(null);
  const persistChainRef = useRef<Promise<void>>(Promise.resolve());

  // Load saved progress for registered sessions. The catalogue waits for the
  // load tied to the current access level, so cards never flash as "not started".
  useEffect(() => {
    if (!registered) {
      setSavedProgress([]);
      setStorageWarning(null);
      setProgressLoadedFor(access);
      return;
    }
    let cancelled = false;
    setSavedProgress([]);
    void listPuzzleProgress().then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setSavedProgress(result.value);
      } else {
        setStorageWarning(result.error.message);
      }
      setProgressLoadedFor(access);
    });
    return () => {
      cancelled = true;
    };
  }, [registered, access]);

  // Stop in-app navigation while an unfinished puzzle could be lost.
  useEffect(() => {
    setNavigationGuard((nextHash) => {
      if (allowNextRef.current === nextHash) {
        allowNextRef.current = null;
        return true;
      }
      const current = activeRef.current;
      if (!current || !isPuzzleUnfinished(current)) {
        return true;
      }
      setPendingNavigation({ kind: 'hash', hash: nextHash });
      setDialog({ kind: 'leave' });
      return false;
    });
    return () => setNavigationGuard(null);
  }, []);

  // ---------- Progress helpers ----------

  function enqueueProgress(work: () => Promise<void>): Promise<void> {
    const run = persistChainRef.current.then(work);
    persistChainRef.current = run.catch(() => undefined);
    return run;
  }

  function mergeSavedProgress(progress: PuzzleProgress): void {
    setSavedProgress((current) => [
      progress,
      ...current.filter((entry) => entry.puzzleId !== progress.puzzleId),
    ]);
  }

  /** Registered sessions save the latest state automatically on each move. */
  function persistProgress(next: PuzzleSession): void {
    if (!registered || next.moves.length === 0) {
      return;
    }
    const draft = progressDraftFromSession(next);
    void enqueueProgress(async () => {
      const result = await savePuzzleProgress(draft);
      if (result.ok) {
        mergeSavedProgress(result.value);
      } else {
        setStorageWarning(result.error.message);
      }
    });
  }

  async function clearSavedProgress(puzzleId: string): Promise<boolean> {
    if (!registered) {
      return true;
    }
    let ok = true;
    await enqueueProgress(async () => {
      const result = await clearPuzzleProgress(puzzleId);
      if (result.ok) {
        setSavedProgress((current) => current.filter((entry) => entry.puzzleId !== puzzleId));
      } else {
        ok = false;
        setStorageWarning(result.error.message);
      }
    });
    return ok;
  }

  // ---------- Catalogue ----------

  function handleOpenPuzzle(puzzle: PredefinedPuzzle): void {
    const saved = savedProgress.find((entry) => entry.puzzleId === puzzle.id) ?? null;
    solver.reset();
    setSession(createPuzzleSession(puzzle, saved));
    setMessage(null);
    setDialog({ kind: 'none' });
    setPendingNavigation(null);
  }

  // ---------- Active puzzle ----------

  function handleCubeChange(next: CubeState, move: Move | null): void {
    if (!session) {
      return;
    }
    if (move === null) {
      if (solver.solving || solver.solution || solver.notice) {
        solver.reset();
      }
      const updated = updatePuzzleCurrent(session, next);
      if (updated !== session) {
        setSession(updated);
        persistProgress(updated);
      }
      return;
    }
    if (solver.solving || solver.solution) {
      solver.clear('The cube changed. Solve again for a new solution.');
    } else if (solver.notice) {
      solver.clear();
    }
    const updated = appendPuzzleMove(session, next, move);
    setSession(updated);
    setMessage(
      updated.completed
        ? { tone: 'success', text: 'Puzzle completed! The cube is back to the solved state.' }
        : null,
    );
    persistProgress(updated);
  }

  function handleSolve(): void {
    if (!session || solver.solving) {
      return;
    }
    void solver.solve(session.current);
  }

  function handleResetRequest(): void {
    if (!session || session.moves.length === 0) {
      return;
    }
    setDialog({ kind: 'reset' });
  }

  async function handleResetConfirm(): Promise<void> {
    const current = activeRef.current;
    if (!current) {
      return;
    }
    setDialog({ kind: 'none' });
    if (registered) {
      const ok = await clearSavedProgress(current.puzzle.id);
      if (!ok) {
        setMessage({
          tone: 'error',
          text: 'Your saved progress could not be discarded. Try again.',
        });
        return;
      }
    }
    solver.reset();
    setSession(resetPuzzleSession(current));
    setMessage({
      tone: 'info',
      text: registered
        ? 'Restored the original puzzle and cleared your saved progress.'
        : 'Restored the original puzzle.',
    });
  }

  // ---------- Leaving ----------

  function leaveToCatalogue(): void {
    solver.reset();
    setSession(null);
    setDialog({ kind: 'none' });
    setPendingNavigation(null);
    setMessage(null);
  }

  function requestLeave(): void {
    const current = activeRef.current;
    if (!current) {
      return;
    }
    if (isPuzzleUnfinished(current)) {
      setPendingNavigation({ kind: 'catalogue' });
      setDialog({ kind: 'leave' });
      return;
    }
    leaveToCatalogue();
  }

  function closeLeaveDialog(): void {
    setDialog({ kind: 'none' });
    setPendingNavigation(null);
  }

  function completeLeave(target: PendingNavigation | null): void {
    solver.reset();
    setSession(null);
    setDialog({ kind: 'none' });
    setPendingNavigation(null);
    if (target?.kind === 'hash') {
      allowNextRef.current = target.hash;
      window.location.hash = target.hash;
    } else {
      setMessage(null);
    }
  }

  async function handleLeaveDiscard(): Promise<void> {
    const target = pendingNavigation;
    const current = activeRef.current;
    if (current && registered) {
      const ok = await clearSavedProgress(current.puzzle.id);
      if (!ok) {
        setMessage({
          tone: 'error',
          text: 'Your saved progress could not be discarded. Stay on this puzzle and try again.',
        });
        setDialog({ kind: 'none' });
        setPendingNavigation(null);
        return;
      }
    }
    completeLeave(target);
  }

  async function handleLeaveSave(): Promise<void> {
    const target = pendingNavigation;
    const current = activeRef.current;
    if (!registered || !current) {
      return;
    }
    const draft = progressDraftFromSession(current);
    let saved = false;
    await enqueueProgress(async () => {
      const result = await savePuzzleProgress(draft);
      if (result.ok) {
        mergeSavedProgress(result.value);
        saved = true;
      } else {
        setStorageWarning(result.error.message);
      }
    });
    if (!saved) {
      setMessage({
        tone: 'error',
        text: 'Your progress could not be saved. Stay on this puzzle and try again.',
      });
      setDialog({ kind: 'none' });
      setPendingNavigation(null);
      return;
    }
    completeLeave(target);
  }

  // ---------- Render ----------

  const pageHeader = (
    <PageHeader
      eyebrow={getRoute('puzzles').label}
      title="Pick a puzzle by difficulty"
      description="Predefined scrambles are grouped by how they feel to solve, not by move count. Each puzzle keeps its original configuration."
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

  const activeHeader = session ? (
    <PageHeader
      eyebrow={`${getRoute('puzzles').label} · ${PUZZLE_DIFFICULTY_LABELS[session.puzzle.difficulty]}`}
      title={session.puzzle.name}
      description={session.puzzle.description}
    />
  ) : (
    pageHeader
  );

  return (
    <div className="page-stack">
      {activeHeader}

      {storageWarning && (
        <p className="design-warning" role="alert">
          {storageWarning}
        </p>
      )}

      {session ? (
        <div className="design-layout">
          <CubePanel
            caption={`The original "${session.puzzle.name}" scramble in the shared interactive cube. Drag a face or use the keys to turn it; drag the background to rotate the view.`}
            initialState={session.original}
            state={session.current}
            showResetCube={false}
            onCubeChange={handleCubeChange}
          />

          <section className="panel design-solve-panel puzzle-panel" aria-label="Active puzzle">
            <div className="puzzle-panel__head">
              <span className={`puzzle-badge puzzle-badge--${session.puzzle.difficulty}`}>
                {PUZZLE_DIFFICULTY_LABELS[session.puzzle.difficulty]}
              </span>
              <h2 className="design-solve__title">{session.puzzle.name}</h2>
              <p className="design-hint">{session.puzzle.description}</p>
            </div>

            <p className="puzzle-scramble">
              <span className="design-controls__label">Scramble</span>{' '}
              <span className="puzzle-scramble__notation">{session.puzzle.scramble}</span>
            </p>

            <p className="puzzle-status" role="status">
              {session.completed
                ? 'Completed — the cube is solved.'
                : session.moves.length === 0
                  ? 'Original puzzle — no moves yet.'
                  : `In progress · ${session.moves.length} ${session.moves.length === 1 ? 'move' : 'moves'}`}
            </p>

            {session.restored && !session.completed && (
              <p className="design-note" role="status">
                Restored your saved progress.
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

            <div className="design-solve__actions">
              <Button variant="primary" disabled={solver.solving} onClick={handleSolve}>
                {solver.solving ? 'Solving…' : 'Solve cube'}
              </Button>
              {solver.solving && (
                <Button variant="secondary" onClick={() => solver.cancel()}>
                  Cancel solving
                </Button>
              )}
              <Button
                variant="ghost"
                disabled={session.moves.length === 0}
                onClick={handleResetRequest}
              >
                Reset to original puzzle
              </Button>
              <Button variant="ghost" onClick={requestLeave}>
                Leave puzzle
              </Button>
            </div>

            {!registered && (
              <p className="design-hint">
                Guest session: puzzle progress is not saved. Leaving an unfinished puzzle ends this
                session. Accounts and sign-in are not available yet.
              </p>
            )}

            <SolutionPanel
              solving={solver.solving}
              solution={solver.solution}
              notice={solver.notice}
            />

            <div className="puzzle-history">
              <p className="design-controls__label">Move history</p>
              {session.moves.length === 0 ? (
                <p className="design-solution__text">
                  No moves yet. Turn a face with a drag or the U D L R F B keys.
                </p>
              ) : (
                <p className="puzzle-history__notation">{formatMoves(session.moves)}</p>
              )}
            </div>
          </section>
        </div>
      ) : registered && progressLoadedFor !== access ? (
        <section className="panel design-loading" role="status">
          Loading your puzzle progress…
        </section>
      ) : (
        <>
          <div className="puzzle-filter-bar">
            <div className="puzzle-filter" role="group" aria-label="Filter by difficulty">
              {DIFFICULTY_FILTERS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={`puzzle-filter__button${filter === value ? ' is-active' : ''}`}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}{' '}
                  {value === 'all'
                    ? `(${PUZZLES.length})`
                    : `(${puzzlesForDifficulty(value).length})`}
                </button>
              ))}
            </div>
            {!registered && (
              <p className="puzzle-guest-note">
                Playing as a guest. You can browse, solve and ask for solutions. Unfinished progress
                cannot be saved until accounts and sign-in are available.
              </p>
            )}
          </div>

          <div className="puzzle-groups">
            {PUZZLE_DIFFICULTY_ORDER.filter(
              (difficulty) => filter === 'all' || filter === difficulty,
            ).map((difficulty) => {
              const items = puzzlesForDifficulty(difficulty);
              return (
                <section
                  key={difficulty}
                  className="puzzle-category"
                  aria-labelledby={`puzzle-category-${difficulty}`}
                >
                  <div className="puzzle-category__head">
                    <div>
                      <span className={`puzzle-badge puzzle-badge--${difficulty}`}>
                        {PUZZLE_DIFFICULTY_LABELS[difficulty]}
                      </span>
                      <h2 id={`puzzle-category-${difficulty}`} className="puzzle-category__title">
                        {PUZZLE_DIFFICULTY_LABELS[difficulty]} puzzles
                      </h2>
                    </div>
                    <p className="design-hint">{DIFFICULTY_DESCRIPTIONS[difficulty]}</p>
                  </div>

                  <ul className="puzzle-grid">
                    {items.map((puzzle) => {
                      const progress = savedProgress.find((entry) => entry.puzzleId === puzzle.id);
                      return (
                        <li key={puzzle.id} className="puzzle-card">
                          <div className="puzzle-card__preview">
                            <CubeMiniNet facelets={puzzle.facelets} />
                          </div>
                          <div className="puzzle-card__body">
                            <div className="puzzle-card__top">
                              <h3 className="puzzle-card__name">{puzzle.name}</h3>
                              <span className={`puzzle-badge puzzle-badge--${puzzle.difficulty}`}>
                                {PUZZLE_DIFFICULTY_LABELS[puzzle.difficulty]}
                              </span>
                            </div>
                            <p className="puzzle-card__description">{puzzle.description}</p>
                            <p className="puzzle-card__scramble">
                              <span>Scramble:</span> {puzzle.scramble}
                            </p>
                            {progress && (
                              <p className="puzzle-card__status">
                                {progress.completed
                                  ? 'Completed'
                                  : `In progress · ${progress.moves.length} ${
                                      progress.moves.length === 1 ? 'move' : 'moves'
                                    }`}{' '}
                                · Updated {formatUpdatedAt(progress.updatedAt)}
                              </p>
                            )}
                            <div className="puzzle-card__actions">
                              <Button variant="primary" onClick={() => handleOpenPuzzle(puzzle)}>
                                {puzzleButtonLabel(progress)}
                              </Button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}

      {/* ---------- Dialogs ---------- */}

      <Dialog
        open={dialog.kind === 'reset'}
        title={`Reset "${session?.puzzle.name ?? 'puzzle'}"?`}
        onClose={() => setDialog({ kind: 'none' })}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog({ kind: 'none' })}>
              Keep solving
            </Button>
            <Button variant="primary" onClick={() => void handleResetConfirm()}>
              Reset and discard progress
            </Button>
          </>
        }
      >
        <p>
          This restores the original scramble exactly and clears your move history
          {registered ? ' and saved progress for this puzzle' : ''}. This cannot be undone.
        </p>
      </Dialog>

      <Dialog
        open={dialog.kind === 'leave'}
        className="dialog--wide"
        title={`Leave "${activeRef.current?.puzzle.name ?? 'puzzle'}"?`}
        onClose={closeLeaveDialog}
        footer={
          <>
            <Button variant="ghost" onClick={closeLeaveDialog}>
              Keep solving
            </Button>
            <Button
              variant={registered ? 'secondary' : 'primary'}
              onClick={() => void handleLeaveDiscard()}
            >
              Discard progress and leave
            </Button>
            {registered && (
              <Button variant="primary" onClick={() => void handleLeaveSave()}>
                Save progress and leave
              </Button>
            )}
          </>
        }
      >
        {registered ? (
          <>
            <p>
              You have an unfinished puzzle. Choose what happens to this session before you leave.
            </p>
            <ul className="planned-list">
              <li>
                <strong>Discard progress</strong> discards the moves in this session and clears your
                saved progress. The puzzle opens again from its original scramble.
              </li>
              <li>
                <strong>Save progress</strong> keeps the exact current cube state and move history
                so you can resume later.
              </li>
            </ul>
          </>
        ) : (
          <>
            <p>
              You have an unfinished puzzle. Guest sessions are temporary, so puzzle progress cannot
              be saved. Leaving ends this session and the puzzle opens again from its original
              scramble.
            </p>
            <p>Accounts and sign-in are not available yet.</p>
          </>
        )}
      </Dialog>
    </div>
  );
}
