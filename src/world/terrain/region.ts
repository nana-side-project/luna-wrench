// Where the plain is drawn and walked exactly: a disc round the ship, and, once the south is open, the corridor of the valley. Pure.
// STUB in part (package land): the numbers are here, the drawn ground does not ask it yet.
import { WALK_EDGE } from './mesh-clip';

/** The corridor, world coordinates (z = south). */
export const CORRIDOR = { x0: -75, x1: 45, z0: 118, z1: 252, round: 6 } as const;
const south = { open: false };
/** Chapter 1 never opens it, so its pictures stay as they are. */
export const openSouth = (on: boolean): void => void (south.open = on);
export const southOpen = (): boolean => south.open;
/** m to the edge of what is drawn exactly: > 0 inside, < 0 outside. */
export function edgeDist(x: number, z: number): number {
  const disc = WALK_EDGE - Math.hypot(x, z);
  if (!south.open) return disc;
  const c = CORRIDOR, dx = Math.abs(x - (c.x0 + c.x1) / 2) - (c.x1 - c.x0) / 2 + c.round, dz = Math.abs(z - (c.z0 + c.z1) / 2) - (c.z1 - c.z0) / 2 + c.round;
  const box = c.round - Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) - Math.min(Math.max(dx, dz), 0);
  return Math.max(disc, box);
}
export const inWalk = (x: number, z: number): boolean => edgeDist(x, z) >= 0;
