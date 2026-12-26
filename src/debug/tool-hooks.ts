// Debug hooks for the workbench, throwing and raking (window.__lw): __lw.tools() how things stand, __lw.giveShip(n) n
// grains into the ship as if handed in, __lw.toBench() Bolt before it, __lw.raiseBench(), __lw.openBench(on),
// __lw.make(id) one level of a tool, __lw.setTools({ id: level }) levels without paying, __lw.throwNow() a throw at the
// ship from where he stands, __lw.rakeTo(x, z) pull the rake there in a straight line, __lw.remindIn(s) as if the bench
// had been forgotten until s seconds before the reminder.
import { BENCH, REMIND, type ToolId } from '../config/tools';
import { RAKE } from '../config/throwing';
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { bench, benchHere, closeBench, openBench } from '../game/bench';
import { leadStep, remind, reminder } from '../game/gather';
import { combUp, iron, kit, land } from '../game/iron';
import { rake } from '../game/raking';
import { canThrow, throwDown, throwUp, throwing } from '../game/throwing';
import { benchStage, loadTools, madeCount, make, offers, raiseBench, saveTools, tools } from '../game/tools';
import { scene } from '../render/renderer';
import { rakeOut } from '../world/iron-dug';
import { heightAt } from '../world/terrain';
import { addHooks } from './hooks';

addHooks({
  tools: () => ({ lv: { ...tools.lv }, up: tools.up, visits: tools.visits, made: madeCount(), stage: benchStage(), seen: !!scene.getObjectByName('Bench')?.visible, here: benchHere(), open: bench.open, lead: leadStep(), offers: offers(), kit: { ...kit }, remind: remind.on, reminder: { ...reminder }, canThrow: canThrow(), aiming: throwing.aiming, raking: rake.down }),
  giveShip: (n: number): void => {
    iron.out += n;
    land(n);
  },
  toBench: (): void => {
    const [x, z] = BENCH.at, k = 1 + 1.55 / Math.hypot(x, z);
    B.pos.set(x * k, heightAt(x * k, z * k), z * k);
    B.vel.set(0, 0, 0);
    B.face = Math.atan2(-x, -z);
    cam.yaw = Math.atan2(x, z);
  },
  raiseBench,
  openBench: (on = true): void => (on ? openBench() : closeBench()),
  make: (id: ToolId): boolean => make(id),
  setTools: (lv: Partial<Record<ToolId, number>>): void => loadTools({ ...saveTools(), up: true, lv: { ...tools.lv, ...lv } }),
  throwNow: (): void => {
    cam.yaw = Math.atan2(B.pos.x, B.pos.z);
    throwDown();
    throwUp();
  },
  rakeTo: (x: number, z: number): number => {
    const m2 = rakeOut(B.pos.x, B.pos.z, x, z, kit.rake || 0.8, kit.layers);
    B.pos.set(x, heightAt(x, z), z);
    return combUp(m2 * RAKE.perM2, x, z);
  },
  remindIn: (s: number): void => {
    reminder.t = (reminder.n ? REMIND.again : REMIND.first) - s;
  },
});
