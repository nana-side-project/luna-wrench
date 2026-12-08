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
// - Reduced motion: shots and tweens cut; waits last at most 60 ms (like delay()).
// - Waits count play time: the pause menu holds a sequence where it is.
// - At its end (watched or skipped) it is marked seen and a checkpoint save is requested; a game closed in the middle
//   resumes from the start of the sequence (the chapter's resume() runs it again).
import { SEQ } from '../config/tuning';
import { V } from '../core/three-helpers';
import { camera } from '../render/renderer';
import { tweenCam } from '../camera/rig';
import { OP, S, isPaused, playNow, reduced } from '../game/state';
import { registerSave, registerSaveExt, requestSave } from '../game/save';
import type { Goal } from '../ui/hud';
import { hideCue, renderGoal, showCue } from '../ui/hud';
import { clearSub } from '../ui/text';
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
  /** after a skip (e.g. M1 resumes at M1-11, which always shows) */
  onSkip?: () => void | Promise<void>;
}

type Pt = { x: number; y: number; z: number };
type CamKey = 'yaw' | 'pitch' | 'dist' | 'fpPitch';

export interface SeqCtx {
  readonly id: string;
  /** wait ms of play time (reduced motion: at most 60 ms) */
  wait(ms: number): Promise<void>;
  /** wait until fn() holds */
  until(fn: () => boolean): Promise<void>;
  /** a story line through Mira's voice queue (Yui with who: 'yui') */
  say(text: string, o?: { who?: 'mira' | 'yui'; speed?: number }): Promise<void>;
  /** the centre cue (null hides it) */
  cue(html: string | null): void;
  /** a fixed camera shot (eased; cut with reduced motion or cut: true); null gives the camera back */
  shot(pos: Pt | null, look?: Pt, o?: { cut?: boolean }): void;
  /** ease the follow camera (yaw/pitch/dist/fpPitch) over ms (cut with reduced motion) */
  tween(to: Partial<Record<CamKey, number>>, ms: number): Promise<void>;
  /** a playable shot: the player moves until fn() holds (S.phase 'play'); goal shows in the goal panel */
  play(fn: () => boolean, goal?: Goal | null): Promise<void>;
}

/**
 * The running sequence (null id = none). goal: the goal panel during a playable shot. replay: it was started before
 * (and not seen to the end), so it may be skipped after 3 s like a skipFirst one.
 */
export const seqState = { id: null as string | null, t0: 0, skipFirst: false, noSkip: false, skipped: false, holdT: 0, playing: false, replay: false, goal: null as Goal | null };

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
  if (seen.has(seqState.id)) return true;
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

function makeCtx(id: string): SeqCtx {
  return {
    id,
    async wait(ms) {
      check();
      await waitPlay(ms);
      check();
    },
    async until(fn) {
      check();
      await untilPlay(fn);
      check();
    },
    async say(text, o) {
      check();
      await Promise.race([sayLine({ text, prio: 'story', who: o?.who, speed: o?.speed }), onSkipP()]);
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
  Object.assign(seqState, { id: opts.id, t0: playNow(), skipFirst: !!opts.skipFirst, noSkip: !!opts.noSkip, skipped: false, holdT: 0, playing: false, replay, goal: null });
  if (!started.has(opts.id)) {
    started.add(opts.id);
    requestSave(); // a game closed mid-way may skip it after 3 s next time (7.3)
  }
  S.phase = 'cine';
  document.getElementById('stage')?.classList.add('ch2-seq');
  let result: 'done' | 'skipped' = 'done';
  try {
    await body(makeCtx(opts.id));
  } catch (e) {
    if (!(e instanceof SeqSkip)) throw e;
    result = 'skipped';
  }
  if (result === 'skipped') {
    clearVoice(); // the cinematic's queued lines go with it
    clearSub();
    hideCue();
  }
  seqState.id = null;
  for (const f of skipWaiters.splice(0)) f();
  seqState.playing = false;
  seqState.goal = null;
  if (skipEl) skipEl.hidden = true;
  document.getElementById('stage')?.classList.remove('ch2-seq');
  if (result === 'skipped' && opts.onSkip) await opts.onSkip();
  seen.add(opts.id);
  OP.cineCam = null;
  if (S.phase === 'cine') S.phase = 'play';
  if (opts.checkpoint !== false) {
    seqHooks.onCheckpoint(opts.id);
    requestSave();
  }
  renderGoal();
  return result;
}
