// Debug hooks for what Bolt left before the game begins (window.__lw): __lw.oldWay() how far the fire has swept it and whether he
// has looked after it, __lw.oldPrints() where the prints are, __lw.oldStones() stones that lie in the groove. __lw.night(s): the night after the crash,
// held at s of the picture (null: gone); __lw.nightNow() where it is, or null.
import { addPrint } from '../fx/ground-marks';
import { AFAR, oldTracks, sweptNow, sweepTracks } from '../world/old-tracks';
import { backPrints, oldOut, outPrints, restPrints } from '../world/old-way';
import { stones } from '../world/props';
import { leaveNight, nightNow, nightTraces, showNight } from '../story/night-passes';
import { glanceNow } from '../story/old-way-glance';
import { addHooks } from './hooks';

addHooks({
  night: (t: number | null): void => (t === null ? leaveNight() : showNight(t)),
  nightNow,
  nightTraces,
  freshPrint: addPrint,
  /** For comparing pictures: the whole way is drawn, from wherever it is seen. */
  oldWayWhole: (on: boolean) => void (AFAR.all = on),
  oldWay: () => ({ swept: sweptNow(), shown: oldTracks.visible && oldTracks.layers.mask !== 0, ...glanceNow() }),
  sweepOld: sweepTracks,
  oldPrints: () => ({ out: outPrints, back: backPrints, rest: restPrints }),
  oldStones: (min = 0.1) => stones.filter((s) => s.s > min && oldOut.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < s.s + 0.17)),
});
