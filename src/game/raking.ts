// The rake he pulls behind him: walking gathers dark sand and leaves lines in the soil. It follows him like a cart on its
// rod, wherever he turns. The ground is world/iron-dug.ts (what is taken) and world/comb-lines.ts (what is drawn), the
// grains game/iron.ts (combUp), its width `kit.rake`, the numbers config/throwing.ts. What is seen and heard of it:
// actors/bolt-rake.ts and fx/rake-feel.ts.
import { RAKE } from '../config/throwing';
import { B } from '../actors/bolt';
import { combStroke, redrawLines, type Bar } from '../world/comb-lines';
import { DUG_CELL, dug, eachCombed, rakeOut } from '../world/iron-dug';
import { shadowAmt } from '../world/terrain';
import { absorbed, canGather } from './gather';
import { combUp, isFull, kit, onIron, room } from './iron';
import { G, S } from './state';
import { onTools, tools } from './tools';

/**
 * down: its teeth are in the ground; dark: s for which it still counts as pulled through dark sand; up: 0 on the soil .. 1
 * lifted; at: the middle of its bar and the way it is pulled; moved: it was pulled over the soil just now; bar, side: m2 of
 * dark sand it took in this frame, under its teeth and beside them.
 */
export const rake = { down: false, dark: 0, up: 1, at: { x: 0, z: 0, hx: 0, hz: 1 } as Bar, moved: false, bar: 0, side: 0 };
/** Part of a grain that is still to come; which ground the lines are drawn for (dug.loads). */
let part = 0, loads = 0;

/** Straight behind him. */
export function placeRake(): void {
  const hx = Math.sin(B.face), hz = Math.cos(B.face), l = RAKE.rod[0];
  Object.assign(rake.at, { x: B.pos.x - hx * l, z: B.pos.z - hz * l, hx, hz });
}
/** Its teeth may touch the ground here: not beside the ship, nor in the cold. */
export const rakeable = (x: number, z: number): boolean => Math.hypot(x, z) > RAKE.up && shadowAmt(x, z) < RAKE.cold;
/** With magnets and no rake yet the grains beside him come along all the same, and no lines are drawn. */
const wanted = (): boolean => (kit.rake > 0 || kit.pull > 0) && canGather() && S.phase === 'play' && B.ground && !isFull() && !S.carry && !B.carryMesh && !S.waiting && G.holdKind !== 'install' && G.holdKind !== 'give' && rakeable(rake.at.x, rake.at.z);

/** Once a frame in play, after he has moved. */
export function stepRake(dt: number): void {
  const at = rake.at, len = RAKE.rod[Math.max(0, Math.min(RAKE.rod.length, tools.lv.width) - 1)]!;
  rake.dark = Math.max(0, rake.dark - dt);
  rake.moved = false;
  rake.bar = rake.side = 0;
  if (loads !== dug.loads) {
    // another ground, of a new game or a save: its lines are drawn again
    loads = dug.loads;
    redrawLines(eachCombed, DUG_CELL);
    placeRake();
  }
  if (Math.hypot(B.pos.x - at.x, B.pos.z - at.z) > RAKE.jump) placeRake();
  rake.down = wanted();
  rake.up += ((rake.down ? 0 : 1) - rake.up) * Math.min(1, dt * (rake.down ? RAKE.lower : RAKE.lift));
  const dx = B.pos.x - at.x, dz = B.pos.z - at.z, d = Math.hypot(dx, dz);
  if (d <= len) return; // he turned, or stepped back towards it: the rod is slack
  const hx = dx / d, hz = dz / d, to: Bar = { x: B.pos.x - hx * len, z: B.pos.z - hz * len, hx, hz };
  if (rake.down && rake.up < 0.5) pull(at, to);
  Object.assign(at, to);
}
function pull(a: Bar, b: Bar): void {
  rake.moved = true;
  if (kit.rake) combStroke(a, b, kit.rake);
  const most = (room() - part) / RAKE.perM2;
  if (kit.rake) rake.bar = rakeOut(a.x, a.z, b.x, b.z, kit.rake, kit.layers, true, most);
  if (kit.pull) rake.side = rakeOut(a.x, a.z, b.x, b.z, kit.rake + 2 * kit.pull, 1, false, most - rake.bar);
  const m2 = rake.bar + rake.side;
  part += m2 * RAKE.perM2;
  if (m2) rake.dark = RAKE.dark;
  if (part >= 1) part -= combUp(part, b.x, b.z);
  if (isFull()) part = 0;
}
export function initRake(): void {
  absorbed.push(() => rake.dark > 0);
  onIron('set', () => (part = 0));
  onTools('made', (e) => {
    if (e.id === 'width' && e.lv === 1) placeRake();
  });
}
