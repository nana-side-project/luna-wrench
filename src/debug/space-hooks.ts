// Debug hooks for the space set of the movies (window.__lw).
import { holdSpace, leaveSpace, playSpace, spaceNow, spaceReady } from '../world/space';
import { holdLanding, landingNow, landingReady, leaveLanding } from '../world/landing';
import { scene } from '../render/renderer';
import { flameLight, rocket } from '../world/rocket';
import { sunState } from '../world/sky';
import { groundFocus } from '../world/terrain/mesh';
import { landedNow } from '../world/terrain/iron-map';
import { uTracks } from '../world/terrain/track-map';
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
  /** The same for the shots on the plain (config/landing.ts). */
  landingAt: async (name?: Parameters<typeof holdLanding>[0], t = 0, amber = 0): Promise<boolean> => {
    if (!name) return leaveLanding(), true;
    if (!(await landingReady(120000))) return false;
    leaveSpace();
    holdLanding(name, t, amber);
    return true;
  },
  landingNow,
  /** What a landing changes on the plain and must give back: two of these must be the same before and after. */
  plainState: (): Record<string, unknown> => {
    let unseen = 0;
    scene.traverse((o) => void (o.layers.mask === 0 && unseen++));
    return { unseen, tau: sunState.tau, landed: landedNow(), tracks: uTracks.value, focus: groundFocus.at, flame: [flameLight.parent === scene, flameLight.intensity, flameLight.distance, ...flameLight.position.toArray()], ship: rocket.outer.visible };
  },
});
