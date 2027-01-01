// The dark sand of the plain: grains of iron, heavier than the dust. The landing burn blew the light dust off in streaks,
// old iron meteorites left round patches long before, and what broke off in the crash bounced and left rows of scars.
// Pure and always the same: the ground's shader (terrain/iron-map.ts) shows what ironAt() answers, and nothing else decides.
import { mulberry32, noise2, smooth } from '../core/math';
import { PHOTO_DIR, RABBIT, SHADOWZ, type GP } from './layout';

/** Streaks blown from under the engine: bearing (radians from +x towards +z) and length (m). They meet at the ship. */
export const STREAKS: readonly (readonly [number, number])[] = [
  [0.1, 56], [0.83, 44], [1.52, 56], [2.4, 46],
  [3.1, 38], // towards the rabbit rock: ends well before the line of puzzle 1's photo
  [3.98, 40], [4.71, 42], [5.45, 48],
];
/** Where iron meteorites fell: x, z, radius (m). They are in the ship's memories too. */
export const PATCHES: readonly (readonly [number, number, number])[] = [
  [34, -44, 6.5], [-30, 46, 7], [42, 24, 6], [0, -77, 7], [2, 70, 8.5], [72, 10, 8], [48, 58, 8],
  [-39, -58, 6.5], // clear of the way of the ear's shadow (puzzle 3)
  [-92, 32, 7.5],
];

/** One bounce of something that broke off: where, how it lay (radians), half-length and half-width. */
export interface Scar extends GP {
  yaw: number;
  l: number;
  w: number;
}
/** Three bounces in a row, ever shorter ones: from `at` along `yaw`. */
function bounces(at: GP, yaw: number, steps: readonly [number, number]): Scar[] {
  let { x, z } = at;
  return [0, steps[0], steps[1]].map((d, i) => {
    x += Math.cos(yaw) * d;
    z += Math.sin(yaw) * d;
    return { x, z, yaw: yaw + [0.1, -0.16, 0.2][i]!, l: [1.5, 1.25, 1.05][i]!, w: [0.62, 0.6, 0.62][i]! };
  });
}
/** A point of puzzle 1's photo line, d metres back from the rabbit rock. */
const onLine = (d: number): GP => ({ x: RABBIT.x + PHOTO_DIR.x * d, z: RABBIT.z + PHOTO_DIR.z * d });
/** The pump's own scars, down the line the photo was taken from. It lies in the one he comes to. */
export const PUMP_SCARS: readonly Scar[] = bounces(onLine(31.1), Math.atan2(-PHOTO_DIR.z, -PHOTO_DIR.x), [5.6, 5.5]);
/** Scars like them all over the plain, from plates and pipes that came to nothing: a scar alone tells nothing. */
export const OTHER_SCARS: readonly Scar[] = [
  ...bounces({ x: 21, z: 15 }, 0.35, [6.4, 5]), ...bounces({ x: -24, z: 9 }, 2.95, [6, 4.6]), ...bounces({ x: 18, z: -22 }, -1.1, [6.8, 5.2]),
  ...bounces({ x: -47, z: 63 }, 3.7, [6.2, 5]), ...bounces({ x: -14, z: 52 }, 1.9, [7, 5.4]),
];

/** Half width of a streak, d metres out. */
const half = (d: number, len: number): number => (0.8 + 1.5 * Math.min(1, d / 34)) * Math.min(1, (len - d) / 10 + 0.25);
interface Ray { c: number; s: number; d0: number; len: number; w: number }
const ray = (a: number, d0: number, len: number, w: number): Ray => ({ c: Math.cos(a), s: Math.sin(a), d0, len, w });
const RAYS = STREAKS.map(([a, len]) => ray(a, 0, len, 0));
/** Thin splinters that lie along the streaks. */
const SPLINTERS = ((): Ray[] => {
  const r = mulberry32(88);
  return STREAKS.flatMap(([a, len]) => Array.from({ length: 5 }, () => ray(a + (r() - 0.5) * 0.34, 9 + r() * (len - 22), 5 + r() * 9, 0.28 + r() * 0.3)));
})();
type Turned = Scar & { c: number; s: number };
const SCARS: Turned[] = [...PUMP_SCARS, ...OTHER_SCARS].map((s) => ({ ...s, c: Math.cos(s.yaw), s: Math.sin(s.yaw) }));

/* ---------- what can reach each 8 m cell, so that a question costs next to nothing where the soil is pale ---------- */
interface Cell { rays: Ray[]; splinters: Ray[]; scars: Turned[]; patches: (readonly [number, number, number])[] }
const CELL = 8, HALF = 13; // cells to each side
/** The dark sand lies within this many metres of the ship, along x and z. */
export const IRON_HALF = CELL * HALF;
const CELLS: (Cell | null)[] = [];
for (let j = -HALF; j < HALF; j++)
  for (let i = -HALF; i < HALF; i++) {
    const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, R = (CELL / 2) * Math.SQRT2;
    const nearRay = (q: Ray, wide: number): boolean => {
      const u = Math.min(q.d0 + q.len, Math.max(q.d0, x * q.c + z * q.s));
      return Math.hypot(x - u * q.c, z - u * q.s) < R + wide;
    };
    const near = (r: number) => (p: GP): boolean => Math.hypot(p.x - x, p.z - z) < R + r;
    const c = { rays: RAYS.filter((q) => nearRay(q, 4.5)), splinters: SPLINTERS.filter((q) => nearRay(q, 1)), scars: SCARS.filter(near(3)), patches: PATCHES.filter(([px, pz, pr]) => near(pr + 2.5)({ x: px, z: pz })) };
    CELLS.push(c.rays.length + c.splinters.length + c.scars.length + c.patches.length ? c : null);
  }
function cellAt(x: number, z: number): Cell | null {
  const i = Math.floor(x / CELL) + HALF, j = Math.floor(z / CELL) + HALF;
  return i < 0 || j < 0 || i >= 2 * HALF || j >= 2 * HALF ? null : CELLS[j * 2 * HALF + i]!;
}

const NONE = -9;
const rag = (x: number, z: number): number => noise2(x * 0.85 + 60, z * 0.85 + 60) - 0.5;
const fine = (x: number, z: number): number => noise2(x * 2.6 + 9, z * 2.6 + 30) - 0.5;
/** From metres inside the edge to 0..1; the edge is half a metre soft. */
const soft = (e: number, f: number): number => (e < -0.4 ? 0 : smooth(-0.2, 0.2, e + f * 0.16));

/** 0..1: how much of the soil is iron because of the landing: streaks, their splinters, and the scars. */
export function ironLanding(x: number, z: number): number {
  const cell = cellAt(x, z);
  if (!cell || !(cell.rays.length || cell.splinters.length || cell.scars.length)) return 0;
  const r = rag(x, z), f = fine(x, z);
  let e = NONE;
  for (const q of cell.rays) {
    const u = x * q.c + z * q.s;
    if (u < 0 || u > q.len) continue;
    // a jet is no ruler: it wavers a little on its way out
    const v = Math.abs(z * q.c - x * q.s + (noise2(u * 0.07 + q.len, q.s * 9) - 0.5) * 0.09 * u);
    // they meet in a star under the engine; farther out they are torn into pieces
    let h = (u < 5 ? 0.35 + u * 0.11 : half(u, q.len)) - v + r * 0.75 * Math.min(1, u / 14);
    if (h > 0 && u > 14) h -= 2.6 * smooth(0.6, 0.8, noise2(u * 0.5 + q.len, v * 0.45 + q.c * 9)) * smooth(14, 50, u);
    if (h > e) e = h;
  }
  for (const q of cell.splinters) {
    const u = (x * q.c + z * q.s - q.d0) / q.len;
    if (u > 0 && u < 1) e = Math.max(e, q.w * Math.sin(Math.PI * Math.sqrt(u)) - Math.abs(z * q.c - x * q.s) + f * 0.2);
  }
  for (const s of cell.scars) {
    const dx = x - s.x, dz = z - s.z;
    if (dx * dx + dz * dz > 9) continue;
    const u = dx * s.c + dz * s.s, v = dz * s.c - dx * s.s, a = Math.atan2(v / s.w, u / s.l), k = Math.hypot(u / s.l, v / s.w);
    // an oval torn at its far end, where the grains flew on in tongues
    const tongue = Math.max(0, Math.cos(a)) ** 2 * Math.max(0, noise2(a * 5 + s.x, s.z) - 0.35) * 1.5;
    e = Math.max(e, (1 + tongue - k) * s.w + r * 0.35 + f * 0.3);
  }
  const k = soft(e, f);
  return k && k * clearOfCold(x, z);
}
/** 0..1: how much of the soil is iron from the old meteorites. */
export function ironOld(x: number, z: number): number {
  const cell = cellAt(x, z);
  if (!cell) return 0;
  for (const [px, pz, pr] of cell.patches) {
    const d = pr - Math.hypot(x - px, z - pz);
    if (d < -2.5) continue;
    const f = fine(x, z);
    return soft(d + rag(x, z) * 2.6 + f * 0.6, f) * clearOfCold(x, z);
  }
  return 0;
}
/**
 * The cold places stay clear of it: there the frost is what counts (puzzle 4), and dark sand must not look like its sign.
 * Only the hollow of puzzle 1 keeps the pump's scars.
 */
const COLD = SHADOWZ.filter((_, i) => i !== 3);
function clearOfCold(x: number, z: number): number {
  let k = 1;
  for (const c of COLD) k = Math.min(k, smooth(c.r + 1, c.r + 3, Math.hypot(x - c.x, z - c.z)));
  return k;
}
/** Can there be any dark sand in this place's 8 m cell? */
export const mayBeIron = (x: number, z: number): boolean => cellAt(x, z) !== null;
/** 0..1: how dark with iron the soil is at (x, z), as the player sees it now. */
export const ironAt = (x: number, z: number): number => Math.max(ironLanding(x, z), ironOld(x, z));
