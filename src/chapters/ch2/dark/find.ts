// Finding a plate with the lamp, in numbers: how far off the middle of his light it is, whether anything stands between, and how
// often the dark answers. Pure (tests/unit/dark-floor.test.ts).
import { ROCKS, type P2 } from '../../../world/dark/plan';
import { apart, toward } from '../../../world/dark/beams';

const RAD = Math.PI / 180;
/** cone: half of what the lamp covers, and a little that a plate gives (deg); reach: m; ping: s between two, far off and dead ahead; from: so far off it is heard at all (deg); see: s it must lie in the light. */
export const FIND = { cone: 30, reach: 40, ping: [2.4, 0.42], from: 75, see: 0.16 } as const;

/** Nothing of the big rocks between two points over the floor. */
export function clear(a: P2, b: P2): boolean {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1e-6;
  return !ROCKS.some((r) => {
    const t = ((r.x - a.x) * dx + (r.z - a.z) * dz) / l;
    return t > 0 && t < l && Math.abs((r.x - a.x) * dz - (r.z - a.z) * dx) / l < r.r * 0.85;
  });
}
export interface Look {
  /** rad from the middle of the light: + to his left */
  off: number;
  dist: number;
  clear: boolean;
  lit: boolean;
}
export function look(from: P2, yaw: number, at: P2): Look {
  const dist = Math.hypot(at.x - from.x, at.z - from.z), off = apart(toward(from, at), yaw), free = clear(from, at);
  return { off, dist, clear: free, lit: free && dist < FIND.reach && Math.abs(off) < FIND.cone * RAD };
}
/** Seconds until the next ping, or null: it is not heard this way. */
export function pingGap({ off, clear }: Look): number | null {
  const k = Math.abs(off) / (FIND.from * RAD);
  if (k > 1) return null;
  return (FIND.ping[1] + (FIND.ping[0] - FIND.ping[1]) * k) * (clear ? 1 : 1.4);
}
