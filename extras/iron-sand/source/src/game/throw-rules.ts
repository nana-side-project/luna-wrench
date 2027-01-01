// What becomes of a throw, and the way a ball takes. Pure: the ground comes in as a function. The ship stands at (0, 0);
// a direction is an angle from +z towards +x, as his face is.
import { THROW as T } from '../config/throwing';

export interface P3 {
  x: number;
  y: number;
  z: number;
}
const RAD = Math.PI / 180;
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** The direction of the ship from (x, z). */
export const homeward = (x: number, z: number): number => Math.atan2(-x, -z);

/** in: the hatch takes it; wide: it comes down beside the ship; short: his reach does not carry it so far. */
export type Verdict = 'in' | 'wide' | 'short';
export interface Judged {
  kind: Verdict;
  /** thrown at the very middle by his own hand */
  centre: boolean;
  /** the direction it flies, m it goes along it */
  dir: number;
  len: number;
}
/** A throw along `face` from (x, z). reach: m of his arm; aid: degrees of error that are taken off (a later tool). */
export function judge(x: number, z: number, face: number, reach: number, aid = 0): Judged {
  const far = Math.hypot(x, z), home = homeward(x, z), err = wrap(face - home) / RAD, own = Math.abs(err), left = Math.max(0, own - aid);
  const beside = (deg: number): number => (deg >= 90 ? Infinity : far * Math.sin(deg * RAD)), dir = home + Math.sign(err) * left * RAD, len = Math.min(reach, far);
  if (far > reach + T.mouth) return { kind: 'short', centre: false, dir, len };
  const kind = beside(left) <= T.wide ? 'in' : 'wide';
  return { kind, centre: kind === 'in' && far >= T.centreFrom && (own < T.centreDeg || beside(own) < T.centreM), dir, len };
}
/** What she makes of n grains thrown into the middle, on top of them. */
export const thanksFor = (n: number, centre: boolean): number => (centre ? Math.floor(n * (T.centrePay - 1) + 1e-6) : 0);

/** The way of a ball: a curve over the ground between two places, under the Moon's gravity. */
export interface Arc {
  from: P3;
  to: P3;
  /** the two inner points of the curve, x and z */
  a: readonly [number, number];
  b: readonly [number, number];
  /** s it takes, and m/s it rises with */
  secs: number;
  up: number;
}
/** Where it is after k 0..1 of its way. */
export function along(w: Arc, k: number, o: P3): P3 {
  const m = 1 - k, t = k * w.secs, p = m * m * m, q = 3 * m * m * k, r = 3 * m * k * k, s = k * k * k;
  o.x = p * w.from.x + q * w.a[0] + r * w.b[0] + s * w.to.x;
  o.z = p * w.from.z + q * w.a[1] + r * w.b[1] + s * w.to.z;
  o.y = w.from.y + w.up * t - (T.gravity * t * t) / 2;
  return o;
}
/**
 * The way from his hand along `dir` to a place. into: the hatch there faces so (unit): the ball is drawn round to it and
 * goes in from the front, not through the hull. secs: so long it takes (0: by its length). If the land is in the way it goes higher and takes longer.
 */
export function arcOf(from: P3, dir: number, to: P3, into: { x: number; z: number } | null, ground: (x: number, z: number) => number, secs = 0): Arc {
  const l = Math.hypot(to.x - from.x, to.z - from.z), f = into ? 0.45 * l : l / 3, back = into ? Math.min(4.5, 0.35 * l) : l / 3;
  const s = into ? dir : Math.atan2(to.x - from.x, to.z - from.z);
  // straight on where the hatch faces him; the more it faces aside, the more he throws round the hull
  let nx = -Math.sin(s), nz = -Math.cos(s);
  if (into) {
    const k = Math.min(1, Math.max(0, 1 - (nx * into.x + nz * into.z)) * 2.2), m = Math.hypot(nx + (into.x - nx) * k, nz + (into.z - nz) * k) || 1;
    nx = (nx + (into.x - nx) * k) / m;
    nz = (nz + (into.z - nz) * k) / m;
  }
  const w: Arc = { from: { ...from }, to: { ...to }, a: [from.x + Math.sin(s) * f, from.z + Math.cos(s) * f], b: [to.x + nx * back, to.z + nz * back], secs: secs || T.flight[0] + T.flight[1] * l, up: 0 };
  const p = { x: 0, y: 0, z: 0 };
  for (; ; w.secs += 0.4) {
    w.up = (to.y - from.y) / w.secs + (T.gravity * w.secs) / 2;
    let free = true;
    for (let k = 0.08; free && k < 0.94; k += 0.06) free = along(w, k, p).y > ground(p.x, p.z) + T.clear;
    if (free || w.secs >= T.most) return w;
  }
}
/** A place clear of what stands about, for a ball that comes down at (x, z). */
export function clearSpot(x: number, z: number, things: readonly { x: number; z: number; r: number }[]): { x: number; z: number } {
  for (let i = 0; i < 4; i++)
    for (const c of things) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 0.01, m = c.r + 0.75;
      if (d < m) (x = c.x + (dx / d) * m), (z = c.z + (dz / d) * m);
    }
  const far = Math.hypot(x, z), k = far > T.edge ? T.edge / far : 1;
  return { x: x * k, z: z * k };
}
