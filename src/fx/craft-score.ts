// The sums behind the scenes at the workbench (config/craft.ts): when each step comes, how the wrench falls, how far the piece has
// come, where the view is. Pure: from the list and one second t, without memory.
import { BLOW } from '../config/mend';
import type { Craft, Deed, P3, Shot, Step } from '../config/craft';
import { lerp, smooth } from '../core/math';

export const isBlow = (d: Deed): boolean => d === 'ton' || d === 'ten' || d === 'kan';
/** The second of each step. */
export function momentsOf(c: Craft): number[] {
  let t = 0;
  return c.steps.map((s) => (t += s.gap));
}
/** When the game goes on. */
export const lengthOf = (c: Craft): number => momentsOf(c).at(-1)! + c.end;
/** Step `d` of the list with its second, or null. */
export function stepOf(c: Craft, d: Deed): { s: Step; at: number } | null {
  const i = c.steps.findIndex((s) => s.do === d);
  return i < 0 ? null : { s: c.steps[i]!, at: momentsOf(c)[i]! };
}
/** 0..1 of a step that lasts. */
export const share = (o: { s: Step; at: number } | null, t: number): number => (o ? Math.max(0, Math.min(1, (t - o.at) / (o.s.secs ?? 1e-6))) : 0);

/** s before the first blow in which he draws the wrench back, and after the last until his hand is his own again. */
const DRAW = 0.4, REST = 0.16;
/** The wrench: raise 0 on the metal .. 1; work 0..1: how much of him is at it; n: blows so far; next: the one it goes for. */
export function hammer(c: Craft, at: readonly number[], t: number): { raise: number; work: number; n: number; next: number } {
  const all = c.steps.flatMap((s, i) => (isBlow(s.do) ? [i] : [])), n = all.filter((i) => at[i]! <= t).length;
  const next = all[Math.min(n, all.length - 1)]!, was = n ? at[all[n - 1]!]! : -9, to = n < all.length ? at[next]! : Infinity, last = at[all.at(-1)!]!;
  const rest = n && c.steps[all[n - 1]!]!.do === 'kan' ? BLOW.rest.kan : BLOW.rest.ten;
  // up again more slowly than down: the drawing back is what one sees
  const high = to < Infinity && c.steps[next]!.do === 'ten' ? 0.8 : 1, up = high * smooth(rest, Math.min(BLOW.up, Math.max(0.14, to - was - BLOW.fall)), t - was), fall = Math.min(1, Math.max(0, (to - t) / BLOW.fall));
  return { raise: Math.min(up, fall ** 0.6), work: smooth(at[all[0]!]! - DRAW - 0.18, at[all[0]!]! - DRAW + 0.1, t) * (1 - smooth(last + REST, last + REST + 0.2, t)), n, next };
}

/** How a part of the piece comes to its shape: with blows from..to (counted from 1), out of `scale` and `turn` about `pivot`. */
export interface Growth {
  from: number;
  /** it lies there before that, not shaped yet */
  there?: boolean;
  to?: number;
  pivot?: P3;
  scale?: P3;
  turn?: P3;
}
/** s in which a blow does its work, and how far it goes beyond. */
const GIVE = 0.1, OVER = 0.14;
/** 0..1 (a little over it for a moment): how far such a part has come; below 0: it is not there yet. */
export function grown(c: Craft, at: readonly number[], g: Growth, t: number): number {
  const all = c.steps.flatMap((s, i) => (isBlow(s.do) ? [at[i]!] : [])), to = g.to ?? g.from, each = 1 / (to - g.from + 1);
  if (t < all[g.from - 1]!) return g.there ? 0 : -1;
  let k = 0;
  for (let i = g.from; i <= to; i++) {
    const u = (t - all[i - 1]!) / GIVE;
    if (u > 0) k += each * (Math.min(1, u) + (u < 3 ? OVER * Math.sin((Math.PI * u) / 3) : 0));
  }
  return k;
}
/** 0..1: how hot it is, and how it flares under a blow. */
export function heat(c: Craft, at: readonly number[], t: number): number {
  const all = c.steps.flatMap((s, i) => (isBlow(s.do) ? [at[i]!] : [])), was = all.filter((x) => x <= t).at(-1) ?? -9;
  return c.hot * (0.8 * (1 - 0.6 * smooth(all[0]!, all.at(-1)!, t)) * (1 - smooth(all.at(-1)!, all.at(-1)! + 0.7, t)) + 0.4 * Math.exp(-9 * (t - was)));
}

const mix = (a: P3, b: P3, k: number): P3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** How far such a move has come when, without movement, the view is cut instead: earlier he would not be in the next picture yet, later not in this one. */
const CUT: Partial<Record<Deed, number>> = { lift: 0.3, hang: 0.7, turn: 0.7, walk: 0.6 };
/** Where it is seen from. still: no movement of the view, only cuts. */
export function viewAt(c: Craft, at: readonly number[], t: number, still: boolean): Shot {
  let v = c.view;
  c.steps.forEach(({ cam, do: deed }, i) => {
    if (!cam || t <= at[i]!) return;
    const k = still ? +(t >= at[i]! + (CUT[deed] ?? 0) * cam.secs) : smooth(0, 1, (t - at[i]!) / cam.secs);
    v = { eye: mix(v.eye, cam.eye, k), look: mix(v.look, cam.look, k) };
  });
  return v;
}
/** Which way he is turned (0: outwards, pi: to the bench) and how far he has gone out. */
export function wayAt(c: Craft, at: readonly number[], t: number): { turned: number; out: number } {
  let turned = Math.PI, out = 0;
  c.steps.forEach((s, i) => {
    if (s.turned !== undefined) {
      const to = s.turned, d = Math.atan2(Math.sin(to - turned), Math.cos(to - turned));
      turned += d * smooth(0, 0.42, t - at[i]!);
    }
    if (s.do === 'walk') out += s.far! * smooth(0, 1, (t - at[i]!) / s.secs!);
  });
  return { turned, out };
}
