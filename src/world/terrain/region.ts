// Where the plain is drawn exactly: a disc round the ship, and, once the south is open, the corridor of the valley. Pure.
// Where he may walk there: valley-walk.ts.

/** Bolt can walk to 128 m (MOVE.commsRadius). Beyond this (m from the ship) the drawn ground may differ from heightAt. */
export const WALK_EDGE = 130;
/** The corridor, world coordinates (z = south). */
export const CORRIDOR = { x0: -75, x1: 45, z0: 118, z1: 252, round: 6 } as const;
const south = { open: false };
/** Chapter 1 never opens it, so its pictures stay as they are. */
export const openSouth = (on: boolean): void => void (south.open = on);
export const southOpen = (): boolean => south.open;
/** m into a rounded box: > 0 inside. */
export function inBox(x: number, z: number, x0: number, x1: number, z0: number, z1: number, round: number): number {
  const dx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + round, dz = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + round;
  return round - Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) - Math.min(Math.max(dx, dz), 0);
}
/** m to the edge of what is drawn exactly: > 0 inside, < 0 outside. */
export function edgeDist(x: number, z: number): number {
  const disc = WALK_EDGE - Math.hypot(x, z), c = CORRIDOR;
  return south.open ? Math.max(disc, inBox(x, z, c.x0, c.x1, c.z0, c.z1, c.round)) : disc;
}
export const inWalk = (x: number, z: number): boolean => edgeDist(x, z) >= 0;
