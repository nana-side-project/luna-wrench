// How much is left in her tank, in percent: the save's `fuel`. Nothing before the engine has burnt; after the test fire the little that the
// story speaks of (story-script.md 2-1). Nobody else writes it in this run; the gauge on her hull shows it (world/ship-gauge.ts).
import { setGauge } from '../world/ship-gauge';
import { registerSave } from './save';
import { S } from './state';

/** What the test fire leaves. */
export const AFTER_FIRE = 3;
export const fuel = { percent: 0 };
const show = (): void => setGauge({ percent: fuel.percent, small: fuel.percent > 0, big: false });
/** Chapter 1 is over: from now on the gauge tells it. */
export function fuelAfterFire(): void {
  if (fuel.percent <= 0) fuel.percent = AFTER_FIRE;
  show();
}
/** From a save, whatever stands in it: one from before there was a gauge has 0, and her engine has burnt all the same. */
export function loadFuel(v: unknown): void {
  fuel.percent = typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0;
  if (S.done) fuelAfterFire();
  else show();
}
export function resetFuel(): void {
  fuel.percent = 0;
  show();
}
export const keepFuel = (): void => registerSave('fuel', { save: () => (S.done ? fuel.percent : 0), load: loadFuel });
