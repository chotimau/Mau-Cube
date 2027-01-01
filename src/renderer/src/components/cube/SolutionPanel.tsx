import type { SolveResult } from '../../../../solver';

interface SolutionPanelProps {
  solving: boolean;
  solution: SolveResult | null;
  notice: string | null;
  /** Small heading above the solution. */
  label?: string;
  /** Text shown before a solution has been requested. */
  idleText?: string;
}

/**
 * Calculated solution display shared by solving sessions. It shows the full
 * notation, move count and duration from the Phase 4 solver result.
 */
export function SolutionPanel({
  solving,
  solution,
  notice,
  label = 'Calculated solution',
  idleText = 'Choose Solve cube to calculate a solution for the current cube state.',
}: SolutionPanelProps) {
  return (
    <div className="design-solution" aria-live="polite">
      <p className="design-controls__label">{label}</p>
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
            Kociemba solutions are usually short, but they are not guaranteed to be the shortest
            possible.
          </p>
        </div>
      )}
      {notice && (
        <p className="design-message design-message--info" role="status">
          {notice}
        </p>
      )}
      {!solving && !solution && !notice && <p className="design-solution__text">{idleText}</p>}
    </div>
  );
}
