// Cinematic sequencer (chapter2.md 2.1, 7.3, 9 #17): the opening's step()/OPSKIP generalised for every cinematic
// from chapter 2 on. A sequence is an async function of steps (shot, say, cue, play(until), tween, wait):
//   await runSequence({ id: 'c2-m1', skipFirst: true, onSkip: () => m1FromHeadlight() }, async (q) => {
//     q.shot({ x: 3.6, y: 2.6, z: 2.6 }, { x: 0, y: 1, z: 0 }, { cut: true });
//     await q.say('……あ。目、あいた。', { who: 'yui' });
//     await q.play(() => nearWindow(), { t: '窓のユイのところまで歩く', p: '' });
//   });
// - Hold-1 s skip: on the first viewing only where the cinematic allows it, and then only after 3 s; once it has
//   been seen to the end (its checkpoint), at once; a cinematic started before but never finished (the game was
//   closed mid-way, 7.3) after 3 s on its second viewing. A skip makes every pending step end, then onSkip runs.
// - Reduced motion: shots and tweens cut; waits last at most 60 ms (like delay()). q.hold() keeps its full time: a short
//   movie (movie: true, story/movies) is never shorter for whoever wants less movement.
// - q.press(): the player may hold or tap something; it goes on by itself, and nothing is ever failed.
// - Waits count play time: the pause menu holds a sequence where it is.
// - At its end (watched or skipped) it is marked seen and a checkpoint save is requested; a game closed in the middle
//   resumes from the start of the sequence (the chapter's resume() runs it again).
import { SEQ } from '../config/tuning';
import { V } from '../core/three-helpers';
import { camera } from '../render/renderer';
import { tweenCam } from '../camera/rig';
import { OP, S, isPaused, playNow, reduced, setPaused } from '../game/state';
import { touch } from '../input/controls';
import { registerSave, registerSaveExt, requestSave } from '../game/save';
import type { Goal } from '../ui/hud';
import { hideCue, renderGoal, showCue } from '../ui/hud';
import { clearSub } from '../ui/text';
import type { Speaker } from './speech';
import { fastText } from './timing';
import { clearVoice, sayLine } from '../ui/mira-voice';

/** Thrown into a sequence's pending steps when it is skipped (caught by runSequence). */
export class SeqSkip extends Error {}

export interface SequenceOpts {
  /** checkpoint id, kept in the save's `seen` list ('c2-T', 'c2-M1', 'c2-R' ...) */
  id: string;
  /** the first viewing may be skipped (after 3 s); otherwise only once it has been seen */
  skipFirst?: boolean;
  /** never skippable */
  noSkip?: boolean;
  /** request a checkpoint save at the end (default true) */
  checkpoint?: boolean;
  /** a short movie: the HUD and the touch controls are away, and Bolt counts as beside the ship */
  movie?: boolean;
  /** watched again from the menu: may be skipped at once, and leaves no trace in the save */
  again?: boolean;
  /** after a skip (e.g. M1 resumes at M1-11, which always shows) */
  onSkip?: () => void | Promise<void>;
}

type Pt = { x: number; y: number; z: number };
type CamKey = 'yaw' | 'pitch' | 'dist' | 'fpPitch';

export interface SeqCtx {
  readonly id: string;
  /** wait ms of play time (reduced motion: at most 60 ms) */
  wait(ms: number): Promise<void>;
  /** wait ms of play time in full, also with reduced motion: time to see and to read */
  hold(ms: number): Promise<void>;
  /** offer a press; resolves with whether the player did it. See PressOpts */
  press(o: PressOpts): Promise<boolean>;
  /** wait until fn() holds */
  until(fn: () => boolean): Promise<void>;
  /** a story line through Mira's voice queue (Yui with who: 'yui') */
  say(text: string, o?: { who?: Speaker; speed?: number; hesitate?: boolean }): Promise<void>;
  /** the centre cue (null hides it) */
  cue(html: string | null): void;
  /** a fixed camera shot (eased; cut with reduced motion or cut: true); null gives the camera back */
  shot(pos: Pt | null, look?: Pt, o?: { cut?: boolean }): void;
  /** ease the follow camera (yaw/pitch/dist/fpPitch) over ms (cut with reduced motion) */
  tween(to: Partial<Record<CamKey, number>>, ms: number): Promise<void>;
  /** a playable shot: the player moves until fn() holds (S.phase 'play'); goal shows in the goal panel */
  play(fn: () => boolean, goal?: Goal | null): Promise<void>;
}

export interface PressOpts {
  /** what the offer says, e.g. the verb with 「長押しで」 */
  label: string;
  /** seconds to hold; 0: a tap is enough */
  secs: number;
  /** ms after which it goes on by itself */
  auto: number;
  /** it lasts the whole of `auto`, pressed or not, and the player may hold on as long as he likes */
  stay?: boolean;
}
/** The offer on screen, for the movie that made it: held now, and for how many seconds so far. */
export const pressState = { on: false, held: false, t: 0, secs: 0, done: false };
/** What holds it down: a finger or mouse button anywhere on the picture, or E / Space. */
export const pressHold = { pointer: false, key: false };
let pressEl: HTMLElement | null = null;
function pressLabel(text: string | null): void {
  if (!pressEl) {
    if (text === null) return;
    pressEl = document.createElement('div');
    pressEl.className = 'mv-press box';
    document.getElementById('stage')?.appendChild(pressEl);
  }
  pressEl.hidden = text === null;
  if (text !== null) {
    pressEl.innerHTML = `<span class="ring"></span>${touch.mode ? '' : '<kbd>E</kbd>'}<span></span>`;
    pressEl.lastElementChild!.textContent = text;
  }
}
function tickPress(rdt: number): void {
  const p = pressState;
  if (!p.on) return;
  p.held = pressHold.pointer || pressHold.key;
  if (p.held) {
    p.t += rdt;
    if (p.t >= p.secs) p.done = true;
  } else if (!p.done) p.t = Math.max(0, p.t - rdt * 2);
  pressEl?.style.setProperty('--p', Math.min(100, Math.round((p.secs > 0 ? p.t / p.secs : +p.done) * 100)) + '%');
  pressEl?.classList.toggle('held', p.held);
  pressEl?.classList.toggle('done', p.done);
}

/**
 * The running sequence (null id = none). goal: the goal panel during a playable shot. replay: it was started before
 * (and not seen to the end), so it may be skipped after 3 s like a skipFirst one. again: a movie watched once more from
 * the menu, which must not touch the save.
 */
export const seqState = { id: null as string | null, t0: 0, skipFirst: false, noSkip: false, skipped: false, holdT: 0, playing: false, replay: false, movie: false, again: false, goal: null as Goal | null };

/** Cinematics watched to the end (the save's `seen`). */
export const seen = new Set<string>();
export const isSeen = (id: string): boolean => seen.has(id);
registerSave('seen', {
  save: () => [...seen],
  load: (v) => {
    seen.clear();
    for (const id of v) seen.add(id);
  },
});

/** Cinematics started at least once (saved under ext.seqStarted): a second viewing may be skipped after 3 s. */
export const started = new Set<string>();
registerSaveExt('seqStarted', {
  save: () => [...started],
  load: (v) => {
    started.clear();
    if (Array.isArray(v)) for (const id of v) if (typeof id === 'string') started.add(id);
  },
});

/** The last checkpoint reached (the save's `checkpoint`): by default the id of the last sequence that ended. */
export const checkpoint = { id: '' };
registerSave('checkpoint', {
  save: () => checkpoint.id,
  load: (v) => {
    checkpoint.id = v;
  },
});

/** The chapter decides what a checkpoint means (which cinematic or puzzle comes next); it gets each sequence id. */
export const seqHooks = {
  onCheckpoint: (id: string): void => {
    checkpoint.id = id;
  },
};

/** May the running sequence be skipped right now? */
export function canSkip(): boolean {
  if (!seqState.id || seqState.noSkip || seqState.skipped) return false;
  if (seqState.again || seen.has(seqState.id)) return true;
  return (seqState.skipFirst || seqState.replay) && playNow() - seqState.t0 >= SEQ.firstSkipAfter * 1000;
}

/** The skip control is held (the 「長押しで飛ばす」 button or the Enter key). */
export const skipHold = { pointer: false, key: false };

let skipEl: HTMLButtonElement | null = null;
/** The skip button's place: worked out again only when something it avoids changed (not every frame). */
const skipPlace = { dirty: true, p: -1 };
/** The goal panel or the widget slot moved or changed size: place the skip button again. */
export function skipLayoutDirty(): void {
  skipPlace.dirty = true;
}
function skipButton(): HTMLButtonElement {
  if (skipEl) return skipEl;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ch2-skip';
  b.hidden = true;
  b.innerHTML = '<span class="ch2-skip-ring"></span><span>長押しで飛ばす</span>';
  const down = (e: Event): void => {
    e.preventDefault();
    skipHold.pointer = true;
  };
  const up = (): void => {
    skipHold.pointer = false;
  };
  b.addEventListener('pointerdown', down);
  (['pointerup', 'pointercancel', 'pointerleave'] as const).forEach((n) => b.addEventListener(n, up));
  document.getElementById('stage')?.appendChild(b);
  skipEl = b;
  if (typeof ResizeObserver !== 'undefined') {
    const goal = document.querySelector('.hud .goal');
    if (goal) new ResizeObserver(skipLayoutDirty).observe(goal);
  }
  window.addEventListener('resize', skipLayoutDirty);
  return b;
}

const rectIf = (el: HTMLElement | null): DOMRect | null => {
  if (!el || el.hidden || el.closest('[hidden]')) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
};
/** Top right, under the goal panel, and under the widget slot too when the slot sits in its column. */
function placeSkip(b: HTMLButtonElement): void {
  b.style.top = '';
  const br = b.getBoundingClientRect(), stage = b.offsetParent?.getBoundingClientRect();
  const goal = rectIf(document.querySelector<HTMLElement>('.hud .goal'));
  if (!goal || !stage) return;
  let top = goal.bottom + 8;
  const w = rectIf(document.querySelector<HTMLElement>('.ch2-widget'));
  if (w && w.left < br.right && br.left < w.right && w.top < top + br.height && top < w.bottom) top = w.bottom + 8;
  b.style.top = Math.round(top - stage.top) + 'px';
}

/** Per frame (real seconds): the skip button's visibility, the hold ring, and the skip itself. */
export function tickSequencer(rdt: number): void {
  tickPress(rdt);
  if (!skipEl && !seqState.id) return;
  const b = skipButton();
  const ok = canSkip() && !isPaused();
  if (b.hidden === ok) {
    b.hidden = !ok;
    if (ok) skipPlace.dirty = true;
  }
  if (!ok) {
    seqState.holdT = 0;
    setRing(b, 0);
    return;
  }
  if (skipPlace.dirty) {
    skipPlace.dirty = false;
    placeSkip(b);
  }
  if (skipHold.pointer || skipHold.key) seqState.holdT += rdt;
  else seqState.holdT = 0;
  setRing(b, Math.min(100, Math.round((seqState.holdT / SEQ.skipHold) * 100)));
  if (seqState.holdT >= SEQ.skipHold) skipSequence();
}
/** The hold ring (written only when its whole percent changes). */
function setRing(b: HTMLButtonElement, p: number): void {
  if (p === skipPlace.p) return;
  skipPlace.p = p;
  b.style.setProperty('--p', p + '%');
}

const skipWaiters: (() => void)[] = [];
/** Skip the running sequence now (the hold did it, or a test hook). */
export function skipSequence(): void {
  if (!seqState.id || seqState.skipped) return;
  seqState.skipped = true;
  seqState.holdT = 0;
  skipHold.pointer = skipHold.key = false;
  for (const f of skipWaiters.splice(0)) f();
}
const onSkipP = (): Promise<void> => new Promise((r) => skipWaiters.push(r));

const check = (): void => {
  if (seqState.skipped) throw new SeqSkip();
};

function waitPlay(ms: number): Promise<void> {
  const lim = reduced() ? Math.min(ms, SEQ.reducedWait) : ms;
  return holdPlay(lim);
}
function holdPlay(lim: number): Promise<void> {
  return new Promise((res) => {
    const t0 = playNow();
    const chk = (): void => {
      if (seqState.skipped || (!isPaused() && playNow() - t0 >= lim)) res();
      else setTimeout(chk, Math.max(1, Math.min(100, lim - (playNow() - t0))));
    };
    chk();
  });
}
function untilPlay(fn: () => boolean): Promise<void> {
  return new Promise((res) => {
    const chk = (): void => {
      if (seqState.skipped || (!isPaused() && fn())) res();
      else setTimeout(chk, 50);
    };
    chk();
  });
}

/** The browser tests' fast pace (__lw.fastText) shortens every wait; a player never gets it. */
const full = (ms: number): number => (fastText.on && reduced() ? Math.min(ms, SEQ.reducedWait) : ms);
function endPress(): void {
  pressState.on = pressState.held = false;
  pressLabel(null);
}

function makeCtx(id: string): SeqCtx {
  return {
    id,
    async wait(ms) {
      check();
      await waitPlay(ms);
      check();
    },
    async hold(ms) {
      check();
      await holdPlay(full(ms));
      check();
    },
    async press(o) {
      check();
      Object.assign(pressState, { on: true, held: false, t: 0, secs: o.secs, done: false });
      pressHold.pointer = pressHold.key = false;
      pressLabel(o.label);
      const t0 = playNow(), auto = full(o.auto);
      await untilPlay(() => playNow() - t0 >= auto || (!o.stay && pressState.done));
      const did = pressState.done;
      endPress();
      check();
      return did;
    },
    async until(fn) {
      check();
      await untilPlay(fn);
      check();
    },
    async say(text, o) {
      check();
      await Promise.race([sayLine({ text, prio: 'story', who: o?.who, speed: o?.speed, hesitate: o?.hesitate }), onSkipP()]);
      check();
    },
    cue(html) {
      check();
      if (html) showCue(html);
      else hideCue();
    },
    shot(pos, look, o) {
      check();
      if (!pos) {
        OP.cineCam = null;
        return;
      }
      const p = V(pos.x, pos.y, pos.z), l = look ? V(look.x, look.y, look.z) : V(pos.x, pos.y, pos.z - 1);
      OP.cineCam = { pos: p, look: l };
      if (o?.cut || reduced()) {
        camera.position.copy(p);
        camera.lookAt(l);
      }
    },
    async tween(to, ms) {
      check();
      tweenCam(to, reduced() ? 1 : ms);
      await waitPlay(reduced() ? 0 : ms);
      check();
    },
    async play(fn, goal) {
      check();
      seqState.playing = true;
      seqState.goal = goal ?? null;
      S.phase = 'play';
      renderGoal();
      try {
        await untilPlay(fn);
      } finally {
        seqState.playing = false;
        seqState.goal = null;
        if (S.phase === 'play') S.phase = 'cine';
        renderGoal();
      }
      check();
    },
  };
}

/**
 * Run a cinematic. Resolves 'done' (watched to the end) or 'skipped' (after onSkip has run). Either way it is marked
 * seen and, unless checkpoint is false, a checkpoint save is requested with its id.
 */
export async function runSequence(opts: SequenceOpts, body: (q: SeqCtx) => Promise<void>): Promise<'done' | 'skipped'> {
  const replay = started.has(opts.id) && !seen.has(opts.id);
  Object.assign(seqState, { id: opts.id, t0: playNow(), skipFirst: !!opts.skipFirst, noSkip: !!opts.noSkip, skipped: false, holdT: 0, playing: false, replay, movie: !!opts.movie, again: !!opts.again, goal: null });
  if (!opts.again && !started.has(opts.id)) {
    started.add(opts.id);
    requestSave(); // a game closed mid-way may skip it after 3 s next time (7.3)
  }
  S.phase = 'cine';
  const stageEl = document.getElementById('stage');
  stageEl?.classList.add('ch2-seq');
  stageEl?.classList.toggle('movie', !!opts.movie);
  // a movie waits for whoever looks away: behind another app or a call it stands still
  const away = (): void => setPaused('away', document.hidden);
  if (opts.movie) document.addEventListener('visibilitychange', away);
  let result: 'done' | 'skipped' = 'done';
  try {
    await body(makeCtx(opts.id));
  } catch (e) {
    if (!(e instanceof SeqSkip)) {
      if (!opts.movie) throw e;
      console.error(e); // a movie that breaks must never block the story
    }
    result = 'skipped';
  } finally {
    document.removeEventListener('visibilitychange', away);
    if (opts.movie) setPaused('away', false);
    endPress();
  }
  if (result === 'skipped') {
    clearVoice(); // the cinematic's queued lines go with it
    clearSub();
    hideCue();
  }
  seqState.id = null;
  seqState.movie = seqState.again = false;
  for (const f of skipWaiters.splice(0)) f();
  seqState.playing = false;
  seqState.goal = null;
  if (skipEl) skipEl.hidden = true;
  stageEl?.classList.remove('ch2-seq', 'movie');
  if (result === 'skipped' && opts.onSkip) await opts.onSkip();
  if (!opts.again) seen.add(opts.id);
  OP.cineCam = null;
  if (S.phase === 'cine') S.phase = 'play';
  if (opts.checkpoint !== false && !opts.again) {
    seqHooks.onCheckpoint(opts.id);
    requestSave();
  }
  renderGoal();
  return result;
}
