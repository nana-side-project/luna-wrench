// Where the plain is drawn exactly: a disc round the ship, and, once the south is open, the corridor of the valley. Pure.
// Where he may walk there: valley-walk.ts.

/** Bolt can walk to 128 m (MOVE.commsRadius). Beyond this (m from the ship) the drawn ground may differ from heightAt. */
export const WALK_EDGE = 130;
/** The corridor, world coordinates (z = south). */
export const CORRIDOR = { x0: -75, x1: 45, z0: 118, z1: 252, round: 6 } as const;
/** The square (its north-west corner, m a side) of the valley's own maps, ground_south*.jpg (art/blender/game_ground.py). */
export const SOUTH_MAP = { x: -95, z: 114, size: 160 } as const;
const south = { open: false, tell: [] as (() => void)[], ahead: [] as (() => void)[] };
/** Chapter 1 never opens it, so its pictures stay as they are. */
export function openSouth(on: boolean): void {
  if (on === south.open) return;
  if (on) prepareSouth();
  south.open = on;
  for (const f of south.tell) f();
}
/** Work to be done once, before the south opens for the first time. */
export const beforeSouth = (f: () => void): void => void south.ahead.push(f);
/** Do it now, where nobody sees that the picture stands for a moment (world/valley-rules.ts asks for it as the evening's play begins, in the dark). */
export function prepareSouth(): void {
  const was = south.open;
  south.open = true; // they ask for the ground as it will be drawn
  while (south.ahead.length) south.ahead.shift()!();
  south.open = was;
}
/** The ground as it is drawn while the south is open, asked for while it may not be: nobody is told. */
export function asOpen<T>(f: () => T): T {
  const was = south.open;
  south.open = true;
  try {
    return f();
  } finally {
    south.open = was;
  }
}
/** Whoever draws something out there puts it right when the south opens or closes. */
export const onSouth = (f: () => void): void => void south.tell.push(f);
export const southOpen = (): boolean => south.open;
/** m into a rounded box: > 0 inside. */
export function inBox(x: number, z: number, x0: number, x1: number, z0: number, z1: number, round: number): number {
  const dx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + round, dz = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + round;
  return round - Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) - Math.min(Math.max(dx, dz), 0);
}
/** m from the ship; in the corridor and round it m from its edge as if that were the edge of the disc: what is drawn exactly lies within WALK_EDGE. */
export function reach(x: number, z: number): number {
  const r = Math.sqrt(x * x + z * z), c = CORRIDOR;
  return south.open && r > WALK_EDGE ? Math.min(r, WALK_EDGE - inBox(x, z, c.x0, c.x1, c.z0, c.z1, c.round)) : r;
}
/** The same for a shader; uSouth is 1 while the south is open. */
export const uSouth = { value: 0 };
const mid = (a: number, b: number): string => ((a + b) / 2).toFixed(1), half = (a: number, b: number, r: number): string => ((b - a) / 2 - r).toFixed(1);
export const REACH_GLSL = `
uniform float uSouth;
float reachOf(vec2 p) {
  float r = length(p);
  if (uSouth > .5 && r > ${WALK_EDGE.toFixed(1)}) {
    vec2 q = abs(p - vec2(${mid(CORRIDOR.x0, CORRIDOR.x1)}, ${mid(CORRIDOR.z0, CORRIDOR.z1)})) - vec2(${half(CORRIDOR.x0, CORRIDOR.x1, CORRIDOR.round)}, ${half(CORRIDOR.z0, CORRIDOR.z1, CORRIDOR.round)});
    r = min(r, ${(WALK_EDGE - CORRIDOR.round).toFixed(1)} + length(max(q, 0.)) + min(max(q.x, q.y), 0.));
  }
  return r;
}`;
onSouth(() => void (uSouth.value = south.open ? 1 : 0));
/** m to the edge of what is drawn exactly: > 0 inside, < 0 outside. */
export const edgeDist = (x: number, z: number): number => WALK_EDGE - reach(x, z);
export const inWalk = (x: number, z: number): boolean => edgeDist(x, z) >= 0;
