// His boots and the old prints: which row he goes along, and whether his feet fall into it. No words, no sound: who asks is told.
// STUB (package ship).
import type { OldRow } from './valley-rows';

export interface Fit {
  /** the row under his boots (within 0.6 m); null: none */
  row: OldRow | null;
  /** he goes the way its toes point */
  along: boolean;
  /** 0..1: how well the last steps fell into prints */
  fits: number;
  /** m to the groove of the box, 99: none near */
  groove: number;
}
export const oldFit = {
  /** drawn feet go to the prints */
  on: false,
  now: { row: null, along: false, fits: 0, groove: 99 } as Fit,
};
/** His boot has come down into an old print: no new one is left there (main.ts asks, before stepFit() has seen this frame). */
export const fitsNow = (): boolean => oldFit.on && oldFit.now.row !== null;
/** Told of every step that fell into a print; nth: how many without a break. */
export const onFitStep: ((f: Fit, nth: number) => void)[] = [];
/** Where a place on the ground stands to the rows (pure). */
export function fitAt(x: number, z: number, face: number): Fit {
  void [x, z, face];
  return { row: null, along: false, fits: 0, groove: 99 };
}
/** Once a frame. */
export function stepFit(rdt: number): void {
  void rdt;
}
