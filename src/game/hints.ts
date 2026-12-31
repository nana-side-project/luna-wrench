// Hint director (chapter2.md 7.1, 7.2, 9 #24). Pure logic, no DOM: the game wires its outputs (Mira's voice, the
// pin, the ask button's glow) through `hintOut`, and content registers the lines it speaks.
// - 「ミラに聞く」: a 3-step ladder per puzzle that never goes down; a second ask within 1.5 s is ignored; the answer
//   goes into Mira's voice queue, so it comes after the line she is saying. Step 3 always shows a pin.
// - Automatic hints say the same lines on their own, by the ヒントの早さ setting (すぐ / ふつう / なし), counted on a
//   play-time clock that stands still in cinematics, the pause menu, reward screens, while Mira speaks and in a
//   hidden tab; progress events reset it; an improvement of progress() by 0.05 within 15 s holds it.
// - The idle nudge: 40 s without input, at most once per 3 minutes, also at なし (it is not a hint).
// - Chapter 1 keeps its own HINTS ladders; hintEl() scales their clock by the setting (ふつう = unchanged).
import { HINT_TIMES } from '../config/tuning';
import type { HintLadder, HintLine, Vec3Like } from './puzzle';
import { S, SETTINGS, type HintSpeed } from './state';

export type HintStep = 0 | 1 | 2 | 3;
export type HintKind = 'ask' | 'auto' | 'nudge';

interface Entry {
  key: string;
  ladder: HintLadder;
  progress?: () => number;
  step: HintStep;
  clock: number; // play-time seconds since the last progress event
  samples: number[]; // progress() once per second, newest last (15 s window)
  sampleT: number;
}

/** Outputs, wired by the game (no-op defaults so the director runs headless in tests). */
export const hintOut = {
  /** Mira says a line (ask/auto: hint priority; nudge: ambient priority) */
  say: (text: string, kind: HintKind): void => {
    void text;
    void kind;
  },
  /** step 3's pin: a cyan ground ring and thin beam, visible through darkness and walls (built by a later package) */
  showPin: (pos: Vec3Like, seconds: number): void => {
    void pos;
    void seconds;
  },
  /** the 「？ ミラに聞く」 button glows once */
  glowAsk: (): void => {},
  /** Bolt's position and facing (B.face: forward is (sin face, cos face) in world x,z) */
  bolt: (): { x: number; z: number; face: number } => ({ x: 0, z: 0, face: 0 }),
  /** Mira is talking: the clock waits */
  speaking: (): boolean => false,
  /** seconds on a clock that stands still while paused, for the 1.5 s double-tap guard (default: frame time) */
  now: (): number => hintState.t,
};

/**
 * enabled: the ask button and automatic hints exist (chapter 2 from R-5 on); target: whose hint 「？」 asks for;
 * fallback: when no active puzzle has a ladder (between puzzles, in story beats), the running chapter's own answer
 * (Chapter.hint), or null when it has none. hasFallback: whether there is one at all (checked every frame, so it
 * must not build the line).
 */
export const hintCfg = {
  enabled: false,
  /** her small words to whoever has not touched anything for a while; off where a story is told whose every line is written */
  nudges: true,
  target: (): string | null => null,
  fallback: (): string | null => null,
  hasFallback: (): boolean => false,
};

/**
 * "In play" for the hint clock, the chapter's per-frame logic, the ask button and the widget slot: phase 'play'
 * (a cinematic's playable shot, SeqCtx.play, counts: R-5 shows and uses the ask button there), and the tab is
 * visible. A cinematic's other shots, reward screens and the cold screen are not play; paused frames never get here.
 */
export function inPlay(phase: string, hidden: boolean, seqId: string | null, seqPlaying: boolean): boolean {
  return phase === 'play' && !hidden && (!seqId || seqPlaying);
}

/** The ask button may show: hints are on in this chapter and there is something to answer (a ladder or a fallback). */
export const canAsk = (): boolean => hintCfg.enabled && (hintCfg.target() != null || hintCfg.hasFallback());

/** Counters and clocks. talks = asked + automatic (shown only as 「ミラと話した回数」). */
export const hintState = { talks: 0, t: 0, lastAsk: -1e9, idle: 0, inputs: 0, lastNudge: -1e9, nudgeIdx: 0 };

const entries = new Map<string, Entry>();
const words = { sectors: ['', '', '', '', '', '', '', ''], near: '' };
let nudgeLines: string[] = [];

/** Content: the idle-nudge lines (src/chapters/common/lines.ts). */
export function registerNudgeLines(lines: string[]): void {
  nudgeLines = lines.slice();
}
/** Content: the 8 relative directions (front, front-right, right, back-right, back, back-left, left, front-left) and "right there". */
export function registerPhrasing(p: { sectors: string[]; near: string }): void {
  for (let i = 0; i < 8; i++) words.sectors[i] = p.sectors[i] || '';
  words.near = p.near;
}

/* ---------- times ---------- */

/** Seconds before steps 1..3 for a profile at a speed (null at なし). */
export function thresholds(profile: 'normal' | 'short', speed: HintSpeed = SETTINGS.hintSpeed): readonly number[] | null {
  if (speed === 'off') return null;
  if (profile === 'short') return speed === 'soon' ? HINT_TIMES.shortSoon : HINT_TIMES.shortNormal;
  return speed === 'soon' ? HINT_TIMES.soon : HINT_TIMES.normal;
}

/**
 * Chapter 1: the seconds a puzzle's HINTS ladder compares against. ふつう: unchanged (the approved table);
 * すぐ: twice as fast (each step at half the time); なし: never (the ladder's glows, work lamp and lines stop;
 * feedback such as dig replies and Mira's answers to places is not part of a ladder and goes on).
 * The time he spent gathering iron (S.held, game/gather.ts) does not count.
 */
export function hintEl(el: number, speed: HintSpeed = SETTINGS.hintSpeed): number {
  return scaled(el - S.held, speed);
}
function scaled(el: number, speed: HintSpeed): number {
  if (speed === 'normal') return el;
  if (speed === 'off') return -Infinity;
  return el / HINT_TIMES.soonFactor;
}

/** Chapter 1's "secs after t0" hint test under the setting (ふつう: exactly `el > t0 + secs`, as before). */
export function hintAfter(el: number, t0: number, secs: number, speed: HintSpeed = SETTINGS.hintSpeed): boolean {
  if (speed === 'normal') return el - S.heldM > t0 + secs;
  return scaled(el - S.heldM - t0, speed) > secs;
}

/* ---------- phrasing ---------- */

/**
 * Which of 8 sectors a target is in, seen from Bolt's facing: 0 front, 1 front-right, 2 right, 3 back-right, 4 back,
 * 5 back-left, 6 left, 7 front-left. World x is east and z south; forward is (sin face, cos face).
 */
export function relSector(x: number, z: number, face: number, tx: number, tz: number): number {
  const a = Math.atan2(tx - x, tz - z);
  let rel = a - face;
  rel = ((((rel + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI; // -pi..pi, negative = right
  return ((Math.round(-rel / (Math.PI / 4)) % 8) + 8) % 8;
}

/** Distance as Mira says it: under 6 m "right there", under 30 m in 5 m steps, else in 10 m steps (number as text). */
export function phraseDist(d: number): { near: boolean; n: number } {
  if (d < 6) return { near: true, n: 0 };
  if (d < 30) return { near: false, n: Math.max(5, Math.round(d / 5) * 5) };
  return { near: false, n: Math.round(d / 10) * 10 };
}

/** Fill {向き} and {距離} in a line, measured from Bolt to the marker. */
export function fillLine(text: string, from: { x: number; z: number; face: number }, to: Vec3Like | null): string {
  if (!text.includes('{')) return text;
  if (!to) return text.replace(/\{向き\}、?/g, '').replace(/\{距離\}(メートル)?/g, '');
  const sec = words.sectors[relSector(from.x, from.z, from.face, to.x, to.z)];
  const d = phraseDist(Math.hypot(to.x - from.x, to.z - from.z));
  return text
    .replace(/\{向き\}/g, sec)
    .replace(/\{距離\}メートル(くらい)?/g, (_m, k: string | undefined) => (d.near ? words.near : `${d.n}メートル${k || ''}`))
    .replace(/\{距離\}/g, d.near ? words.near : String(d.n));
}

const lineText = (l: HintLine): string => (typeof l === 'function' ? l() : l);

/* ---------- registration ---------- */

/** A puzzle's ladder becomes askable (the chapter does this when the puzzle becomes active). */
export function registerHints(key: string, ladder: HintLadder, progress?: () => number, step: HintStep = 0, clock = 0): void {
  entries.set(key, { key, ladder, progress, step, clock, samples: [], sampleT: 0 });
}
export function unregisterHints(key: string): void {
  entries.delete(key);
}
export function clearHints(): void {
  entries.clear();
}
export const hasHints = (key: string): boolean => entries.has(key);
export const hintStep = (key: string): HintStep => entries.get(key)?.step ?? 0;
export const hintClock = (key: string): number => entries.get(key)?.clock ?? 0;

/** The puzzle moved forward: its clock goes back to 0 (its step stays). */
export function progressEvent(key: string): void {
  const e = entries.get(key);
  if (e) {
    e.clock = 0;
    e.samples.length = 0;
  }
}

/** Input from the player (keys, pointer, stick): the idle-nudge timer starts again. */
export function noteInput(): void {
  hintState.idle = 0;
  hintState.inputs++;
}

/* ---------- speaking a step ---------- */

function speak(e: Entry, step: 1 | 2 | 3, kind: HintKind, again: boolean): void {
  const l = again && e.ladder.alt3 ? e.ladder.alt3 : e.ladder.lines[step - 1];
  const at = e.ladder.marker ? e.ladder.marker() : null;
  hintOut.say(fillLine(lineText(l), hintOut.bolt(), at), kind);
  if (step === 3 && at) hintOut.showPin(at, HINT_TIMES.pinSecs);
  hintState.talks++;
}

/**
 * 「ミラに聞く」 for a puzzle (default: the current target, i.e. the widget's owner or the only active puzzle).
 * With no ladder to climb it gives the chapter's fallback answer (hintCfg.fallback) if there is one.
 * Returns false when ignored (hints off in this chapter, nothing to ask about, or within 1.5 s of the last ask).
 */
export function ask(key?: string): boolean {
  if (!hintCfg.enabled) return false;
  const now = hintOut.now();
  if (now - hintState.lastAsk < HINT_TIMES.doubleTap) return false;
  const k = key ?? hintCfg.target();
  const e = k ? entries.get(k) : undefined;
  if (!e) {
    // nothing with a ladder: the chapter's own answer (7.1: asking works whenever the player is playing)
    const f = hintCfg.fallback();
    if (!f) return false;
    hintState.lastAsk = now;
    hintState.idle = 0;
    hintOut.say(f, 'ask');
    hintState.talks++;
    return true;
  }
  hintState.lastAsk = now;
  hintState.idle = 0;
  if (e.step < 3) {
    e.step = (e.step + 1) as HintStep;
    speak(e, e.step as 1 | 2 | 3, 'ask', false);
  } else speak(e, 3, 'ask', true);
  return true;
}

function improving(e: Entry): boolean {
  if (!e.progress || e.samples.length < 2) return false;
  let lo = Infinity;
  for (const v of e.samples) lo = Math.min(lo, v);
  return e.samples[e.samples.length - 1] - lo >= HINT_TIMES.improve;
}

/**
 * Per frame with real seconds (the caller does not call it while paused). `playing`: in play, not in a cinematic,
 * a reward screen or the menu, and the tab is visible.
 */
export function tickHints(dt: number, playing: boolean): void {
  hintState.t += dt;
  if (!hintCfg.enabled || !playing) return;
  // idle nudge (not a hint: also at なし)
  hintState.idle += dt;
  if (hintCfg.nudges && hintState.idle >= HINT_TIMES.nudge && hintState.t - hintState.lastNudge >= HINT_TIMES.nudgeEvery && nudgeLines.length) {
    hintState.lastNudge = hintState.t;
    hintState.idle = 0;
    hintOut.say(nudgeLines[hintState.nudgeIdx++ % nudgeLines.length], 'nudge');
    hintOut.glowAsk();
  }
  const k = hintCfg.target();
  const e = k ? entries.get(k) : undefined;
  if (!e) return;
  // one progress sample per second, 15 s window
  if (e.progress) {
    e.sampleT += dt;
    if (e.sampleT >= 1 || !e.samples.length) {
      e.sampleT = 0;
      e.samples.push(e.progress());
      if (e.samples.length > HINT_TIMES.improveWindow + 1) e.samples.shift();
    }
  }
  if (hintOut.speaking() || improving(e)) return;
  e.clock += dt;
  const th = thresholds(e.ladder.profile);
  if (th && e.step < 3 && e.clock >= th[e.step]) {
    e.step = (e.step + 1) as HintStep;
    speak(e, e.step as 1 | 2 | 3, 'auto', false);
  }
}

/** Forget every ladder and counter (a new game). */
export function resetHints(): void {
  entries.clear();
  Object.assign(hintState, { talks: 0, t: 0, lastAsk: -1e9, idle: 0, lastNudge: -1e9, nudgeIdx: 0 });
}
