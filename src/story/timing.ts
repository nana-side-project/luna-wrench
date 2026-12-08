// Waits for scripted sequences (the opening). Every wait ends at once when the opening is skipped,
// and reduced motion shortens it.
import { RM } from '../core/env';
import { OPENING } from '../config/tuning';

/** Set to skip the opening: every pending wait resolves and step() throws OPSKIP. */
export const opCtl = { skip: false };
export const OPSKIP = {};

/** Wait ms (frame-checked, so it ends at once on skip). */
export const opWait = (ms: number): Promise<void> =>
  new Promise((r) => {
    const t0 = performance.now();
    const chk = (): void => {
      if (opCtl.skip || performance.now() - t0 >= (RM ? Math.min(ms, OPENING.reducedMotionWait) : ms)) r();
      else requestAnimationFrame(chk);
    };
    chk();
  });

/** Wait until fn() is true (or the opening is skipped). */
export const until = (fn: () => boolean): Promise<void> =>
  new Promise((r) => {
    const chk = (): void => {
      if (opCtl.skip || fn()) r();
      else requestAnimationFrame(chk);
    };
    chk();
  });

/** Await a step of the opening; abandon the sequence if it was skipped. */
export async function step(p: Promise<unknown>): Promise<void> {
  await p;
  if (opCtl.skip) throw OPSKIP;
}
