// Raw input state shared by the input handlers, the controller, the camera and puzzle 3.
// A leaf module (no game imports), so anything can read it without import cycles.

/** Keys currently held, lower-case `KeyboardEvent.key` values (' ' for space). */
export const keys = new Set<string>();

/** Virtual joystick: x right, y forward, each -1..1. */
export const joy = { x: 0, y: 0, id: null as number | null };

export const IN = {
  /** touch "jump" tapped this frame */
  jumpQueued: false,
  /** seconds left in which a jump press still counts (pressed just before landing) */
  jumpBuf: 0,
  /** performance.now() when the player last moved the camera by hand */
  camManualT: 0,
  /** a finger (or the mouse button) lies on the picture, by which he turns the view */
  looking: false,
  /** E (or the touch action button) is held */
  eHeld: false,
  /** the touch action button is held */
  actHeld: false,
  /** the touch "wait" button is held (puzzle 3) */
  waitHeld: false,
  /** performance.now() when the portrait rotate notice paused the game (0 = not paused) */
  rotPaused: 0,
};

/** He pushes the stick, or its keys. */
export const steering = (): boolean => Math.hypot(joy.x, joy.y) > 0.1 || ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some((k) => keys.has(k));

/** Touch controls are in use (first touch, or a coarse pointer). */
export const touch = { mode: false };

/**
 * Chapter 2 on: the action button and E go to the chapter's interactions first (game/interact.ts keeps chapter 1's
 * talk/dig/install). down() returns true when it took the press.
 */
export const actHooks = {
  down: (): boolean => false,
  up: (): void => {},
  /** the view's button and F: true when the chapter has something else to do with it just now */
  second: (): boolean => false,
};

/**
 * What makes him stand where he is although the stick is pushed: the open bench, a throw he aims. Each adds its own
 * question here once (actors/controller.ts asks them).
 */
export const standStill: (() => boolean)[] = [];
