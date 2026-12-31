/**
 * Camera orbit state for inspecting the cube. It is independent of the cube
 * state: rotating the view never changes the mathematical cube.
 */

export interface ViewAngles {
  yaw: number;
  pitch: number;
}

export const DEFAULT_VIEW: Readonly<ViewAngles> = { yaw: 0.62, pitch: 0.48 };
export const MIN_PITCH = -1.35;
export const MAX_PITCH = 1.35;
/** Radians per pixel of drag. */
export const ROTATE_SPEED = 0.0075;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class ViewRotation {
  private yaw: number = DEFAULT_VIEW.yaw;
  private pitch: number = DEFAULT_VIEW.pitch;

  getYaw(): number {
    return this.yaw;
  }

  getPitch(): number {
    return this.pitch;
  }

  getAngles(): ViewAngles {
    return { yaw: this.yaw, pitch: this.pitch };
  }

  /** Applies a pointer drag in screen pixels (x right, y down). */
  rotateByDrag(deltaX: number, deltaY: number): void {
    this.yaw -= deltaX * ROTATE_SPEED;
    this.pitch = clamp(this.pitch + deltaY * ROTATE_SPEED, MIN_PITCH, MAX_PITCH);
  }

  reset(): void {
    this.yaw = DEFAULT_VIEW.yaw;
    this.pitch = DEFAULT_VIEW.pitch;
  }

  isDefault(): boolean {
    return this.yaw === DEFAULT_VIEW.yaw && this.pitch === DEFAULT_VIEW.pitch;
  }

  /** Camera position on a sphere around the origin. */
  getCameraPosition(radius: number): { x: number; y: number; z: number } {
    const cosPitch = Math.cos(this.pitch);
    return {
      x: radius * cosPitch * Math.sin(this.yaw),
      y: radius * Math.sin(this.pitch),
      z: radius * cosPitch * Math.cos(this.yaw),
    };
  }
}
