// The clock of a player who is lost (chapter 1; docs/design/decisions.md, "迷ったときのヒント"). Pure: main.ts wires lostOut.
// - It runs only while he is free to search and Mira is silent (S.lost, saved; the first hint of puzzle 2 is put off neither by
//   her other words nor by the sand he walks over), and starts again at every real step
//   forward: one the puzzle knows of (goingOn), or LOST.record metres nearer to the place than he has been.
// - When it is due and he is just then coming nearer steadily, or something stands on the screen, the hint waits.
// - It obeys 「ヒントの早さ」: すぐ in half the time, なし never.
// The words and their order are the puzzle's.
import { HINT_TIMES, LOST } from '../config/tuning';
import { S, SETTINGS, type HintSpeed } from './state';

export const lostOut = {
  /** he can search: nothing else has his hands or his eyes */
  free: (): boolean => true,
  speaking: (): boolean => false,
  /** he has just taken up or handed in iron */
  gathering: (): boolean => false,
  /** a hint may come now: her last words are some moments past (short: a moment), and no line is just being read */
  quiet: (_short: boolean): boolean => true,
};

/** best: the nearest he has been; past: how far it was lately, one sample a LOST.sample, newest last. */
const way = { best: Infinity, past: [] as number[], t: 0 };

/** He has moved on (something is solved or heard), or she has just helped him: the clock starts again. */
export function goingOn(): void {
  S.lost = 0;
  way.best = Infinity;
  way.past.length = 0;
  way.t = 0;
}

/** He has come nearer all the time lately, at least at a slow walk. */
export function headingThere(): boolean {
  const p = way.past;
  return p.length > LOST.samples && p[0]! - p[p.length - 1]! >= LOST.heading && p.every((d, i) => !i || d <= p[i - 1]! + 0.1);
}

export interface LostWay {
  /** m to the place */
  far: number;
  /** false: neither coming nearer, nor her words, nor iron on the way puts it off (what he is to learn is something else) */
  counts?: boolean;
}

/**
 * Once a frame in the search, with the seconds until the next hint (at ふつう). True when it is due, once: the clock has
 * started again, and the puzzle says it.
 */
export function lostFor(rdt: number, wait: number, to?: LostWay, speed: HintSpeed = SETTINGS.hintSpeed): boolean {
  if (to) {
    way.t += rdt;
    if (way.t >= LOST.sample || !way.past.length) {
      way.t = 0;
      way.past.push(to.far);
      if (way.past.length > LOST.samples + 1) way.past.shift();
    }
    if (way.best === Infinity) way.best = to.far;
    else if (to.far <= way.best - LOST.record) {
      way.best = to.far;
      if (to.counts !== false) S.lost = 0;
    }
  }
  if (speed === 'off') S.lost = 0; // chosen again later, it begins from there
  if (speed === 'off' || !lostOut.free()) return false;
  if (to?.counts === false || !(lostOut.speaking() || lostOut.gathering())) S.lost += rdt;
  if (S.lost < wait * (speed === 'soon' ? HINT_TIMES.soonFactor : 1) || lostOut.speaking() || !lostOut.quiet(to?.counts === false) || (to && headingThere())) return false;
  S.lost = 0;
  return true;
}

/** Of these the one she has said longest ago, or never; `said`: her lines, newest first. So never the same twice in a row. */
export function longestAgo(from: readonly string[], said: readonly string[]): string {
  const age = (l: string): number => (said.includes(l) ? said.indexOf(l) : Infinity);
  return from.reduce((a, b) => (age(b) > age(a) ? b : a));
}
