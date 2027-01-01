import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import {
  areCubesEqual,
  createSolvedCube,
  isSolved,
  type CubeState,
  type FaceLetter,
  type Move,
} from '../../../../engine';
import { CubeScene } from '../../cube3d/CubeScene';
import { moveFromKeyboardEvent } from '../../cube3d/keyboard';
import { Button } from '../ui/Button';

interface CubePanelProps {
  /** Short line under the stage that explains how the cube fits this section. */
  caption: string;
  /** Starting state for the scene. Defaults to the solved cube. */
  initialState?: CubeState;
  /** Controlled cube state. External changes update the scene without animation. */
  state?: CubeState;
  /**
   * Sticker layout for the Own Design preview. Empty stickers (null) show as
   * empty. Face turns are disabled while a preview layout is shown.
   */
  displayFacelets?: readonly (FaceLetter | null)[];
  /** Face turns by mouse and keyboard. Defaults to true. */
  allowFaceTurns?: boolean;
  /** Target of the Reset cube button. Defaults to the solved cube. */
  resetState?: CubeState;
  resetCubeLabel?: string;
  showResetCube?: boolean;
  /** Called after a committed face turn or a reset. `move` is null for a reset. */
  onCubeChange?: (state: CubeState, move: Move | null) => void;
}

type ViewState = 'starting' | 'ready' | 'unavailable';

const DEFAULT_HINT =
  'Drag a face to turn it. Drag the background or right-drag to rotate the view. Keys: U, D, L, R, F, B turn clockwise; Shift + key turns back; press twice for a half turn.';
const PREVIEW_HINT =
  'Drag to rotate the preview. Face turns are off while you design, so the preview cannot overwrite your stickers.';

/**
 * Shared interactive cube stage: view rotation, face turns by mouse and
 * keyboard, reset, and optionally a live Own Design preview.
 */
export function CubePanel({
  caption,
  initialState,
  state,
  displayFacelets,
  allowFaceTurns = true,
  resetState,
  resetCubeLabel = 'Reset cube',
  showResetCube = true,
  onCubeChange,
}: CubePanelProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<CubeScene | null>(null);
  const hintId = useId();

  const initialStateRef = useRef(initialState);
  const resetStateRef = useRef(resetState);
  const onCubeChangeRef = useRef(onCubeChange);
  const displayFaceletsRef = useRef(displayFacelets);
  initialStateRef.current = initialState;
  resetStateRef.current = resetState;
  onCubeChangeRef.current = onCubeChange;
  displayFaceletsRef.current = displayFacelets;

  const preview = displayFacelets !== undefined;
  const previewSignature = preview ? displayFacelets.join('') : null;

  const [viewState, setViewState] = useState<ViewState>('starting');
  const [lastMove, setLastMove] = useState<Move | null>(null);
  const [solved, setSolved] = useState(() => isSolved(initialState ?? createSolvedCube()));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const container = viewportRef.current;
    if (!container) {
      return;
    }

    const startState = initialStateRef.current ?? createSolvedCube();
    setSolved(isSolved(startState));

    let scene: CubeScene | null = null;
    try {
      scene = new CubeScene(container, {
        initialState: startState,
        allowFaceTurns,
        onStateChange: (nextState: CubeState, move: Move | null) => {
          setLastMove(move);
          setSolved(isSolved(nextState));
          onCubeChangeRef.current?.(nextState, move);
        },
        onBusyChange: setBusy,
      });
      sceneRef.current = scene;
      setViewState('ready');
    } catch {
      // No WebGL (or a test DOM). The panel shows a clear fallback message.
      setViewState('unavailable');
    }

    return () => {
      scene?.dispose();
      sceneRef.current = null;
    };
    // The scene is created once per mounted panel. Prop changes are handled by
    // the effects below, so allowFaceTurns is intentionally read only here.
  }, []);

  // External state changes (reset to design, restore, solving edits).
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !state) {
      return;
    }
    if (!areCubesEqual(scene.getCubeState(), state)) {
      scene.setCubeState(state);
    }
  }, [state]);

  // Own Design preview: keep the 3D sticker colours in sync with 2D edits.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || previewSignature === null) {
      return;
    }
    scene.setDisplayFacelets(preview ? (displayFaceletsRef.current ?? []) : null);
  }, [preview, previewSignature]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (!allowFaceTurns) {
      return;
    }
    const move = moveFromKeyboardEvent(event);
    if (!move || !sceneRef.current) {
      return;
    }
    event.preventDefault();
    sceneRef.current.enqueueMove(move);
  }

  const ready = viewState === 'ready';
  let statusText: string;
  if (viewState === 'starting') {
    statusText = 'Starting 3D view…';
  } else if (viewState === 'unavailable') {
    statusText = '3D view unavailable';
  } else if (preview) {
    statusText = 'Design preview';
  } else if (busy) {
    statusText = 'Turning…';
  } else if (lastMove) {
    statusText = `Last move ${lastMove}${solved ? ' · Solved' : ''}`;
  } else if (solved) {
    statusText = 'Solved cube';
  } else {
    statusText = 'Cube ready';
  }

  return (
    <section className="cube-panel" aria-label="Interactive cube stage">
      <div className="cube-panel__bar">
        <span className="cube-panel__status" role="status">
          {statusText}
        </span>
        <div className="cube-panel__actions">
          <Button variant="ghost" disabled={!ready} onClick={() => sceneRef.current?.resetView()}>
            Reset view
          </Button>
          {showResetCube && (
            <Button
              variant="ghost"
              disabled={!ready}
              onClick={() => sceneRef.current?.resetCube(resetStateRef.current)}
            >
              {resetCubeLabel}
            </Button>
          )}
        </div>
      </div>

      <div
        ref={viewportRef}
        className="cube-viewport"
        tabIndex={0}
        role="group"
        aria-label="3D cube"
        aria-describedby={hintId}
        onKeyDown={handleKeyDown}
      >
        {viewState === 'unavailable' && (
          <p className="cube-viewport__fallback">
            The 3D cube could not start. This view needs WebGL.
          </p>
        )}
      </div>

      <p id={hintId} className="cube-hint">
        {allowFaceTurns ? DEFAULT_HINT : PREVIEW_HINT}
      </p>
      <p className="cube-caption">{caption}</p>
    </section>
  );
}
