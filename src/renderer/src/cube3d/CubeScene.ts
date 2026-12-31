import * as THREE from 'three';

import {
  createSolvedCube,
  type CubeState,
  type FaceLetter,
  type Move,
  type MoveFace,
} from '../../../engine';
import { CubeModel } from './CubeModel';
import { FACE_NORMALS, resolveFaceTurn, type Vec3 } from './faceTurn';
import { readCubePalette } from './palette';
import { TurnScheduler } from './turnScheduler';
import { ViewRotation } from './viewRotation';

/**
 * Interactive 3D cube view.
 *
 * - Left-drag on a sticker turns that face (one move per drag).
 * - Left-drag on the background, or right-drag anywhere, rotates the view.
 * - Keyboard moves go through the panel and are queued by TurnScheduler.
 *
 * The cube stays axis-aligned in world space; the camera orbits around it.
 * This keeps the cube's mathematical coordinates equal to world coordinates.
 */

export interface CubeSceneOptions {
  initialState?: CubeState;
  /** When false, pointer drags only rotate the view; face turns are off (design preview). */
  allowFaceTurns?: boolean;
  onStateChange?: (state: CubeState, move: Move | null) => void;
  onBusyChange?: (busy: boolean) => void;
}

interface ActiveTurn {
  pivot: THREE.Group;
  axis: THREE.Vector3;
  targetAngle: number;
  duration: number;
  startTime: number;
}

type DragState =
  | { kind: 'none' }
  | { kind: 'view'; pointerId: number; lastX: number; lastY: number }
  | {
      kind: 'face';
      pointerId: number;
      startX: number;
      startY: number;
      face: MoveFace;
      point: Vec3;
      triggered: boolean;
    };

const CAMERA_RADIUS = 10.8;
const CAMERA_FOV = 30;
const DRAG_THRESHOLD_PX = 8;
const TURN_DURATION_MS = 190;
const HALF_TURN_DURATION_MS = 250;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function turnAngle(move: Move): number {
  if (move.endsWith("'")) {
    return Math.PI / 2;
  }
  if (move.endsWith('2')) {
    return Math.PI;
  }
  return -Math.PI / 2;
}

export class CubeScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly model: CubeModel;
  private readonly scheduler: TurnScheduler;
  private readonly view = new ViewRotation();
  private readonly options: CubeSceneOptions;
  private readonly resizeObserver: ResizeObserver;
  private readonly reducedMotion: boolean;
  private readonly allowFaceTurns: boolean;

  private drag: DragState = { kind: 'none' };
  private activeTurn: ActiveTurn | null = null;
  private animationFrame: number | null = null;
  private disposed = false;

  constructor(container: HTMLElement, options: CubeSceneOptions = {}) {
    this.container = container;
    this.options = options;
    this.allowFaceTurns = options.allowFaceTurns ?? true;
    this.reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const palette = readCubePalette();
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.domElement.className = 'cube-canvas';
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 100);
    this.model = new CubeModel(options.initialState ?? createSolvedCube(), palette);
    this.scene.add(this.model.group);

    const ambient = new THREE.AmbientLight(0xffffff, 1.45);
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(5, 8, 6);
    const fill = new THREE.DirectionalLight(0xffffff, 0.85);
    fill.position.set(-6, -3, -5);
    this.scene.add(ambient, key, fill);

    this.scheduler = new TurnScheduler(
      {
        onTurnStart: (move) => this.startTurn(move),
        onStateChange: (state, move) => {
          this.model.update(state);
          this.options.onStateChange?.(state, move);
          this.render();
        },
        onBusyChange: (busy) => this.options.onBusyChange?.(busy),
      },
      options.initialState ?? createSolvedCube(),
    );

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointercancel', this.handlePointerUp);
    canvas.addEventListener('contextmenu', this.handleContextMenu);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.handleResize();
  }

  /** Queues a keyboard move. Moves run one at a time in order. */
  enqueueMove(move: Move): void {
    if (this.disposed || !this.allowFaceTurns) {
      return;
    }
    this.scheduler.requestMove(move, { queue: true });
  }

  /** Returns the camera to the default viewing position. */
  resetView(): void {
    this.view.reset();
    this.updateCamera();
    this.render();
  }

  /** Cancels any turn in progress and restores the given cube state (solved by default). */
  resetCube(state: CubeState = createSolvedCube()): void {
    this.setCubeState(state);
  }

  /** Cancels any turn in progress and shows the given state without animation. */
  setCubeState(state: CubeState): void {
    if (this.disposed) {
      return;
    }
    this.cancelAnimation();
    if (this.activeTurn) {
      this.model.finishLayerTurn(this.activeTurn.pivot);
      this.activeTurn = null;
    }
    this.scheduler.reset(state);
    this.render();
  }

  /**
   * Shows an Own Design sticker layout, including empty stickers. Used by the
   * design preview, where face turns are disabled. Pass null to show the
   * scheduler state again.
   */
  setDisplayFacelets(stickers: readonly (FaceLetter | null)[] | null): void {
    if (this.disposed) {
      return;
    }
    if (stickers === null) {
      this.model.update(this.scheduler.getState());
    } else {
      this.model.updateDisplayFacelets(stickers);
    }
    this.render();
  }

  getCubeState(): CubeState {
    return this.scheduler.getState();
  }

  isBusy(): boolean {
    return this.scheduler.isBusy();
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.cancelAnimation();
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointercancel', this.handlePointerUp);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
    this.model.dispose();
    this.renderer.dispose();
    canvas.remove();
  }

  // ---------- Turn animation ----------

  private startTurn(move: Move): void {
    if (this.disposed) {
      return;
    }
    const face = move[0] as MoveFace;
    const normal = FACE_NORMALS[face];
    const pivot = this.model.beginLayerTurn(face);
    const duration = this.reducedMotion
      ? 0
      : move.endsWith('2')
        ? HALF_TURN_DURATION_MS
        : TURN_DURATION_MS;

    this.activeTurn = {
      pivot,
      axis: new THREE.Vector3(normal.x, normal.y, normal.z),
      targetAngle: turnAngle(move),
      duration,
      startTime: performance.now(),
    };

    if (duration === 0) {
      this.finishTurn();
      return;
    }
    this.render();
    this.animationFrame = requestAnimationFrame(this.tickAnimation);
  }

  private readonly tickAnimation = (now: number): void => {
    const turn = this.activeTurn;
    if (!turn) {
      return;
    }
    const progress = Math.min(1, (now - turn.startTime) / turn.duration);
    const angle = turn.targetAngle * easeOutCubic(progress);
    turn.pivot.quaternion.setFromAxisAngle(turn.axis, angle);
    this.render();

    if (progress >= 1) {
      this.finishTurn();
      return;
    }
    this.animationFrame = requestAnimationFrame(this.tickAnimation);
  };

  private finishTurn(): void {
    const turn = this.activeTurn;
    if (!turn) {
      return;
    }
    this.animationFrame = null;
    this.activeTurn = null;
    turn.pivot.quaternion.identity();
    this.model.finishLayerTurn(turn.pivot);
    // completeTurn applies the move to the math state and calls our
    // onStateChange, which updates the model colours and notifies React.
    this.scheduler.completeTurn();
    this.render();
  }

  private cancelAnimation(): void {
    if (this.animationFrame !== null) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }
  }

  // ---------- Pointer interaction ----------

  private readonly handleContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (this.disposed || this.drag.kind !== 'none') {
      return;
    }

    // Right or middle button always rotates the view, never a face.
    // During design previews every drag rotates the view so the design is safe.
    if (event.button !== 0 || !this.allowFaceTurns) {
      this.beginViewDrag(event);
      return;
    }

    if (this.scheduler.isBusy()) {
      return;
    }

    const hit = this.pickSticker(event);
    if (!hit) {
      this.beginViewDrag(event);
      return;
    }

    event.preventDefault();
    this.container.focus({ preventScroll: true });
    this.renderer.domElement.setPointerCapture(event.pointerId);
    this.drag = {
      kind: 'face',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      face: hit.face,
      point: hit.point,
      triggered: false,
    };
  };

  private beginViewDrag(event: PointerEvent): void {
    event.preventDefault();
    this.container.focus({ preventScroll: true });
    this.renderer.domElement.setPointerCapture(event.pointerId);
    this.renderer.domElement.style.cursor = 'grabbing';
    this.drag = {
      kind: 'view',
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
    };
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    const drag = this.drag;
    if (drag.kind === 'none' || drag.pointerId !== event.pointerId) {
      return;
    }

    if (drag.kind === 'view') {
      this.view.rotateByDrag(event.clientX - drag.lastX, event.clientY - drag.lastY);
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      this.updateCamera();
      this.render();
      return;
    }

    if (drag.triggered) {
      return;
    }

    const dragX = event.clientX - drag.startX;
    const dragY = event.clientY - drag.startY;
    if (Math.hypot(dragX, dragY) < DRAG_THRESHOLD_PX) {
      return;
    }

    this.camera.updateMatrixWorld();
    const cameraRight = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const cameraUp = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);

    const move = resolveFaceTurn({
      face: drag.face,
      point: drag.point,
      dragX,
      dragY,
      cameraRight,
      cameraUp,
    });

    // One drag gives one turn. A pointer turn is rejected if a turn is active.
    drag.triggered = true;
    this.scheduler.requestMove(move, { queue: false });
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.drag.kind === 'none' || this.drag.pointerId !== event.pointerId) {
      return;
    }
    if (this.renderer.domElement.hasPointerCapture(event.pointerId)) {
      this.renderer.domElement.releasePointerCapture(event.pointerId);
    }
    this.renderer.domElement.style.cursor = 'grab';
    this.drag = { kind: 'none' };
  };

  private pickSticker(event: PointerEvent): { face: MoveFace; point: Vec3 } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return null;
    }
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.scene.updateMatrixWorld();
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, this.camera);
    const intersections = raycaster.intersectObjects([...this.model.getStickerMeshes()], false);
    const hit = intersections[0];
    if (!hit) {
      return null;
    }
    const face = hit.object.userData.face as MoveFace | undefined;
    if (!face) {
      return null;
    }
    return {
      face,
      point: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
    };
  }

  // ---------- Camera and render ----------

  private updateCamera(): void {
    const position = this.view.getCameraPosition(CAMERA_RADIUS);
    this.camera.position.set(position.x, position.y, position.z);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
  }

  private handleResize(): void {
    if (this.disposed) {
      return;
    }
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.updateCamera();
    this.render();
  }

  private render(): void {
    if (this.disposed) {
      return;
    }
    this.camera.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
  }
}
