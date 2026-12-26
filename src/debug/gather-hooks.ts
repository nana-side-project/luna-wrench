// Debug hooks for the gathering of iron (window.__lw): __lw.gather() how things stand, __lw.toGather(k) the gathering
// time after puzzle k at once, __lw.askMira() ask about the next part from anywhere, __lw.giveIron(n) n grains on his
// back, __lw.toIron() put him before dark sand, __lw.scoop(x, z) one scoop there,
// __lw.quietFor(s) as if he had done nothing for so long.
import { B } from '../actors/bolt';
import { askNext, startGather } from '../game/flow';
import { asking, canGather, gather, gathering, scoopAt } from '../game/gather';
import { iron, kit, pour, takeUp } from '../game/iron';
import { G, S } from '../game/state';
import { STREAKS } from '../world/iron';
import { dug, dugAt, ironLeft, richAt } from '../world/iron-dug';
import { setRepaired } from '../world/rocket';
import { shipPose } from '../world/ship-pose';
import type { ShipStage } from '../config/ship';
import { heightAt } from '../world/terrain';
import { addHooks } from './hooks';

addHooks({
  gather: () => ({ on: gathering(), can: canGather(), next: S.gather ? S.p : 0, asking: asking.on, t: gather.t, calm: gather.calm, quiet: gather.quiet, calls: gather.calls, inter: G.inter?.type ?? null, dark: !!G.inter?.iron, pouring: pour.on, held: S.held, misses: G.farDigs, ...iron, cap: kit.cap, dirty: dug.dirty }),
  /** As after the reward of puzzle k (1 to 3), without its movie. */
  toGather: (k: number): void => {
    S.p = Math.max(1, Math.min(3, k));
    setRepaired(S.p);
    shipPose(S.p as ShipStage);
    startGather();
  },
  askMira: (): Promise<void> => {
    gather.t = 1e3;
    return askNext();
  },
  /** Bolt before untouched dark sand at least `from` m from the ship, his hand over it; where that is, or null. */
  toIron: (from = 9): { x: number; z: number } | null => {
    for (let d = from; d < 60; d += 0.5)
      for (const [a] of STREAKS) {
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (richAt(x, z) < 1 || dugAt(x, z)) continue;
        B.pos.set(x - Math.sin(B.face) * 0.8, 0, z - Math.cos(B.face) * 0.8);
        B.pos.y = heightAt(B.pos.x, B.pos.z);
        B.vel.set(0, 0, 0);
        return { x, z };
      }
    return null;
  },
  giveIron: (n: number): number => takeUp(n, B.pos.x, B.pos.z),
  /** As if he had done nothing for s seconds. */
  quietFor: (s: number): void => {
    gather.quiet = s;
  },
  scoop: (x: number, z: number): number => scoopAt(x, z),
  dug: dugAt,
  ironLeft,
});
