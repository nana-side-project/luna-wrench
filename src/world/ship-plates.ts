// The holes in the ship and the iron plates Bolt's sand becomes (numbers: config/ship.ts). How many are closed is a matter of
// the game's rules; which one comes next, how it flies there and how it looks is a matter of this file.
import * as THREE from 'three';
import { HOLES, PLATES, PLATE_ORDER } from '../config/ship';
import { rocket } from './rocket';
import { hullR, pol } from './ship-stance';
import { heatPiece, movePiece, showPieces } from './ship-mend';

/** The plates that are on her: bit n for plate n (config/ship.ts, PLATES). Read it for the save; do not write it. */
export const plates = { bits: 0 };

const has = (n: number, bits = plates.bits): boolean => ((bits >> n) & 1) === 1;
const closed = (hole: number): boolean => Array.from({ length: PLATES.each }, (_, i) => hole * PLATES.each + i).every((n) => has(n));
function show(): void {
  const on: Record<string, boolean> = {};
  for (let n = 0; n < PLATES.all; n++) on[`plate${n}`] = on[`bolts${n}`] = has(n);
  HOLES.forEach((_, i) => (on[`hole${i}`] = !closed(i)));
  on.line = on.ends = !closed(0);
  showPieces(on);
}

/** The first n plates in the order an old save, which knows only how much iron she has had, is taken to have them. */
export const platesFor = (n: number): number => PLATE_ORDER.slice(0, n).reduce<number>((a, p) => a | (1 << p), 0);

/** Exactly these plates are on her, at once and without a sound (a loaded game, a restart). */
export function setPlates(bits: number): void {
  plates.bits = bits & (2 ** PLATES.all - 1);
  for (let n = 0; n < PLATES.all; n++) {
    movePiece(`plate${n}`, null);
    movePiece(`bolts${n}`, null);
    heatPiece(`plate${n}`, 0);
  }
  show();
}
export function closePlate(_hole?: number): number {
  return -1;
}
export function tearSpeak(_how: 'call' | 'again' | 'rise'): void {}
export function stepPlates(_rdt: number): void {}

/** The middle of a hole on the hull, in the world as she stands now: for a look at it. */
export function holeAt(hole: number, out = new THREE.Vector3()): THREE.Vector3 {
  const [a0, a1, y0, y1] = HOLES[hole]!, y = (y0 + y1) / 2;
  rocket.outer.updateMatrixWorld(true);
  return rocket.inner.localToWorld(out.copy(pol((a0 + a1) / 2, hullR(y), y)));
}
