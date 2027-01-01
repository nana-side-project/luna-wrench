// Debug hooks for how gathering feels (window.__lw): __lw.feel() what is seen just now of the load and the hand-in.
import { load, tipped, trayOpen } from '../actors/bolt-load';
import { grainCount } from '../fx/grains';
import { intakeFrom, intakeOpen } from '../world/intake';
import { addHooks } from './hooks';

addHooks({
  feel: () => ({ share: load.share, tray: trayOpen(), tip: tipped(), grains: grainCount(), intake: intakeOpen() }),
  /** The mouth of the intake that serves (x, z). */
  intake: (x: number, z: number) => ({ ...intakeFrom(x, z) }),
});
