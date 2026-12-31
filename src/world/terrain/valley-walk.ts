// Where he may walk in the evening of chapter 2: the plain as far as her voice reaches, the floor of the valley once it is open, and nothing
// that is too steep for him. Pure; world/valley-rules.ts makes a game of it, tests/unit/ch2-land.test.ts floods it.
import { GULLY, STRAY_BAY } from '../../areas/south';
import { MOVE } from '../../config/tuning';
import { getFeature, heightAt, heightCh1 } from '../terrain';
import type { ValleyFeature } from './features';
import { inBox } from './region';

/* ---------- where he may stand ---------- */
/** The strip along the crater's edge; `end`: here the ground breaks off. */
export const RIM = { x0: -28, x1: -17.5, z0: 224, end: 239.5 } as const;
/** m he may go up the foot of a wall. The walls themselves are too steep; this only closes the gaps between them. */
const FOOT = 1;
let valley: ValleyFeature | null = null;
/** m into the floor of the valley: > 0 inside. */
export function valleyDist(x: number, z: number): number {
  const v = (valley ??= getFeature<ValleyFeature>('south.valley')!), q0 = v.smoothQuery(x, z);
  let best = q0 && q0.s > v.stationS[0]! ? Math.min(v.paramsAt(q0.s).hw + FOOT - Math.abs(q0.e), 236 - z) : -1e3;
  const s = STRAY_BAY, g = GULLY, c = Math.cos(g.yaw), q = Math.sin(g.yaw), gx = (x - g.x) * c - (z - g.z) * q, gz = (x - g.x) * q + (z - g.z) * c;
  best = Math.max(best, inBox(x, z, s.x - s.hx, s.x + s.hx, s.z - s.hz, s.z + s.hz, s.round));
  best = Math.max(best, Math.min(inBox(gx, gz, -g.hx - 6, g.hx, -g.hz, g.hz, g.round), g.end - x));
  return Math.max(best, inBox(x, z, RIM.x0, RIM.x1, RIM.z0, RIM.end, 1));
}
/** The nearest place where he may stand: on the plain as far as her voice reaches, and in the valley once it is open. */
export function intoValley(x: number, z: number, open: boolean): { x: number; z: number; out: boolean } {
  const dist = (x: number, z: number): number => Math.max(MOVE.commsRadius - Math.hypot(x, z), open ? valleyDist(x, z) : -Infinity);
  let d = dist(x, z);
  const out = d < 0;
  for (let i = 0; d < 0 && i < 8; i++) {
    const e = 0.05, gx = dist(x + e, z) - dist(x - e, z), gz = dist(x, z + e) - dist(x, z - e), l = Math.hypot(gx, gz) || 1;
    x += (gx / l) * (0.001 - d);
    z += (gz / l) * (0.001 - d);
    d = dist(x, z);
  }
  return { x, z, out };
}

/* ---------- what is too steep ---------- */
/** He neither walks up nor stands on ground steeper than this (tangent of 42 degrees). The way through the valley: 14 at most, the hill 21. Out of the trench he jumps. */
export const STEEP = Math.tan((42 * Math.PI) / 180);
const slope = { x: 0, z: 0, k: 0 };
/** The ground's slope where chapter 2 has shaped it (k: its tangent, x and z: which way it rises). The plain's own rilles and craters stay as free as in chapter 1. */
export function steepness(x: number, z: number): { x: number; z: number; k: number } {
  const e = 0.2;
  slope.x = slope.z = slope.k = 0;
  if (z < 80 || Math.abs(heightAt(x, z) - heightCh1(x, z)) < 0.05) return slope;
  const gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e), k = Math.hypot(gx, gz);
  if (k > 1e-6) Object.assign(slope, { x: gx / k, z: gz / k, k });
  return slope;
}
/** What he slides down, null where he stands firm. With his toes against the foot of a wall he stands: from there he can jump. */
export function slidesOn(x: number, z: number): typeof slope | null {
  const s = steepness(x, z);
  return s.k > STEEP && heightAt(x, z) - heightAt(x - s.x * 0.4, z - s.z * 0.4) > 0.4 ? s : null;
}
/**
 * From where he stood to where the stick would take him: a wall does not let him up, he goes along it. `feet`: how high he is; a wall that
 * he is already over is no wall.
 */
export function alongWalls(x0: number, z0: number, x: number, z: number, feet: number): { x: number; z: number } {
  const n = Math.ceil(Math.hypot(x - x0, z - z0) / 0.3), dx = (x - x0) / n, dz = (z - z0) / n;
  let p = { x: x0, z: z0 };
  for (let i = 0; i < n; i++) p = oneStep(p.x, p.z, p.x + dx, p.z + dz, feet = Math.max(feet, i ? heightAt(p.x, p.z) : feet));
  return p;
}
function oneStep(x0: number, z0: number, x: number, z: number, feet: number): { x: number; z: number } {
  for (let i = 0; i < 3; i++) {
    if (heightAt(x, z) <= feet + 1e-4) return { x, z };
    const s = steepness(x, z), up = (x - x0) * s.x + (z - z0) * s.z;
    if (s.k <= STEEP || up <= 0) return { x, z };
    x -= s.x * (up + 1e-4);
    z -= s.z * (up + 1e-4);
  }
  const s = steepness(x, z);
  return heightAt(x, z) > feet + 1e-4 && s.k > STEEP ? { x: x0, z: z0 } : { x, z };
}
