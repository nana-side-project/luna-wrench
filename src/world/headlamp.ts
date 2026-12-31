// The lamp on his forehead out on the plain and in the valley: it lights by itself in the shade. The crater has its own (world/dark/set.ts).
// The light itself is the one of his eyes grown strong (actors/bolt.ts): one light more in the scene would rebuild every lit material.
import { LAMP } from '../config/ch2-ship';
import { inSun } from './sunlight';

export const HEADLAMP = { color: 0xfff0d8 } as const;
export const headlamp = {
  /** auto: on where the sun does not reach him; off: never */
  mode: 'off' as 'off' | 'auto',
  /** 0..1: how bright it is now (written here) */
  k: 0,
};
let on = false;
const at = { x: 0, z: 0 };
/** bolt.ts says where he is (this file knows no Bolt). */
export const lampPlace = (x: number, z: number): void => void ((at.x = x), (at.z = z));
/** On in the shade, off in the sun, and between the two as it was. */
export const lampWants = (sun: number, was: boolean): boolean => (was ? sun <= LAMP.off : sun < LAMP.on);
/** Once a frame while he is on the plain in chapter 2. */
export function stepHeadlamp(rdt: number): void {
  on = headlamp.mode === 'auto' && lampWants(inSun(at.x, at.z), on);
  const d = rdt / LAMP.secs;
  headlamp.k += Math.max(-d, Math.min(d, (on ? 1 : 0) - headlamp.k));
}
/** Dark at once, and off. */
export function resetHeadlamp(): void {
  headlamp.mode = 'off';
  headlamp.k = 0;
  on = false;
}
