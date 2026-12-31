// Cinematic sequencer (chapter2.md 2.1, 7.3, 9 #17): the opening's step()/OPSKIP generalised for every cinematic
// from chapter 2 on. A sequence is an async function of steps (shot, say, cue, play(until), tween, wait):
//   await runSequence({ id: 'c2-m1', skipFirst: true, onSkip: () => m1FromHeadlight() }, async (q) => {
//     q.shot({ x: 3.6, y: 2.6, z: 2.6 }, { x: 0, y: 1, z: 0 }, { cut: true });
//     await q.say('……あ。目、あいた。', { who: 'yui' });
//     await q.play(() => nearWindow(), { t: '窓のユイのところまで歩く', p: '' });
//   });
// - Leaving it (ui/watch.ts, as in every scene the player only watches): on the first viewing only where the cinematic allows
//   it; always once it has been seen to the end (its checkpoint), or started before but never finished (the game was
//   closed mid-way, 7.3). A skip makes every pending step end, then onSkip runs.
// - Reduced motion: shots and tweens cut; waits last at most 60 ms (like delay()). q.hold() keeps its full time: a short
//   movie (movie: true, story/movies) is never shorter for whoever wants less movement.
// - The player watches: nothing is asked of him in a shot (q.play() alone gives him control).
// - Waits count play time: the pause menu holds a sequence where it is.
// - At its end (watched or skipped) it is marked seen and a checkpoint save is requested; a game closed in the middle
//   resumes from the start of the sequence (the chapter's resume() runs it again).
import { SEQ } from '../config/tuning';
import { V } from '../core/three-helpers';
import { camera } from '../render/renderer';
import { tweenCam } from '../camera/rig';
import { OP, S, isPaused, playNow, reduced, setPaused } from '../game/state';
import { registerSave, registerSaveExt, requestSave } from '../game/save';
import type { Goal } from '../ui/hud';
import { hideCue, renderGoal, showCue } from '../ui/hud';
import { clearSub } from '../ui/text';
import type { Speaker } from './speech';
import { fastText } from './timing';
import { clearVoice, sayLine } from '../ui/mira-voice';
import { scenes } from '../ui/watch';

/** Thrown into a sequence's pending steps when it is skipped (caught by runSequence). */
export class SeqSkip extends Error {}

export interface SequenceOpts {
  /** checkpoint id, kept in the save's `seen` list ('c2-T', 'c2-M1', 'c2-R' ...) */
  id: string;
  /** the first viewing may be skipped; otherwise only once it has been seen */
  skipFirst?: boolean;
  /** never skippable */
  noSkip?: boolean;
  /** request a checkpoint save at the end (default true) */
  checkpoint?: boolean;
  /** a short movie: the HUD and the touch controls are away, and Bolt counts as beside the ship */
  movie?: boolean;
  /** watched again from the menu: leaves no trace in the save */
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

/**
 * The running sequence (null id = none). goal: the goal panel during a playable shot. replay: it was started before
 * (and not seen to the end), so it may be skipped like a skipFirst one. again: a movie watched once more from
 * the menu, which must not touch the save.
 */
export const seqState = { id: null as string | null, t0: 0, skipFirst: false, noSkip: false, skipped: false, playing: false, replay: false, movie: false, again: false, goal: null as Goal | null };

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

/** Cinematics started at least once (saved under ext.seqStarted): a second viewing may be skipped. */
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
  return seqState.again || seqState.skipFirst || seqState.replay || seen.has(seqState.id);
}
scenes.push({ on: () => !!seqState.id && !seqState.playing, can: canSkip, leave: skipSequence });

const skipWaiters: (() => void)[] = [];
/** Skip the running sequence now (the player left it, or a test hook). */
export function skipSequence(): void {
  if (!seqState.id || seqState.skipped) return;
  seqState.skipped = true;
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
  Object.assign(seqState, { id: opts.id, t0: playNow(), skipFirst: !!opts.skipFirst, noSkip: !!opts.noSkip, skipped: false, playing: false, replay, movie: !!opts.movie, again: !!opts.again, goal: null });
  if (!opts.again && !started.has(opts.id)) {
    started.add(opts.id);
    requestSave(); // a game closed mid-way may skip it next time (7.3)
  }
  S.phase = 'cine';
  const stageEl = document.getElementById('stage');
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
  stageEl?.classList.remove('movie');
  if (result === 'skipped' && opts.onSkip) await opts.onSkip();
  if (!opts.again && started.has(opts.id)) seen.add(opts.id); // not in a new game that was begun meanwhile
  OP.cineCam = null;
  if (S.phase === 'cine') S.phase = 'play';
  if (opts.checkpoint !== false && !opts.again) {
    seqHooks.onCheckpoint(opts.id);
    requestSave();
  }
  renderGoal();
  return result;
}
