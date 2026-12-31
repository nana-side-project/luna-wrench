// What a relay sees from where it stands (docs/design/ch2-parts/south.md 5). One question for all who ask it: the lamps on his back, the
// card, the word on the button and the setting up itself. So what is promised is what happens. Pure.
import { RELAY } from '../config/relay';
import { heightAt } from '../world/terrain';
import { losHit, losTest, type HeightFn, type LosHit } from './los';

export interface Sees {
  /** where it was asked for */
  x: number;
  z: number;
  /** m its foot was over the ground */
  up: number;
  /** ship, valley, far: is the line free, and where does it end */
  hit: [LosHit, LosHit, LosHit];
  /** how many are free */
  n: number;
}
export const newSees = (): Sees => ({ x: NaN, z: NaN, up: 0, hit: [losHit(), losHit(), losHit()], n: 0 });
/** The far end of a line (world). */
export function target(i: number, h: HeightFn = heightAt): { x: number; y: number; z: number } {
  const t = RELAY.see[i]!;
  return { x: t.x, y: (i ? h(t.x, t.z) : 0) + t.up, z: t.z };
}
const ends = new WeakMap<HeightFn, { x: number; y: number; z: number }[]>();
export function relaySees(x: number, z: number, up = 0, out: Sees = newSees(), h: HeightFn = heightAt): Sees {
  let t = ends.get(h);
  if (!t) ends.set(h, (t = RELAY.see.map((_, i) => target(i, h))));
  const y = h(x, z) + RELAY.head + up;
  out.x = x;
  out.z = z;
  out.up = up;
  out.n = 0;
  for (let i = 0; i < 3; i++) if (losTest(x, y, z, t[i]!.x, t[i]!.y, t[i]!.z, out.hit[i]!, h, RELAY.step, RELAY.tol).clear) out.n++;
  return out;
}
/** The one rule of the puzzle. */
export const allThree = (s: Sees): boolean => s.n === 3;
