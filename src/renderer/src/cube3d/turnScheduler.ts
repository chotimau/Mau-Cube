import { applyMove, createSolvedCube, type CubeState, type Move } from '../../../engine';

/**
 * Orders cube turns so that only one turn is active at a time.
 *
 * - Keyboard requests are queued and run in order.
 * - Pointer requests are rejected while a turn is active.
 * - The mathematical state changes only in completeTurn(), which the view calls
 *   when the animation has finished. Animation and state stay together.
 */

export interface TurnSchedulerCallbacks {
  /** Called when a turn starts animating. */
  onTurnStart: (move: Move) => void;
  /** Called after completeTurn() updates the state, or after reset(). */
  onStateChange: (state: CubeState, move: Move | null) => void;
  /** Called when the busy state changes. */
  onBusyChange?: (busy: boolean) => void;
}

export interface TurnRequestOptions {
  /** Queue the move when another turn is active. False rejects the move. */
  queue: boolean;
}

export class TurnScheduler {
  private cube: CubeState;
  private active: Move | null = null;
  private readonly queue: Move[] = [];
  private readonly callbacks: TurnSchedulerCallbacks;

  constructor(callbacks: TurnSchedulerCallbacks, initialCube: CubeState = createSolvedCube()) {
    this.callbacks = callbacks;
    this.cube = initialCube;
  }

  getState(): CubeState {
    return this.cube;
  }

  getActiveMove(): Move | null {
    return this.active;
  }

  isBusy(): boolean {
    return this.active !== null;
  }

  getPendingCount(): number {
    return this.queue.length;
  }

  /** Requests a move. Returns false when the move was rejected as a conflict. */
  requestMove(move: Move, options: TurnRequestOptions): boolean {
    if (this.active !== null) {
      if (!options.queue) {
        return false;
      }
      this.queue.push(move);
      return true;
    }

    this.active = move;
    this.callbacks.onBusyChange?.(true);
    this.callbacks.onTurnStart(move);
    return true;
  }

  /** The active animation finished. Applies the move and starts the next queued move. */
  completeTurn(): void {
    if (this.active === null) {
      return;
    }
    const finished = this.active;
    this.active = null;
    this.cube = applyMove(this.cube, finished);
    this.callbacks.onStateChange(this.cube, finished);

    const next = this.queue.shift();
    if (next) {
      this.active = next;
      this.callbacks.onBusyChange?.(true);
      this.callbacks.onTurnStart(next);
      return;
    }
    this.callbacks.onBusyChange?.(false);
  }

  /** Clears the active turn and the queue, then sets the given state. */
  reset(cube: CubeState = createSolvedCube()): void {
    this.active = null;
    this.queue.length = 0;
    this.cube = cube;
    this.callbacks.onStateChange(this.cube, null);
    this.callbacks.onBusyChange?.(false);
  }
}
