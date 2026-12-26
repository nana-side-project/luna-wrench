// Debug hooks for the space set of the movies (window.__lw).
import { holdSpace, leaveSpace, playSpace, spaceNow, spaceReady } from '../world/space';
import { addHooks } from './hooks';

addHooks({
  /** One shot, now, from start to end; false when the set is not there. */
  space: playSpace,
  /** One moment (s) of a shot, held for a picture; without a name the Moon is back. */
  spaceAt: async (name?: Parameters<typeof holdSpace>[0], t = 0, amber = 0): Promise<boolean> => {
    if (!name) return leaveSpace(), true;
    if (!(await spaceReady())) return false;
    holdSpace(name, t, amber);
    return true;
  },
  spaceNow,
});
