import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { isSolved, type CubeState, type Move } from '../../../../engine';
import { CubeScene } from '../../cube3d/CubeScene';
import { moveFromKeyboardEvent } from '../../cube3d/keyboard';
import { Button } from '../ui/Button';

interface CubePanelProps {
  /** Short line under the stage that explains how the cube fits this section. */
  caption: string;
}

type ViewState = 'starting' | 'ready' | 'unavailable';

/**
 * Shared interactive cube stage. Phase 3 provides only cube interaction:
 * view rotation, face turns by mouse and keyboard, and reset. Feature-specific
 * tools for each section arrive in later phases.
 */
export function CubePanel({ caption }: CubePanelProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<CubeScene | null>(null);
  const hintId = useId();

  const [viewState, setViewState] = useState<ViewState>('starting');
  const [lastMove, setLastMove] = useState<Move | null>(null);
  const [solved, setSolved] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const container = viewportRef.current;
    if (!container) {
      return;
    }

    let scene: CubeScene | null = null;
    try {
      scene = new CubeScene(container, {
        onStateChange: (state: CubeState, move: Move | null) => {
          setLastMove(move);
          setSolved(isSolved(state));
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
  }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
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
  } else if (busy) {
    statusText = 'Turning…';
  } else if (lastMove) {
    statusText = `Last move ${lastMove}${solved ? ' · Solved' : ''}`;
  } else {
    statusText = 'Solved cube';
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
          <Button variant="ghost" disabled={!ready} onClick={() => sceneRef.current?.resetCube()}>
            Reset cube
          </Button>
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
        Drag a face to turn it. Drag the background or right-drag to rotate the view. Keys: U, D, L,
        R, F, B turn clockwise; Shift + key turns back; press twice for a half turn.
      </p>
      <p className="cube-caption">{caption}</p>
    </section>
  );
}
