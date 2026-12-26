// How long the action button has to be held (real seconds), and how far a part is already fastened. The one place that
// knows: interact.ts asks here for every hold. Pure; the numbers are HOLDS in config/line.ts.
import { HOLDS } from '../config/line';
import { tools } from './tools';

/** Scoops of dark sand in this press: he gets into it. */
let scoops = 0;
export const newPress = (): void => void (scoops = 0);
export const scooped = (): void => void scoops++;

/** Seconds for digging or fitting a part, now. iron: dark sand lies under his hand. */
export function needOf(kind: 'dig' | 'install', iron = false): number {
  if (kind === 'install') return HOLDS.fit.all;
  return HOLDS.teeth[Math.min(tools.lv.teeth, HOLDS.teeth.length - 1)]! * (iron ? HOLDS.dark[Math.min(scoops, HOLDS.dark.length - 1)]! : HOLDS.pale);
}
/** ... and for handing in n grains of a back that holds cap; slow: the hand-ins of the line. */
export function giveSecs(n: number, cap: number, slow = false): number {
  const [little, full] = HOLDS.give;
  return slow ? full : little + (full - little) * Math.min(1, n / Math.max(1, cap));
}

/**
 * The part being fitted. marks: fastenings that hold (0..3); they stay when he lets go. on: he is at it now, t: s of
 * HOLDS.fit.all it has come to. For whoever shows it on the ship, too.
 */
export const fit = { marks: 0, on: false, t: 0 };
/** Where the next hold begins. */
export const fitFrom = (): number => (fit.marks ? HOLDS.fit.marks[fit.marks - 1]! : 0);
/** He has come to t seconds. What just happened: it sits (0), or fastening 1, 2 or 3 holds; null: nothing. */
export function fitTo(t: number): 0 | 1 | 2 | 3 | null {
  const was = fit.t;
  Object.assign(fit, { on: true, t });
  const n = HOLDS.fit.marks.filter((m) => t >= m).length;
  if (n > fit.marks) return (fit.marks = n) as 1 | 2 | 3;
  return was < HOLDS.fit.seat && t >= HOLDS.fit.seat ? 0 : null;
}
/** 0..1: how hard he leans into it at t seconds: as it sits, with each fastening, and for the last turn. */
export function fitPress(t: number): number {
  const { seat, marks, all } = HOLDS.fit, last = marks.at(-1)!;
  if (t > last + 0.25) return Math.min(1, (t - last - 0.25) / (all - last - 0.3));
  return [seat, ...marks].reduce((k, m) => Math.max(k, t < m ? 1 - (m - t) / 0.14 : 1 - (t - m) / 0.22), 0);
}
/** He let go. */
export function fitRest(): void {
  if (fit.on) Object.assign(fit, { on: false, t: fitFrom() });
}
/** It is on her, or another game or save begins. */
export const fitClear = (): void => void Object.assign(fit, { marks: 0, on: false, t: 0 });
