// Debug hooks for the workbench, throwing and raking (window.__lw): __lw.tools() how things stand, __lw.giveShip(n) n
// grains into the ship as if handed in, __lw.toBench() Bolt before it, __lw.raiseBench(), __lw.openBench(on),
// __lw.make(id) one level of a tool, __lw.crafting() the scene of a first one, __lw.setTools({ id: level }) levels without paying, __lw.throwNow(deg) a throw at the
// ship from where he stands, or so many degrees beside it, __lw.balls() where the balls are, __lw.combed(x, z) 0..1, __lw.rakeTo(x, z) pull the rake there in a straight line, __lw.remindIn(s) as if the bench
// had been forgotten until s seconds before the reminder.
import { BENCH, REMIND, type ToolId } from '../config/tools';
import { RAKE } from '../config/throwing';
import { B } from '../actors/bolt';
import { worn } from '../actors/bolt-gear';
import { cam } from '../camera/state';
import { V } from '../core/three-helpers';
import { filmState } from '../fx/bench-film';
import { bench, benchHere, closeBench, openBench } from '../game/bench';
import { leadStep, remind, reminder } from '../game/gather';
import { combUp, iron, kit, land } from '../game/iron';
import { rake } from '../game/raking';
import { balls, canThrow, throwDown, throwUp, throwing } from '../game/throwing';
import { benchStage, loadTools, madeCount, make, offers, raiseBench, saveTools, tools } from '../game/tools';
import { camera, scene } from '../render/renderer';
import { combCover } from '../world/comb-lines';
import { rakeOut } from '../world/iron-dug';
import { heightAt } from '../world/terrain';
import { addHooks } from './hooks';

/** Where a thing stands in the picture: -1 .. 1 from left to right and from below to above. */
const inPicture = (name: string): number[] | null => scene.getObjectByName(name)?.getWorldPosition(V(0, 0, 0)).project(camera).toArray().slice(0, 2) ?? null;

addHooks({
  tools: () => ({ lv: { ...tools.lv }, up: tools.up, visits: tools.visits, made: madeCount(), stage: benchStage(), seen: !!scene.getObjectByName('Bench')?.visible, here: benchHere(), open: bench.open, lead: leadStep(), offers: offers(), kit: { ...kit }, remind: remind.on, reminder: { ...reminder }, canThrow: canThrow(), aiming: throwing.aiming, raking: rake.down, face: B.face, worn: { ...worn }, body: ['GearBack', 'GearArm', 'Rake'].filter((n) => scene.getObjectByName(n)?.visible) }),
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
  /** The scene in which the first of a tool is made; seen: where in the picture the piece stands (or the rake behind him). */
  crafting: () => filmState() && { ...filmState(), at: { ...B.pos }, face: B.face, page: bench.page, seen: inPicture(scene.getObjectByName('BenchWork')?.visible ? 'BenchWork' : 'Rake') },
  openBench: (on = true): void => (on ? openBench() : closeBench()),
  make: (id: ToolId): boolean => make(id),
  setTools: (lv: Partial<Record<ToolId, number>>): void => loadTools({ ...saveTools(), up: true, lv: { ...tools.lv, ...lv } }),
  throwNow: (deg = 0): void => {
    B.face = Math.atan2(-B.pos.x, -B.pos.z) + (deg * Math.PI) / 180;
    cam.yaw = B.face + Math.PI;
    throwDown();
    throwUp();
  },
  balls: () => balls.map((b) => ({ way: b.way, n: b.n, x: b.at.x, y: b.at.y, z: b.at.z, t: b.t, secs: b.arc?.secs ?? 0, hits: b.hits, centre: b.centre })),
  lined: () => throwing.lined && { ...throwing.lined, drawn: throwing.drawn },
  combed: combCover,
  /** Where the rake is; below: m from him down to its bar, as drawn. */
  rakeAt: () => ({ ...rake.at, below: B.pos.y - (scene.getObjectByName('Rake')?.position.y ?? 0), up: rake.up, down: rake.down }),
  rakeTo: (x: number, z: number): number => {
    const m2 = rakeOut(B.pos.x, B.pos.z, x, z, kit.rake || 0.8, kit.layers);
    B.pos.set(x, heightAt(x, z), z);
    return combUp(m2 * RAKE.perM2, x, z);
  },
  remindIn: (s: number): void => {
    reminder.t = (reminder.n ? REMIND.again : REMIND.first) - s;
  },
});
