// The holes in the ship and the iron plates Bolt's sand becomes (numbers: config/ship.ts). How many are closed is a matter of
// the game's rules; which one comes next, how it flies there and how it looks is a matter of this file. EMPTY for now, but for holeAt().
import * as THREE from 'three';
import { HOLES } from '../config/ship';
import { rocket } from './rocket';

/** The plates that are on her: bit n for plate n (config/ship.ts, PLATES). Read it for the save; do not write it. */
export const plates = { bits: 0 };

/** Exactly these plates are on her, at once and without a sound (a loaded game, a restart). */
export function setPlates(bits: number): void {
  plates.bits = bits;
}
/**
 * One more plate: it leaves the hatch, climbs up and seats itself. Several on end queue by themselves. It counts from the call on
 * (`plates.bits`), so that a save made meanwhile has it. hole: only on this one; without it the open hole best seen.
 * Returns the plate's number, or -1 when there is nothing left to close.
 */
export function closePlate(_hole?: number): number {
  return -1;
}

/**
 * The torn line in hole 0. call: her windows swell as if to speak, sparks jump, the nearest three stutter, no word comes.
 * again: the same, softly. rise: its light grows, for whoever does not know what to do. Nothing happens once the tear is closed.
 */
export function tearSpeak(_how: 'call' | 'again' | 'rise'): void {}

/** The middle of a hole on the hull, in the world as she stands now: for a look at it. */
export function holeAt(hole: number, out = new THREE.Vector3()): THREE.Vector3 {
  const [a0, a1, y0, y1] = HOLES[hole]!, a = THREE.MathUtils.degToRad((a0 + a1) / 2), y = (y0 + y1) / 2;
  const r = 1.86 * Math.max(0, 1 - Math.max(0, (y - 4.6) / 7) ** 1.5) ** 0.75; // the hull's outline (art/blender/game_rocket.py)
  rocket.outer.updateMatrixWorld(true);
  return rocket.inner.localToWorld(out.set(Math.sin(a) * r, y, Math.cos(a) * r));
}
