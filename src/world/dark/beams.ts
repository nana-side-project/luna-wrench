// The way of the sunlight from mirror to mirror, in numbers: how a mirror has to stand, how far a beam goes and what stops it.
// Pure: the ground comes in as a function (tests/unit/dark-beams.test.ts).
import { ICE, MIRROR, ROCKS, type P2, type P3 } from './plan';

export type Turning = 'near' | 'far';
/** Directions are like Bolt's face: radians, 0 = +z (south), a quarter turn = +x (east). */
export const toward = (a: P2, b: P2): number => Math.atan2(b.x - a.x, b.z - a.z);
export const apart = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const unit = (p: P3): P3 => {
  const l = Math.hypot(p.x, p.y, p.z);
  return { x: p.x / l, y: p.y / l, z: p.z / l };
};
export const way = (a: P3, b: P3): P3 => unit({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });

/** What each mirror has to reach, and the direction that does it. The near one cannot reach the ice: the great boulder stands between. */
export const GOAL: Readonly<Record<Turning, P3>> = { near: MIRROR.far, far: { x: ICE.x, y: ICE.y + 0.9, z: ICE.z } };
export const ANSWER: Readonly<Record<Turning, number>> = { near: toward(MIRROR.near, GOAL.near), far: toward(MIRROR.far, GOAL.far) };

/** Within this it is there; within this it helps along (rad). */
export const AIM = { catch: 0.05, near: 0.17, hold: 0.45 } as const;

/** The beam that leaves a mirror turned to `a`: level, but near its goal it tips to what it has to reach. */
export function beamWay(which: Turning, a: number): P3 {
  const from = MIRROR[which], to = GOAL[which], flat = Math.hypot(to.x - from.x, to.z - from.z), off = Math.abs(apart(a, ANSWER[which]));
  const k = off < 0.12 ? 1 : off > 0.5 ? 0 : 1 - (off - 0.12) / 0.38;
  return unit({ x: Math.sin(a), y: ((to.y - from.y) / flat) * k, z: Math.cos(a) });
}
/** The normal of a mirror that sends light coming along `into` out along `out`. */
export const normalOf = (into: P3, out: P3): P3 => unit({ x: out.x - into.x, y: out.y - into.y, z: out.z - into.z });

export interface Hit {
  len: number;
  /** what stopped it: a rock (its number in ROCKS), or the ground */
  on: number | 'ground' | 'none';
}
/** How far a beam comes. Its middle counts, as wide as `half`: a rock that cuts off half of it stops it. */
export function trace(from: P3, w: P3, ground: (x: number, z: number) => number, max = 60, half = 0.35): Hit {
  let len = max, on: Hit['on'] = 'none';
  ROCKS.forEach((r, i) => {
    const flat = Math.hypot(w.x, w.z) || 1e-6, dx = w.x / flat, dz = w.z / flat, ox = r.x - from.x, oz = r.z - from.z, along = ox * dx + oz * dz, side = Math.abs(ox * dz - oz * dx), R = r.r * 0.92;
    if (along < 0 || side > R + half * 0.4) return;
    const t = (along - Math.sqrt(Math.max(0, R * R - side * side))) / flat, y = from.y + w.y * t;
    if (t > 0.3 && t < len && y - half < r.y + r.h * 0.9) (len = t), (on = i);
  });
  for (let t = 1; t < len; t += 0.25) {
    if (from.y + w.y * t - half * 0.4 <= ground(from.x + w.x * t, from.z + w.z * t)) {
      len = t;
      on = 'ground';
    }
  }
  return { len, on };
}

/** One frame of turning: the stick turns it, and close to where it should go it comes to rest by itself. Returns the new direction. */
export function turned(which: Turning, a: number, stick: number, secs: number, target = true): number {
  const off = apart(ANSWER[which], a), near = target ? Math.max(0, 1 - Math.abs(off) / AIM.near) : 0;
  const push = Math.sign(stick) * Math.min(1, Math.abs(stick)) ** 1.6 * 1.05;
  let v = push * (1 - 0.62 * near);
  if (near > 0 && (Math.abs(stick) < 0.15 || Math.sign(off) === Math.sign(stick))) v += Math.sign(off) * Math.min(Math.abs(off) / Math.max(secs, 1e-3), 0.5 * near);
  return a + v * secs;
}
