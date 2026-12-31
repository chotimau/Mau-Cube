// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import {
  applyAlgorithm,
  applyMoves,
  areCubesEqual,
  createSolvedCube,
  isSolved,
  type CubeState,
  type Move,
} from '../src/engine';
import { resolveFaceTurn, type Vec3 } from '../src/renderer/src/cube3d/faceTurn';
import { isEditableTarget, moveFromKeyInput } from '../src/renderer/src/cube3d/keyboard';
import { TurnScheduler } from '../src/renderer/src/cube3d/turnScheduler';
import {
  DEFAULT_VIEW,
  MAX_PITCH,
  MIN_PITCH,
  ViewRotation,
} from '../src/renderer/src/cube3d/viewRotation';

const FRONT_CAMERA = {
  cameraRight: { x: 1, y: 0, z: 0 } as Vec3,
  cameraUp: { x: 0, y: 1, z: 0 } as Vec3,
};

const RIGHT_CAMERA = {
  // Camera at +X looking toward the origin.
  cameraRight: { x: 0, y: 0, z: -1 } as Vec3,
  cameraUp: { x: 0, y: 1, z: 0 } as Vec3,
};

describe('view rotation', () => {
  it('starts at the default viewing position and can return to it', () => {
    const view = new ViewRotation();
    expect(view.getAngles()).toEqual(DEFAULT_VIEW);
    expect(view.isDefault()).toBe(true);
    view.rotateByDrag(120, -40);
    expect(view.isDefault()).toBe(false);
    view.reset();
    expect(view.getAngles()).toEqual(DEFAULT_VIEW);
    expect(view.isDefault()).toBe(true);
  });

  it('rotates horizontally with horizontal drag and vertically with vertical drag', () => {
    const view = new ViewRotation();
    const startYaw = view.getYaw();
    const startPitch = view.getPitch();

    view.rotateByDrag(50, 0);
    expect(view.getYaw()).not.toBe(startYaw);
    expect(view.getPitch()).toBe(startPitch);

    const yawAfterHorizontal = view.getYaw();
    view.rotateByDrag(0, 30);
    expect(view.getYaw()).toBe(yawAfterHorizontal);
    expect(view.getPitch()).not.toBe(startPitch);
  });

  it('clamps vertical rotation so the view cannot flip over', () => {
    const view = new ViewRotation();
    view.rotateByDrag(0, 100000);
    expect(view.getPitch()).toBe(MAX_PITCH);
    view.rotateByDrag(0, -100000);
    expect(view.getPitch()).toBe(MIN_PITCH);
  });

  it('places the camera on a sphere around the cube', () => {
    const view = new ViewRotation();
    const radius = 8.6;
    const position = view.getCameraPosition(radius);
    expect(Math.hypot(position.x, position.y, position.z)).toBeCloseTo(radius, 6);
    expect(position.y).toBeGreaterThan(0);

    view.rotateByDrag(200, 80);
    const moved = view.getCameraPosition(radius);
    expect(Math.hypot(moved.x, moved.y, moved.z)).toBeCloseTo(radius, 6);
    expect(moved).not.toEqual(position);
  });

  it('does not change the cube state and is not changed by cube moves', () => {
    const view = new ViewRotation();
    const before = view.getAngles();
    let cube: CubeState = createSolvedCube();
    cube = applyAlgorithm(cube, "R U R' U' F2");
    expect(view.getAngles()).toEqual(before);
    expect(isSolved(cube)).toBe(false);

    const cubeBefore = applyMoves(createSolvedCube(), ['R', 'U']);
    view.rotateByDrag(180, 90);
    expect(view.isDefault()).toBe(false);
    view.reset();
    expect(areCubesEqual(cubeBefore, applyMoves(createSolvedCube(), ['R', 'U']))).toBe(true);
    expect(isSolved(cubeBefore)).toBe(false);

    // View rotation is a separate object and never receives cube state.
    expect('setState' in view).toBe(false);
    expect('applyMove' in view).toBe(false);
  });
});

describe('face drag turn resolution', () => {
  it('turns F clockwise when the top-right area is dragged right', () => {
    expect(
      resolveFaceTurn({
        face: 'F',
        point: { x: 1, y: 1, z: 1.48 },
        dragX: 30,
        dragY: 0,
        ...FRONT_CAMERA,
      }),
    ).toBe('F');
  });

  it('turns F counterclockwise when the bottom area is dragged right', () => {
    expect(
      resolveFaceTurn({
        face: 'F',
        point: { x: 0, y: -1, z: 1.48 },
        dragX: 30,
        dragY: 0,
        ...FRONT_CAMERA,
      }),
    ).toBe("F'");
  });

  it('handles drags that start on the centre sticker', () => {
    expect(
      resolveFaceTurn({
        face: 'F',
        point: { x: 0, y: 0, z: 1.48 },
        dragX: 30,
        dragY: 0,
        ...FRONT_CAMERA,
      }),
    ).toBe('F');
    expect(
      resolveFaceTurn({
        face: 'F',
        point: { x: 0, y: 0, z: 1.48 },
        dragX: 0,
        dragY: 30,
        ...FRONT_CAMERA,
      }),
    ).toBe('F');
  });

  it('turns U counterclockwise when its front edge is dragged right', () => {
    expect(
      resolveFaceTurn({
        face: 'U',
        point: { x: 0, y: 1.48, z: 1 },
        dragX: 30,
        dragY: 0,
        ...FRONT_CAMERA,
      }),
    ).toBe("U'");
    expect(
      resolveFaceTurn({
        face: 'U',
        point: { x: 0, y: 1.48, z: 1 },
        dragX: -30,
        dragY: 0,
        ...FRONT_CAMERA,
      }),
    ).toBe('U');
  });

  it('uses the camera direction, so the same drag gives the expected move from another view', () => {
    // Viewed from the right, dragging right on the top of the R face moves
    // the top toward the back, which is clockwise = R.
    expect(
      resolveFaceTurn({
        face: 'R',
        point: { x: 1.48, y: 1, z: 0 },
        dragX: 30,
        dragY: 0,
        ...RIGHT_CAMERA,
      }),
    ).toBe('R');
    // Dragging left there gives the inverse.
    expect(
      resolveFaceTurn({
        face: 'R',
        point: { x: 1.48, y: 1, z: 0 },
        dragX: -30,
        dragY: 0,
        ...RIGHT_CAMERA,
      }),
    ).toBe("R'");
  });

  it('always resolves a valid move for all faces and drag directions', () => {
    const directions: Array<[number, number]> = [
      [20, 0],
      [-20, 0],
      [0, 20],
      [0, -20],
    ];
    const points: Record<string, Vec3[]> = {
      U: [
        { x: 0, y: 1.48, z: 1 },
        { x: 1, y: 1.48, z: 0 },
        { x: 0, y: 1.48, z: 0 },
      ],
      D: [
        { x: 0, y: -1.48, z: 1 },
        { x: 1, y: -1.48, z: 1 },
        { x: 0, y: -1.48, z: 1 },
      ],
      R: [
        { x: 1.48, y: 1, z: 0 },
        { x: 1.48, y: 0, z: 1 },
        { x: 1.48, y: 1, z: 1 },
      ],
      L: [
        { x: -1.48, y: 1, z: 0 },
        { x: -1.48, y: 0, z: 1 },
        { x: -1.48, y: 1, z: 1 },
      ],
      F: [
        { x: 1, y: 1, z: 1.48 },
        { x: 0, y: -1, z: 1.48 },
        { x: 0, y: 0, z: 1.48 },
      ],
      B: [
        { x: 1, y: 1, z: -1.48 },
        { x: 0, y: -1, z: -1.48 },
        { x: 0, y: 0, z: -1.48 },
      ],
    };
    for (const face of ['U', 'D', 'R', 'L', 'F', 'B'] as const) {
      for (const point of points[face]!) {
        for (const [dragX, dragY] of directions) {
          const move = resolveFaceTurn({
            face,
            point,
            dragX,
            dragY,
            ...FRONT_CAMERA,
          });
          expect([face, `${face}'`]).toContain(move);
        }
      }
    }
  });
});

describe('keyboard mapping', () => {
  function key(keyName: string, extra: Partial<Parameters<typeof moveFromKeyInput>[0]> = {}) {
    return moveFromKeyInput({
      key: keyName,
      shiftKey: false,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      repeat: false,
      target: null,
      ...extra,
    });
  }

  it('maps U D L R F B to clockwise turns in any letter case', () => {
    expect(key('u')).toBe('U');
    expect(key('D')).toBe('D');
    expect(key('l')).toBe('L');
    expect(key('R')).toBe('R');
    expect(key('f')).toBe('F');
    expect(key('b')).toBe('B');
  });

  it('maps Shift + letter to the inverse turn', () => {
    expect(key('R', { shiftKey: true, key: 'R' })).toBe("R'");
    expect(key('u', { shiftKey: true })).toBe("U'");
    expect(key('F', { shiftKey: true, key: 'F' })).toBe("F'");
  });

  it('ignores repeated keys, shortcuts and other keys', () => {
    expect(key('r', { repeat: true })).toBeNull();
    expect(key('r', { ctrlKey: true })).toBeNull();
    expect(key('r', { altKey: true })).toBeNull();
    expect(key('r', { metaKey: true })).toBeNull();
    expect(key('x')).toBeNull();
    expect(key('Enter')).toBeNull();
    expect(key(' ')).toBeNull();
    expect(key('2')).toBeNull();
    expect(key('ArrowLeft')).toBeNull();
  });

  it('ignores keys typed into form fields', () => {
    const input = document.createElement('textarea');
    expect(isEditableTarget(input)).toBe(true);
    expect(
      moveFromKeyInput({
        key: 'r',
        shiftKey: false,
        ctrlKey: false,
        altKey: false,
        metaKey: false,
        repeat: false,
        target: input,
      }),
    ).toBeNull();

    const div = document.createElement('div');
    expect(isEditableTarget(div)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});

describe('TurnScheduler (animation and state synchronisation)', () => {
  function createHarness(initial?: CubeState) {
    const started: Move[] = [];
    const states: Array<{ state: CubeState; move: Move | null }> = [];
    const busyLog: boolean[] = [];
    const scheduler = new TurnScheduler(
      {
        onTurnStart: (move) => started.push(move),
        onStateChange: (state, move) => states.push({ state, move }),
        onBusyChange: (busy) => busyLog.push(busy),
      },
      initial,
    );
    return { scheduler, started, states, busyLog };
  }

  it('does not change the mathematical state until the animation completes', () => {
    const { scheduler, started, states } = createHarness();
    scheduler.requestMove('R', { queue: true });
    expect(started).toEqual(['R']);
    expect(scheduler.isBusy()).toBe(true);
    expect(scheduler.getActiveMove()).toBe('R');
    expect(states).toHaveLength(0);
    expect(isSolved(scheduler.getState())).toBe(true);

    scheduler.completeTurn();
    expect(states).toHaveLength(1);
    expect(states[0]!.move).toBe('R');
    expect(areCubesEqual(states[0]!.state, applyMoves(createSolvedCube(), ['R']))).toBe(true);
    expect(scheduler.isBusy()).toBe(false);
  });

  it('queues rapid keyboard moves and runs them in order', () => {
    const { scheduler, started, states, busyLog } = createHarness();
    const inputs: Move[] = ['R', 'U', "R'", "U'", 'F2', 'D'];
    for (const move of inputs) {
      expect(scheduler.requestMove(move, { queue: true })).toBe(true);
    }
    expect(started).toEqual(['R']);
    expect(scheduler.getPendingCount()).toBe(inputs.length - 1);

    for (let i = 0; i < inputs.length; i += 1) {
      expect(scheduler.getActiveMove()).toBe(inputs[i]);
      scheduler.completeTurn();
    }

    expect(started).toEqual(inputs);
    expect(states.map((entry) => entry.move)).toEqual(inputs);
    expect(scheduler.isBusy()).toBe(false);
    expect(scheduler.getPendingCount()).toBe(0);

    // Every intermediate state equals applying the moves in order.
    let expected = createSolvedCube();
    inputs.forEach((move, index) => {
      expected = applyMoves(expected, [move]);
      expect(areCubesEqual(states[index]!.state, expected)).toBe(true);
    });
    expect(busyLog[0]).toBe(true);
    expect(busyLog[busyLog.length - 1]).toBe(false);
  });

  it('rejects pointer moves while a turn is active, so drags cannot overlap', () => {
    const { scheduler, started, states } = createHarness();
    expect(scheduler.requestMove('U', { queue: true })).toBe(true);
    expect(scheduler.requestMove('U', { queue: false })).toBe(false);
    expect(scheduler.requestMove('R', { queue: false })).toBe(false);
    expect(scheduler.getPendingCount()).toBe(0);
    expect(started).toEqual(['U']);

    scheduler.completeTurn();
    expect(areCubesEqual(states[0]!.state, applyMoves(createSolvedCube(), ['U']))).toBe(true);
    expect(scheduler.requestMove('R', { queue: false })).toBe(true);
    expect(scheduler.getActiveMove()).toBe('R');
  });

  it('handles immediate completion (reduced motion) without corrupting order', () => {
    const applied: Move[] = [];
    let state = createSolvedCube();
    const scheduler = new TurnScheduler({
      onTurnStart: () => {
        // Immediate finish, like a zero-duration animation.
        scheduler.completeTurn();
      },
      onStateChange: (next, move) => {
        state = next;
        if (move) applied.push(move);
      },
    });

    for (const move of ['R', 'U', 'F'] as Move[]) {
      scheduler.requestMove(move, { queue: true });
    }
    expect(applied).toEqual(['R', 'U', 'F']);
    expect(scheduler.isBusy()).toBe(false);
    expect(areCubesEqual(state, applyAlgorithm(createSolvedCube(), 'R U F'))).toBe(true);
  });

  it('reset clears the active turn and queue and restores the solved cube', () => {
    const { scheduler, started, states } = createHarness();
    scheduler.requestMove('R', { queue: true });
    scheduler.requestMove('U', { queue: true });
    scheduler.requestMove('F', { queue: true });
    expect(started).toEqual(['R']);

    scheduler.reset();
    expect(scheduler.isBusy()).toBe(false);
    expect(scheduler.getPendingCount()).toBe(0);
    expect(isSolved(scheduler.getState())).toBe(true);
    expect(states[states.length - 1]!.move).toBeNull();

    scheduler.completeTurn(); // no active turn: must be a no-op
    expect(isSolved(scheduler.getState())).toBe(true);
    expect(started).toEqual(['R']);
  });

  it('completeTurn without an active turn does nothing', () => {
    const { scheduler, states, busyLog } = createHarness();
    scheduler.completeTurn();
    expect(states).toHaveLength(0);
    expect(busyLog).toHaveLength(0);
    expect(isSolved(scheduler.getState())).toBe(true);
  });
});
