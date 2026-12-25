// Where the sand goes into the ship: at the foot of the hull, on the side Bolt comes from. One place for everything that
// has to do with it: the circle round it (story/sight-things.ts), the stream that runs in, the light it answers with.
import type * as THREE from 'three';
import { heightAt } from './terrain';

/** m from the ship's middle, and above the ground there. */
export const PORT = { r: 2.6, y: 3.1 } as const;
/** The place for somebody who stands at (x, z). */
export function portFrom(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  const d = Math.hypot(x, z) || 1;
  return out.set((x / d) * PORT.r, heightAt(0, 0) + PORT.y, (z / d) * PORT.r);
}
