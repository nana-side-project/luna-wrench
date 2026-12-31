// Shared mutable game state. Modules import these objects and mutate them in place; never reassign them.
import type * as THREE from 'three';
import { RM } from '../core/env';

export type Phase = 'cold' | 'op' | 'play' | 'cine' | 'reward' | 'end';
export type HoldKind = 'dig' | 'give';

/** Progress through the chapter (the prototype's `S`). */
export interface GameState {
  phase: Phase;
  opened: boolean; // the opening has finished (or was skipped)
  p: number; // current puzzle, 1..4
  gather: boolean; // the first iron, in line, between puzzles 1 and 2 (game/line.ts): p counts the next one already, which has not begun
  lined: number; // 0: that line is still to come or under way; 1: he has been through it; 2: a game from before there was one (game/line-rules.ts)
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
  metRocket: boolean; // has seen the rocket speak: the opening's first word, or the first talk after skipping it
  heard: boolean; // puzzle 2: heard the clear signal by jumping
  echoHint: boolean;
  waited: boolean; // puzzle 3: has held "wait" at least once
  wHint: boolean;
  waiting: boolean; // puzzle 3: time is running forward this frame
  held: number; // s the clock of this puzzle's hints stood still while he gathered, ...
  heldM: number; // ... and how much of it after the match
  oldWay: boolean; // he has come near the prints that lead south, and looked after them once (story/old-way-glance.ts)
  lost: number; // s of free search since the last hint of the lost player's clock, or the last step forward (game/lost.ts)
}

export const fresh = (): GameState => ({
  phase: 'cold',
  opened: false,
  p: 1,
  gather: false,
  lined: 0,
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
  metRocket: false,
  heard: false,
  echoHint: false,
  waited: false,
  wHint: false,
  waiting: false,
  held: 0,
  heldM: 0,
  oldWay: false,
  lost: 0,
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
  tween: { from: Record<string, number>; to: Record<string, number>; t0: number; dur: number; yields?: boolean } | null;
  pull: { t0: number; dur: number; p0: number; u: number } | null; // pull-out from Bolt's eyes
  /** a scripted shot. `move` (camera/rig.ts cineShot): a true ease from where the camera was; without it the camera drifts there */
  cineCam: { pos: THREE.Vector3; look: THREE.Vector3; move?: { t0: number; dur: number; from: THREE.Vector3; fromLook: THREE.Vector3 } } | null;
  /** on the way from a scripted shot back to the following camera (camera/rig.ts releaseCine) */
  release: { t0: number; dur: number; from: THREE.Vector3; yaw: number; pitch: number; level: boolean } | null;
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
  release: null,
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
  /** 1 while text is typing */
  speaking: 0,
  /** puzzle 3: 0..1, how far Bolt has settled down to wait (crouch, camera pulls back) */
  waitK: 0,
  /** what Bolt can do where he stands (recomputed every frame by updateInteract) */
  inter: null as Interaction | null,
  /** digs far from the answer (a puzzle's own count), and all that brought up nothing, for the rotating 「何もなかった」 lines */
  farDigs: 0,
  nothings: 0,
  /** game time (s), advanced by the physics step */
  T: 0,
};

export interface Interaction {
  /** give: hand in the sand on his back; bench: open the workbench, or (raise) put it together */
  type: 'talk' | 'install' | 'dig' | 'give' | 'bench';
  /** dig: begun here, it finds the part (「ここを掘る」; the same rule as the find itself: game/dig-rules.ts) */
  here?: boolean;
  /** dig: dark sand that gives iron lies before him */
  iron?: boolean;
  /** bench: it is still a wreck, and the ship has iron enough for it */
  raise?: boolean;
}

/** Puzzle 2 signal reading; Bolt's antenna tip shows it. */
export const sig = { clear: false, rel: 0, beepT: 0, flash: 0, label: '',
  /** 「ここを掘る」 stands: no direction any more, it is under his feet */
  here: false,
  /** a ball of sand up there passes it on: heard straight, and the ball lights up with every beat (fx/throw-feel.ts) */
  ball: false };

/* ---------- settings (pause menu; kept in the save's settings block) ---------- */

export type HintSpeed = 'soon' | 'normal' | 'off';

/** Player settings. 音 stays in `lw-muted` (audio/sfx.ts); the rest is saved in SaveV2.settings. */
export const SETTINGS = {
  /** ヒントの早さ: すぐ / ふつう / なし (chapter 1: ふつう = the approved HINTS table) */
  hintSpeed: 'normal' as HintSpeed,
  /** 画面を回す速さ: scales the look sensitivity and the auto-follow rate (1 = approved numbers) */
  camSpeed: 1,
  /** 動きを減らす: forces the reduced-motion paths, in addition to the OS setting */
  reducedMotion: false,
};

/** Reduced motion is on (the OS setting, or 動きを減らす in the menu). Read it at use time, not at load. */
export const reduced = (): boolean => RM || SETTINGS.reducedMotion;

/* ---------- pause (menu, rotate notice) ---------- */

/**
 * Why the game is paused (any reason pauses). While paused the frame loop runs no game logic, playNow() stands
 * still, typed text and scripted waits hold, and on resume S.t0 and running camera tweens move on by the pause.
 */
export const PAUSE = { reasons: new Set<string>(), since: 0, total: 0 };
const resumeFns: ((ms: number) => void)[] = [];

export const isPaused = (): boolean => PAUSE.reasons.size > 0;

/** performance.now() without the time spent paused (ms). Scripted waits and the hint clock use it. */
export function playNow(): number {
  const now = performance.now();
  return now - PAUSE.total - (PAUSE.reasons.size ? now - PAUSE.since : 0);
}

/** Called with the paused milliseconds whenever the game resumes (e.g. to shift a timestamp of your own). */
export function onResume(fn: (ms: number) => void): void {
  resumeFns.push(fn);
}

/** Start or end one reason for pausing. The game resumes when no reason is left. */
export function setPaused(reason: string, on: boolean): void {
  const was = PAUSE.reasons.size > 0;
  if (on) PAUSE.reasons.add(reason);
  else PAUSE.reasons.delete(reason);
  const is = PAUSE.reasons.size > 0;
  if (!was && is) PAUSE.since = performance.now();
  else if (was && !is) {
    const ms = performance.now() - PAUSE.since;
    PAUSE.total += ms;
    // the puzzle clocks (chapter 1 hint ladders) and running camera moves skip the paused time
    S.t0 += ms;
    if (OP.tween) OP.tween.t0 += Math.min(ms, performance.now() - OP.tween.t0); // one begun during the pause
    if (OP.pull) OP.pull.t0 += ms;
    if (OP.cineCam?.move) OP.cineCam.move.t0 += ms;
    if (OP.release) OP.release.t0 += ms;
    for (const f of resumeFns) f(ms);
  }
}
