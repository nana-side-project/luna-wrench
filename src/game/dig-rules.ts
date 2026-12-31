// Where a dig finds the part. One rule for the act and for the words 「ここを掘る」 (game/interact.ts), so that they can
// never say different things. Pure, unit-tested (tests/unit/dig-rules.test.ts); the browser half is tests/e2e/dig-here.mjs.
import type { GP } from '../world/layout';

/** m before his middle his hand goes into the ground. */
export const ARM = 0.8;
/** Where that is, for one who stands at p and looks along `face`. */
export const handAt = (p: GP, face: number): GP => ({ x: p.x + Math.sin(face) * ARM, z: p.z + Math.cos(face) * ARM });
/** The part at home, found from so near (hit, m), lies within reach of a hand at h. */
export const within = (h: GP, home: GP, hit: number): boolean => Math.hypot(h.x - home.x, h.z - home.z) < hit;
export const faceTo = (from: GP, to: GP): number => Math.atan2(to.x - from.x, to.z - from.z);

/**
 * Can he find it from here? 'hand': with his hand where it is; 'turn': once he has turned to it, which he does as he
 * begins to dig; null: not from here, whichever way he turns.
 */
export function reach(p: GP, face: number, home: GP, hit: number): 'hand' | 'turn' | null {
  if (within(handAt(p, face), home, hit)) return 'hand';
  return within(handAt(p, faceTo(p, home)), home, hit) ? 'turn' : null;
}
