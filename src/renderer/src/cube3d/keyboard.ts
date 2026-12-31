import type { Move, MoveFace } from '../../../engine';

/**
 * Cube keyboard mapping:
 * - U, D, L, R, F, B: turn that face clockwise.
 * - Shift + letter: turn that face counterclockwise (prime).
 * - Press the same key twice for a double turn (for example R then R = R2).
 *
 * Ctrl, Alt and Meta are ignored so operating-system and browser shortcuts
 * keep working. Key repeat is ignored. Typing in form fields never turns the cube.
 */

const KEY_TO_FACE: Record<string, MoveFace> = {
  u: 'U',
  d: 'D',
  l: 'L',
  r: 'R',
  f: 'F',
  b: 'B',
};

export interface MoveKeyInput {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  repeat: boolean;
  target: EventTarget | null;
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable === true
  );
}

/** Returns the move for a key event, or null when the key is not a cube control. */
export function moveFromKeyInput(input: MoveKeyInput): Move | null {
  if (input.repeat || input.ctrlKey || input.altKey || input.metaKey) {
    return null;
  }
  if (isEditableTarget(input.target)) {
    return null;
  }
  const face = KEY_TO_FACE[input.key.toLowerCase()];
  if (!face) {
    return null;
  }
  return (input.shiftKey ? `${face}'` : face) as Move;
}

/** Accepts a DOM or React keyboard event. */
export function moveFromKeyboardEvent(event: {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  repeat: boolean;
  target: EventTarget | null;
}): Move | null {
  return moveFromKeyInput(event);
}
