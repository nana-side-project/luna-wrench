// Debug hooks for what Bolt left before the game begins (window.__lw): __lw.oldWay() how far the fire has swept it and whether he
// has looked after it, __lw.oldPrints() where the prints are, __lw.oldStones() stones that lie in the groove.
import { addPrint } from '../fx/ground-marks';
import { oldTracks, sweptNow, sweepTracks } from '../world/old-tracks';
import { backPrints, oldOut, outPrints, restPrints } from '../world/old-way';
import { stones } from '../world/props';
import { glanceNow } from '../story/old-way-glance';
import { addHooks } from './hooks';

addHooks({
  freshPrint: addPrint,
  oldWay: () => ({ swept: sweptNow(), shown: oldTracks.visible, ...glanceNow() }),
  sweepOld: sweepTracks,
  oldPrints: () => ({ out: outPrints, back: backPrints, rest: restPrints }),
  oldStones: (min = 0.1) => stones.filter((s) => s.s > min && oldOut.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < s.s + 0.17)),
});
