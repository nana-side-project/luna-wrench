// Her way over the ground, from the first touch to where she lies: numbers only (tests: landing.test.ts). The pictures of it
// (landing-path.ts, landing.ts) and the tracks of her feet in the soil (terrain/track-map.ts) both come from here, so they agree.
// t: seconds since her feet touched the ground.
import { DOWN } from '../config/landing';
import { OUTER } from '../config/ship';
import { rad, smooth } from '../core/math';

/** She stops moving on here. */
export const STOP = DOWN.blow + 0.4;
/** Her middle over the ground: how far along (world x), always slower, and caught by the far bank of the hollow. */
export function alongAt(t: number): number {
  const { x0, v0, v1, blow } = DOWN;
  if (t < 0) return x0 + v0 * t;
  if (t < blow) return x0 + v0 * t - ((v0 - v1) / (2 * blow)) * t * t;
  const u = Math.min(1, (t - blow) / (STOP - blow)); // the last bit, v1 * 0.4 / 2 m
  return -((v1 * (STOP - blow)) / 2) * (1 - u) ** 2;
}
/** The line she slides on, that of the dark streaks. */
export const lineZ = (x: number): number => DOWN.slope * x;
/** Her feet over the soil (m): down, one low hop, and then she drags. */
export function hopAt(t: number): number {
  if (t < 0) return -DOWN.sink * t;
  return t < DOWN.hop ? 4 * DOWN.hopUp * (t / DOWN.hop) * (1 - t / DOWN.hop) : 0;
}
/** Degrees she is still turned away from how she lies: Bolt's side goes ahead until her last breath of gas swings it round. */
export const turnAt = (t: number): number => DOWN.turn * (1 - smooth(DOWN.swing[0], DOWN.swing[1], t));

/** Her feet on the ship: azimuth (degrees), distance from her axis. */
export const FEET = [[-42, 2.47], [110, 2.42], [222, 2.45]] as const;
/** Where a foot (0 at -42, 1 the low one, 2) touches the ground at a moment (world x, z). */
export function footAt(i: 0 | 1 | 2, t: number): [x: number, z: number] {
  const [az, r] = FEET[i], a = rad(az + turnAt(t)) + OUTER, x = alongAt(t);
  return [x + Math.sin(a) * r, lineZ(x) + Math.cos(a) * r];
}
