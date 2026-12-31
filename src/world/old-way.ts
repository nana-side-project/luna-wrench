// Where Bolt walked before the game begins (docs/design/second-waking.md): out from the ship to the south with a box behind him,
// back again on tired feet, and from the ship to the place where he lay down. Nobody speaks of it. Pure: points and prints,
// no three.js; world/old-tracks.ts draws them.
import { PLAIN_OUT, TO_REST, TRACKS } from '../areas/south';
import { mulberry32 } from '../core/math';
import { RIDGE_C, type GP } from './layout';

export interface OldPrint extends GP {
  /** where the toe points, as B.face (radians, 0 = +z) */
  yaw: number;
  /** 0..1: how much of it is left to see */
  k: number;
}
/** A place on a way, and the way's direction there (unit). */
export interface WayPoint extends GP {
  dx: number;
  dz: number;
  /** m from its beginning */
  s: number;
}
/** m each side of the middle: the box is wide, and he leans into the rope. */
export const OLD_WAY = { step: 0.6, foot: 0.2, haul: 0.31, groove: 0.35, back: 1.6, fades: 7, hop: 1.75 } as const;

/** A smooth way through the points, one place each `every` m. */
export function wayThrough(p: readonly GP[], every = 0.1): WayPoint[] {
  const raw: GP[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const b = p[i]!, c = p[i + 1]!, a = p[i - 1] ?? b, d = p[i + 2] ?? c, n = Math.ceil(Math.hypot(c.x - b.x, c.z - b.z) / 0.05);
    for (let k = 0; k < n; k++) {
      const t = k / n, f = (a0: number, b0: number, c0: number, d0: number): number =>
        0.5 * (2 * b0 + (c0 - a0) * t + (2 * a0 - 5 * b0 + 4 * c0 - d0) * t * t + (3 * b0 - a0 - 3 * c0 + d0) * t * t * t);
      raw.push({ x: f(a.x, b.x, c.x, d.x), z: f(a.z, b.z, c.z, d.z) });
    }
  }
  raw.push(p[p.length - 1]!);
  const out: WayPoint[] = [];
  let s = 0, next = 0;
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1]!, b = raw[i]!, l = Math.hypot(b.x - a.x, b.z - a.z);
    for (; next <= s + l; next += every) {
      const t = (next - s) / l;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l, s: next });
    }
    s += l;
  }
  return out;
}

const valley = (id: string): readonly GP[] => TRACKS.find((t) => t.id === id)!.pts;
/** South, with the box: over the front ridge and into the valley, as far as one can see from where Mira's voice ends. */
export const oldOut = wayThrough([...PLAIN_OUT, ...valley('out').slice(0, 3)]);
/** The way back, seen from the ship like the others; he walked it the other way. Beside the way out, to its west, never quite straight. */
export const oldBack = wayThrough(
  oldOut.filter((_, i) => i % 25 === 0).map((p) => {
    const off = OLD_WAY.back + 0.24 * Math.sin(p.s * 0.71) + 0.17 * Math.sin(p.s * 0.29 + 1);
    return { x: p.x - p.dz * off, z: p.z + p.dx * off };
  }),
);
/** From the ship to where he lay when the game begins: over the knee-high rocks in one hop, as the player will come back. */
export const oldRest = wayThrough(TO_REST);

/** 0..1 towards either end of a way that is lost in the soil there. */
const fade = (s: number, all: number, first: number, last: number): number => Math.min(1, Math.max(0, s / first), Math.max(0, (all - s) / last));
/** Left and right by turns. tired: 0..1, his steps are uneven. */
export function walk(way: readonly WayPoint[], seed: number, o: { homeward?: boolean; tired?: number; foot?: number; skip?: (p: WayPoint) => boolean; k?: (s: number) => number }): OldPrint[] {
  const out: OldPrint[] = [], r = mulberry32(seed), tired = o.tired ?? 0, foot = o.foot ?? OLD_WAY.foot, turn = o.homeward ? -1 : 1;
  let side = 1;
  for (let s = 0.2; s < way[way.length - 1]!.s; s += OLD_WAY.step * (1 - 0.12 * tired + (r() - 0.5) * (0.06 + 0.5 * tired)), side = -side) {
    const p = way[Math.min(way.length - 1, Math.round(s / 0.1))]!, off = side * (foot + (r() - 0.5) * (0.03 + 0.16 * tired));
    if (o.skip?.(p)) continue;
    out.push({ x: p.x + p.dz * off, z: p.z - p.dx * off, yaw: Math.atan2(p.dx * turn, p.dz * turn) + side * turn * 0.07 + (r() - 0.5) * (0.08 + 0.45 * tired), k: o.k?.(s) ?? 1 });
  }
  return out;
}
const length = (w: readonly WayPoint[]): number => w[w.length - 1]!.s;
export const grooveK = (s: number): number => fade(s, length(oldOut), 1.2, OLD_WAY.fades);

export const outPrints = walk(oldOut, 11, { foot: OLD_WAY.haul, k: grooveK });
export const backPrints = walk(oldBack, 12, { homeward: true, tired: 1, k: (s) => fade(s, length(oldBack), 0.1, OLD_WAY.fades) });
/** Set down last of all: both boots side by side where he stopped. */
export const restPrints = ((): OldPrint[] => {
  const w = walk(oldRest, 13, { tired: 0.3, skip: (p) => Math.hypot(p.x - RIDGE_C.x, p.z - RIDGE_C.z) < OLD_WAY.hop }), e = oldRest[oldRest.length - 1]!, yaw = Math.atan2(e.dx, e.dz);
  while (w.length && Math.hypot(w[w.length - 1]!.x - e.x, w[w.length - 1]!.z - e.z) < 0.5) w.pop();
  return [...w, ...[1, -1].map((side) => ({ x: e.x + e.dz * 0.21 * side, z: e.z - e.dx * 0.21 * side, yaw: yaw + side * 0.1, k: 1 }))];
})();
