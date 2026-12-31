// Where he stands while he turns a glass. He goes round behind it, out of both ways of the light, but only to places where one can stand:
// the ring round the glass is tried once, when his hand goes to it. What he moves is an angle on that ring, not a wish that a wall then
// takes away again (that was the shaking at the wall): softly on, softly off, never fast; round by the side that is free; and where
// nothing better can be reached he rests, and only the glass turns. Pure sums on the plan; visit.ts does it.
import { RAD, apart, azOf, flat, type Spot } from '../../../world/dark/plan';

const N = 72, CELL = 360 / N;
/** m/s at most, s it takes to follow, degrees from a way of the light within which he would stand in it, and how far aside of the middle he stands (to his left: his right hand lies on the right upright, and the eye, over his right shoulder, sees it) */
export const STANCE = { most: 2.2, lag: 0.2, light: 48, aside: -6, stay: 25 } as const;

/** By direction from the glass: how far from its middle he can stand there (m), or 0. */
export type Ring = readonly number[];
/** reach: how far off he stands where he can choose; near: the least. ok: may he stand there? */
export function ringOf(m: Spot, reach: number, near: number, ok: (u: number, v: number) => boolean): Ring {
  return Array.from({ length: N }, (_, i) => {
    const s = Math.sin(i * CELL * RAD), c = Math.cos(i * CELL * RAD);
    for (let r = reach; r > near - 1e-6; r -= 0.08) if (ok(m.u + s * r, m.v + c * r)) return r;
    return 0;
  });
}
const cell = (a: number): number => ((Math.round(a / CELL) % N) + N) % N;
/** He can stand in this direction: between two places of the ring only if both are free. */
const free = (ring: Ring, a: number): boolean => {
  const x = a / CELL, k = x - Math.floor(x);
  return k < 0.02 || k > 0.98 ? ring[cell(a)]! > 0 : ring[cell(Math.floor(x) * CELL)]! > 0 && ring[cell(Math.ceil(x) * CELL)]! > 0;
};
/** Degrees from a to b by one way round (dir 1: clockwise), or Infinity where a wall stands between. */
function along(ring: Ring, a: number, b: number, dir: 1 | -1): number {
  const way = (((b - a) * dir) % 360 + 360) % 360;
  for (let d = 0; d < way; d += CELL) if (!free(ring, a + dir * d)) return Infinity;
  return free(ring, b) ? way : Infinity;
}

export interface Stance {
  ring: Ring;
  /** where he is, as an angle round the glass and m from it; how fast (deg/s, m/s) */
  a: number;
  r: number;
  va: number;
  vr: number;
  /** where he goes to, and which way round */
  goal: number;
  dir: 1 | -1;
}
/** His hand goes to the glass: the place on the ring nearest to where he stands. */
export function stanceAt(m: Spot, him: Spot, ring: Ring): Stance | null {
  let d = 1e9, a = 0;
  for (let i = 0; i < N; i++) {
    const p = { u: m.u + Math.sin(i * CELL * RAD) * ring[i]!, v: m.v + Math.cos(i * CELL * RAD) * ring[i]! }, k = flat(p, him);
    if (ring[i]! > 0 && k < d) (d = k), (a = i * CELL);
  }
  if (d > 1e8) return null; // nowhere: he stays as he is
  const own = azOf(m, him);
  if (Math.abs(apart(own, a)) < CELL && free(ring, own)) a = own;
  return { ring, a, r: ring[cell(a)]!, va: 0, vr: 0, goal: a, dir: 1 };
}
/** Critically damped: after `lag` s most of the way is behind it, with any step of time. */
function ease(x: number, v: number, lag: number, most: number, dt: number): [number, number] {
  // x: what is left (goes to 0); the wish is cut to what `most` allows
  const w = 2 / lag, k = w * dt, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k), far = most * lag, y = Math.max(-far, Math.min(far, x)), t = (v + w * y) * dt;
  return [x - y + (y + t) * e, (v - w * t) * e];
}
/**
 * One frame. back: the direction from the glass straight behind it; light: the directions in which light comes to it or leaves it
 * (none, while it is dark).
 */
export function stepStance(s: Stance, back: number, light: readonly number[], dt: number): void {
  if (dt <= 0) return;
  const lit = (a: number): boolean => light.some((x) => Math.abs(apart(a, x)) < STANCE.light), go = (a: number): number => Math.min(along(s.ring, s.a, a, 1), along(s.ring, s.a, a, -1));
  const want = (back - STANCE.aside + 720) % 360;
  if (go(want) < Infinity) s.goal = want;
  else if (lit(s.goal) || !free(s.ring, s.goal)) {
    // behind it there is no room: the nearest place to it that he can walk to, out of the light if there is one
    let best = 1e9;
    for (let i = 0; i < N; i++) {
      const a = i * CELL;
      if (!(go(a) < Infinity)) continue;
      const k = Math.abs(apart(a, want)) + (lit(a) ? 400 : 0) + Math.abs(apart(a, s.a)) * 0.3;
      if (k < best - 1e-6) (best = k), (s.goal = a);
    }
  }
  const one = along(s.ring, s.a, s.goal, s.dir), other = along(s.ring, s.a, s.goal, s.dir === 1 ? -1 : 1);
  if (other < one - STANCE.stay || !(one < Infinity)) s.dir = s.dir === 1 ? -1 : 1;
  const way = Math.min(one, other) < Infinity ? along(s.ring, s.a, s.goal, s.dir) : 0;
  let r = s.ring[cell(s.a)]!;
  const [rest, va] = ease(-way * s.dir, s.va, STANCE.lag, STANCE.most / Math.max(0.6, s.r) / RAD, dt), to = (s.a + way * s.dir + rest + 720) % 360;
  if (free(s.ring, to)) (s.a = to), (s.va = va);
  else s.va = 0;
  // where the ring grows narrower he is near the glass before he gets there
  for (let k = -3; k <= 3; k++) { const n = s.ring[cell(s.a + k * CELL)]!; if (n > 0) r = Math.min(r, n); }
  const [off, vr] = ease(s.r - r, s.vr, STANCE.lag, STANCE.most, dt);
  (s.r = r + off), (s.vr = vr);
}
export const placeOf = (m: Spot, s: Stance): Spot => ({ u: m.u + Math.sin(s.a * RAD) * s.r, v: m.v + Math.cos(s.a * RAD) * s.r });

/** x goes to `to`, softly, at most so fast: where it is after dt, and how fast it goes then. */
export function eased(x: number, to: number, v: number, lag: number, most: number, dt: number): [number, number] {
  if (dt <= 0) return [x, v];
  const [rest, w] = ease(x - to, v, lag, most, dt);
  return [to + rest, w];
}
/** The same soft following for the eye: numbers that run after others, never faster than `most` (m/s). */
export function follow(x: Float64Array, v: Float64Array, to: readonly number[], lag: number, most: number, dt: number): void {
  if (dt <= 0) return;
  let far = 0;
  for (let i = 0; i < x.length; i++) far += (x[i]! - to[i]!) ** 2;
  const k = Math.min(1, (most * lag) / Math.max(1e-9, Math.sqrt(far)));
  for (let i = 0; i < x.length; i++) {
    const off = x[i]! - to[i]!, y = off * k, [rest, w] = ease(y, v[i]!, lag, 1e9, dt);
    (x[i] = to[i]! + off - y + rest), (v[i] = w);
  }
}
