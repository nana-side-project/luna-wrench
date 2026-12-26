// Where the gathering time looks when it begins, and which dark sand before Bolt his sight can name
// (story/sight-things.ts). Pure.
import { GATHER, GATHER_SIGHT, IRON } from '../config/tuning';
import { STREAKS } from './iron';
import { ironLeft, richAt } from './iron-dug';

/** A place on the plain. */
interface Flat {
  x: number;
  z: number;
}
/** What is tried, best first: m before him, and rad aside: 0.3 and then nearer and farther, in steps finer than a streak is wide. */
const AWAY = [7, 8.5, 5.5, 10, 12, 4.5, 14], ASIDE = [0.3, 0.36, 0.24, 0.42, 0.18, 0.48, 0.12, 0.54, 0.6, 0.66, 0.72, 0.78, 0.06].flatMap((o) => [o, -o]);
/** Can he dig it when he walks straight up to it? Nearer to the ship the button is for her. */
export function inReach(at: Flat, p: Flat): boolean {
  const d = Math.hypot(p.x - at.x, p.z - at.z) || 1, k = Math.max(0, 1 - 0.8 / d); // his hand is 0.8 m before him
  return Math.hypot(at.x + (p.x - at.x) * k, at.z + (p.z - at.z) * k) > IRON.askR + 0.5;
}
/** How much of a circle's ground must be dark: all of it, or where there is no such place most of it. */
const DARK = [1, 0.7];
/**
 * Where dark sand lies before him that can be seen from `eye` looking along (dx, dz): well beside him on the picture, and
 * not behind the ship, nor so near to it that he could not dig there.
 */
export function ironAhead(at: Flat, eye: Flat, dx: number, dz: number): Flat | null {
  const a = Math.atan2(dz, dx), him = Math.atan2(at.z - eye.z, at.x - eye.x);
  for (const dark of DARK)
    for (const d of AWAY)
      for (const o of ASIDE) {
        const p = { x: at.x + Math.cos(a + o) * d, z: at.z + Math.sin(a + o) * d }, vx = p.x - eye.x, vz = p.z - eye.z;
        const off = Math.atan2(vz, vx) - him;
        if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < GATHER_SIGHT.beside) continue;
        const k = Math.max(0, Math.min(1, -(eye.x * vx + eye.z * vz) / (vx * vx + vz * vz)));
        if (Math.hypot(eye.x + vx * k, eye.z + vz * k) < GATHER_SIGHT.shipR) continue;
        if (inReach(at, p) && ironLeft(p.x, p.z) && richAt(p.x, p.z, 0.9) >= dark) return p; // as large as its circle
      }
  return null;
}
/** rad he may be turned from the streak for it. */
const TURNS = [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8, 1, -1, 1.2, -1.2];
/**
 * How a gathering time begins (bearings from +x towards +z): Bolt faces along the streak nearest to him, or as near to it
 * as his hand is over dark sand, so that he can dig where he stands if it lies there at all; the view goes along the streak and
 * looks past it a little aside, on the side where neither he nor the ship covers it.
 */
export function firstLook(at: Flat): { face: number; look: number } {
  const from = (q: number): number => Math.atan2(at.z * Math.cos(q) - at.x * Math.sin(q), at.x * Math.cos(q) + at.z * Math.sin(q));
  const way = STREAKS.map((s) => s[0]).reduce((p, q) => (Math.abs(from(q)) < Math.abs(from(p)) ? q : p));
  const turn = TURNS.find((t) => ironLeft(at.x + Math.cos(way + t) * 0.8, at.z + Math.sin(way + t) * 0.8)) ?? 0;
  return { face: way + turn, look: from(way) < 0 ? way + GATHER.aside : way - GATHER.aside };
}
