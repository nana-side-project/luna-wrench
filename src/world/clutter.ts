// The small company of the plain: clusters of low stones round boulders, on crater rims and along rilles, rubble under
// the engine, and broken blocks at the foot of the wall rock and the rabbit rock. Only for the eye: nothing to bump
// into, and nothing where the player digs, walks up to something or lines up a photo. Pure and always the same.
import { mulberry32, rad } from '../core/math';
import { RABBIT_COLLIDERS, WALL_COLLIDERS } from './banks';
import type { HeightFn } from '../game/los';
import { heightAt } from './terrain';
import { WALK_EDGE } from './terrain/mesh-clip';
import { BENCH } from '../config/tools';
import { BASES, CRATERS, EP2, OPENING_START, P4, RABBIT, RIDGE_C, RILLES, SKIP_START, T2, VIEW, W, WALL_C, addG, type GP } from './layout';

/** A stone at x, z of half-size s. */
export interface Stone extends GP {
  s: number;
}

/**
 * Where a stone lies, y of the soil under it: `ground` is the drawn surface (mesh.ts groundAt), which beyond Bolt's reach
 * is not heightAt's and is drawn with cells of some metres. Out there it lies as low as the lowest point round it; on a cliff
 * no stone holds: null.
 */
export function seat(ground: HeightFn, x: number, z: number): number | null {
  const y = ground(x, z);
  if (x * x + z * z <= (WALK_EDGE - 1) ** 2) return y;
  const e = 4, a = ground(x - e, z), b = ground(x + e, z), c = ground(x, z - e), d = ground(x, z + e);
  if (Math.hypot(b - a, d - c) > 2 * e * 0.4) return null;
  return Math.min(y, a, b, c, d) - 0.15;
}

/** The hatch where Bolt talks to Mira and repairs: bearing from +z towards +x, as in rocket.ts. */
const HATCH = 0.35;
/** Puzzle 3's answer (P3 in p3-shadow.ts; the shadow tip of the ear). */
export const SHADOW_TIP: GP = { x: -55.6, z: -33.9 };
/** Circles that stay clear. */
const CLEAR: (GP & { r: number })[] = [
  { ...VIEW, r: 5 }, { ...T2, r: 3 }, { ...P4, r: 3 }, { ...SHADOW_TIP, r: 3 }, { ...OPENING_START, r: 3 }, { ...SKIP_START, r: 2 }, { ...W(-4.5, 3.5), r: 0.9 }, { x: BENCH.at[0], z: BENCH.at[1], r: 1.9 },
  ...BASES.map((b) => ({ ...b, r: 7 })),
];
/** Walks and lines of sight that stay clear: from, to, half-width. */
const LINES: [GP, GP, number][] = [
  [VIEW, addG(VIEW, { x: RABBIT.x - VIEW.x, z: RABBIT.z - VIEW.z }, 0.8), 1.6],
  [OPENING_START, RIDGE_C, 1.1], [RIDGE_C, W(1, 4), 1.1],
  ...[VIEW, T2, SHADOW_TIP, P4].map((p): [GP, GP, number] => [W(0.9, -4.4), p, 0.8]),
];
function clear(x: number, z: number): boolean {
  if (CLEAR.some((c) => (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r)) return false;
  return !LINES.some(([a, b, w]) => {
    const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    return (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2 < w * w;
  });
}

/** `rocks`: the approved scatter, whose larger ones gather the smaller round them. */
export function clutter(rocks: readonly Stone[]): Stone[] {
  const rng = mulberry32(909), out: Stone[] = [], TAU = Math.PI * 2;
  const put = (x: number, z: number, s: number): void => {
    if (x * x + z * z > 3.6 ** 2 && clear(x, z)) out.push({ x, z, s });
  };
  /** One dominant stone and its splinters. */
  const cluster = (x: number, z: number, spread: number, most = 0.3): void => {
    const n = 3 + Math.floor(rng() * 5), turn = rng() * TAU;
    for (let i = 0; i < n; i++) {
      const a = turn + (rng() - 0.5) * 2.6, d = i ? spread * (0.25 + 0.75 * rng()) : 0;
      put(x + Math.cos(a) * d, z + Math.sin(a) * d, i ? 0.06 + 0.14 * rng() ** 1.6 : most * (0.65 + 0.35 * rng()));
    }
  };
  for (const r of rocks) {
    if (r.s < 0.3 || Math.hypot(r.x, r.z) > 125) continue;
    for (let i = 0, n = 3 + Math.floor(r.s * 7); i < n; i++) {
      const a = rng() * TAU, d = r.s * (1.0 + 1.3 * rng() ** 1.5);
      put(r.x + Math.cos(a) * d, r.z + Math.sin(a) * d, 0.06 + 0.16 * rng() ** 1.8);
    }
  }
  for (const c of CRATERS) {
    if (c.r < 3 || Math.hypot(c.x, c.z) > 125 || (c.x === 0 && c.z === 0)) continue;
    for (let i = 0; i < c.r * 1.3; i++) {
      const a = rng() * TAU, d = c.r * (0.88 + 0.35 * rng());
      cluster(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, 0.9);
    }
  }
  for (const r of RILLES)
    for (const p of r.pts) {
      if (rng() < 0.45) continue;
      const side = rng() < 0.5 ? -1 : 1, d = 3.5 + rng() * 1.3;
      cluster(p.x + r.ax.z * side * d, p.z - r.ax.x * side * d, 0.8, 0.24);
    }
  // and across the open plain, thinning out with the distance from the rocket
  for (let i = 0; i < 420; i++) {
    const a = rng() * TAU, d = 6 + 118 * rng() ** 0.75;
    cluster(Math.cos(a) * d, Math.sin(a) * d, 0.5 + 1.1 * rng());
  }

  // rubble the landing blew out from under the engine, thickest at the edge of the bowl and against the footpads
  const pads = [[-42, 2.47], [110, 2.6], [222, 2.45]].map(([az, r]) => ({ x: Math.sin(rad(az) + HATCH) * r, z: Math.cos(rad(az) + HATCH) * r }));
  for (let i = 0; i < 230; i++) {
    const p = i % 3 ? null : pads[(i / 3) % 3], a = rng() * TAU, d = p ? 0.62 + 0.45 * rng() : 0.5 + 3.6 * Math.sqrt(rng());
    const x = (p?.x ?? 0) + Math.sin(a) * d, z = (p?.z ?? 0) + Math.cos(a) * d, r = Math.hypot(x, z);
    const off = Math.abs(((Math.atan2(x, z) - HATCH + 3 * Math.PI) % TAU) - Math.PI), mat = Math.hypot(x - 3.5 * Math.sin(rad(-78)), z - 3.5 * Math.cos(rad(-78)));
    if ((off < 0.42 && r > 1.5) || mat < 1.35 || pads.some((q) => Math.hypot(x - q.x, z - q.z) < 0.6)) continue;
    // under the ship, where Bolt cannot go, up to 0.3 m high
    out.push({ x, z, s: (r < 2.7 ? 0.05 + 0.15 * rng() ** 1.7 : 0.04 + 0.08 * rng() ** 2) });
  }
  // blocks fallen from the wall rock: large where its colliders reach, small further out
  for (let i = 0; i < 70; i++) {
    const side = i % 3 ? 1 : -1, big = i < 16, u = (rng() * 2 - 1) * 9.3, v = side * (big ? 1.9 + 0.35 * rng() : WALL_COLLIDERS.r + 0.2 + 1.9 * rng() ** 1.6), g = addG(WALL_C, EP2, u);
    out.push({ x: g.x - EP2.z * v, z: g.z + EP2.x * v, s: big ? 0.35 + 0.45 * rng() : 0.06 + 0.13 * rng() ** 1.5 });
  }
  // talus round the rabbit rock, thinning outwards
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * TAU + rng() * 0.1, c = Math.cos(a), s = Math.sin(a), big = i % 6 === 0;
    let r = 0;
    for (const k of RABBIT_COLLIDERS) {
      const q = k.r * k.r - (k.x * s) ** 2;
      if (q >= 0) r = Math.max(r, k.x * c + Math.sqrt(q));
    }
    const d = r + (big ? 0.1 : 0.35 + 2.6 * rng() ** 1.7), g = addG(RABBIT, EP2, c * d);
    out.push({ x: g.x - EP2.z * s * d, z: g.z + EP2.x * s * d, s: big ? 0.28 + 0.2 * rng() : 0.05 + 0.13 * rng() ** 1.5 });
  }
  // and along the foot of the ridge
  for (let i = 0; i < 44; i++) {
    const g = addG(RIDGE_C, EP2, (rng() * 2 - 1) * 5.9), v = (rng() < 0.5 ? -1 : 1) * (0.95 + 1.0 * rng() ** 1.6);
    out.push({ x: g.x - EP2.z * v, z: g.z + EP2.x * v, s: 0.05 + 0.13 * rng() ** 1.6 });
  }
  // debris at the foot of the long bank south of the ruins, most of it round the west end, which stood there like a cut board
  for (let i = 0; i < 90; i++) {
    const a = rng() * TAU, d = 1.6 + 3 * rng() ** 1.4, end = i % 3 > 0;
    const x = end ? -31.8 + Math.cos(a) * d : -31 + 34 * rng() ** 1.4, z = end ? 118.3 + Math.sin(a) * d * 0.9 : 115.9 - 1.3 * rng() ** 2;
    if (Math.hypot(heightAt(x + 0.3, z) - heightAt(x - 0.3, z), heightAt(x, z + 0.3) - heightAt(x, z - 0.3)) < 0.2) out.push({ x, z, s: 0.08 + 0.22 * rng() ** 1.6 }); // not on the face itself
  }
  return out;
}
