// Debug hooks for the first iron, in line, and the holds (window.__lw): __lw.line() how it stands, __lw.endLine() go through
// it at once as a player would have (puzzle 2 has begun when the promise resolves), __lw.needOf(iron) seconds.
import { BENCH } from '../config/tools';
import { LINE } from '../config/line';
import { B } from '../actors/bolt';
import { closeBench } from '../game/bench';
import { gathering, leadStep } from '../game/gather';
import { needOf } from '../game/holds';
import { beginPour, iron, stepPour, takeUp } from '../game/iron';
import { line } from '../game/line';
import { patching } from '../game/patching';
import { plating } from '../game/plating';
import { S } from '../game/state';
import { make, tools } from '../game/tools';
import { plates, platesNow } from '../world/ship-plates';
import { addHooks } from './hooks';

const give = (n: number): void => {
  takeUp(n - iron.back, B.pos.x, B.pos.z);
  plating.off = true; // no plate waits for his hammer: they fly to their places by themselves
  if (beginPour(1, n)) stepPour(9);
  plating.off = false;
};
addHooks({
  /** s the button has to be held to dig. */
  needOf,
  line: () => ({ mode: line.mode, t: line.t, step: leadStep(), lined: S.lined, swelled: line.swelled, stuck: line.stuck, calls: { ...line.calls }, asked: patching.asked, good: patching.good, settled: patching.settled, bits: plates.bits, plates: platesNow(), driving: plating.on && { ...plating.on, wait: plating.wait }, toolAt: iron.toolAt }),
  /** As if so many s had passed without progress. */
  stuckFor: (s: number): void => {
    line.stuck = s;
  },
  endLine: async (): Promise<void> => {
    if (gathering() && !S.lined) {
      if (iron.given < BENCH.raiseAt) give(BENCH.raiseAt - iron.given);
      tools.up = true;
      tools.visits ||= 1;
      make(BENCH.first);
      closeBench();
      if (iron.given - iron.toolAt < LINE.seal) give(LINE.seal - (iron.given - iron.toolAt));
    }
    while (S.gather || line.mode !== 'off') {
      line.t = Math.max(line.t, LINE.look, LINE.end.most); // no view is waited for
      await new Promise((ok) => requestAnimationFrame(ok));
    }
    B.vel.set(0, 0, 0);
  },
});
