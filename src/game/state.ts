// Shared mutable game state. Modules import these objects and mutate them in place; never reassign them.
import type * as THREE from 'three';

export type Phase = 'cold' | 'op' | 'play' | 'cine' | 'reward' | 'end';
export type HoldKind = 'dig' | 'install';

/** Progress through the chapter (the prototype's `S`). */
export interface GameState {
  phase: Phase;
  opened: boolean; // the opening has finished (or was skipped)
  p: number; // current puzzle, 1..4
  matched: boolean; // the puzzle's clue is solved; the part can be dug out
  found: boolean; // the part is dug up
  carry: boolean; // Bolt is carrying it
  done: boolean; // the chapter is over
  t0: number; // performance.now() when the current puzzle started
  tMatch: number; // seconds into the puzzle when it was matched
  times: number[]; // seconds each puzzle took
  hints: number; // hints given, for the end card
  hintLv: number;
  fHint: boolean;
  talkN: number;
  heard: boolean; // puzzle 2: heard the clear signal by jumping
  echoHint: boolean;
  waited: boolean; // puzzle 3: has held "wait" at least once
  wHint: boolean;
  waiting: boolean; // puzzle 3: time is running forward this frame
}

export const fresh = (): GameState => ({
  phase: 'cold',
  opened: false,
  p: 1,
  matched: false,
  found: false,
  carry: false,
  done: false,
  t0: 0,
  tMatch: 0,
  times: [0, 0, 0, 0],
  hints: 0,
  hintLv: 0,
  fHint: false,
  talkN: 0,
  heard: false,
  echoHint: false,
  waited: false,
  wHint: false,
  waiting: false,
});

export const S: GameState = fresh();

/** Reset S in place (optionally from saved data). */
export function resetState(data?: Partial<GameState>): void {
  Object.assign(S, fresh(), data || {});
}

/** Opening and cutscene control (the prototype's `OP`). */
export interface OpeningState {
  press: boolean;
  canMove: boolean;
  lock: boolean; // camera look is locked
  tween: { from: Record<string, number>; to: Record<string, number>; t0: number; dur: number } | null;
  pull: { t0: number; dur: number; p0: number; u: number } | null; // pull-out from Bolt's eyes
  cineCam: { pos: THREE.Vector3; look: THREE.Vector3 } | null;
  snap: boolean; // place the camera at once next frame
  watchJump: boolean;
  jumped: boolean;
  touchOK: boolean;
  actLabel: string;
}

export const OP: OpeningState = {
  press: false,
  canMove: false,
  lock: false,
  tween: null,
  pull: null,
  cineCam: null,
  snap: false,
  watchJump: false,
  jumped: false,
  touchOK: false,
  actLabel: '',
};

/** Frame-to-frame values several systems read (the prototype's loose `let`s). */
export const G = {
  /** Mira's voice level: 0 one word, 1 three words, 2 sentences, 3 conversation (changes her blip sound) */
  mlv: 0,
  /** what E is being held for, and for how long (real seconds) */
  holdKind: null as HoldKind | null,
  holdT: 0,
  repairing: 0,
  /** 1 while text is typing */
  speaking: 0,
  /** puzzle 3: 0..1, how far Bolt has settled down to wait (crouch, camera pulls back) */
  waitK: 0,
  /** what Bolt can do where he stands (recomputed every frame by updateInteract) */
  inter: null as Interaction | null,
  /** digs far from the answer, for the rotating 「何もなかった」 lines */
  farDigs: 0,
  /** game time (s), advanced by the physics step */
  T: 0,
};

export interface Interaction {
  type: 'talk' | 'install' | 'dig';
  near?: boolean;
}

/** Puzzle 2 signal reading; Bolt's antenna tip shows it. */
export const sig = { clear: false, rel: 0, beepT: 0, flash: 0, label: '' };
