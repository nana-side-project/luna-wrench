// Directions in the world, as Bolt's face counts them: radians, 0 = +z (south), a quarter turn = +x (east). What the light does is light.ts.
import type { P2, P3 } from './plan';

export const toward = (a: P2, b: P2): number => Math.atan2(b.x - a.x, b.z - a.z);
export const apart = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const unit = (p: P3): P3 => {
  const l = Math.hypot(p.x, p.y, p.z) || 1;
  return { x: p.x / l, y: p.y / l, z: p.z / l };
};
/** The normal of a mirror that sends light coming along `into` out along `out`. */
export const normalOf = (into: P3, out: P3): P3 => unit({ x: out.x - into.x, y: out.y - into.y, z: out.z - into.z });
