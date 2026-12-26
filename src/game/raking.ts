// The rake he pulls behind him: walking gathers dark sand. The ground is world/iron-dug.ts (rakeOut), the grains
// game/iron.ts (combUp), its width `kit.rake`, the numbers config/throwing.ts. [frame of step 3: it gathers, but neither the
// rake nor its lines are drawn yet; the owner of the throwing builds on this; the exported names are the contract]
import { RAKE } from '../config/throwing';
import { B } from '../actors/bolt';
import { rakeOut } from '../world/iron-dug';
import { absorbed, canGather } from './gather';
import { combUp, isFull, kit, room } from './iron';
import { G, S } from './state';

/** down: its teeth are in the ground; dark: s for which it still counts as pulled through dark sand */
export const rake = { down: false, dark: 0 };
const last = { x: 0, z: 0, on: false, part: 0 };

/** Once a frame in play, after he has moved. */
export function stepRake(dt: number): void {
  const { x, z } = B.pos, was = last.on;
  rake.dark = Math.max(0, rake.dark - dt);
  rake.down = last.on = kit.rake > 0 && canGather() && S.phase === 'play' && B.ground && !S.carry && !B.carryMesh && !S.waiting && G.holdKind !== 'install' && Math.hypot(x, z) > RAKE.up;
  const step = Math.hypot(x - last.x, z - last.z);
  if (rake.down && was && step > 1e-3 && step < 2) {
    const most = (room() - last.part) / RAKE.perM2;
    let m2 = rakeOut(last.x, last.z, x, z, kit.rake, kit.layers, true, most);
    if (kit.pull) m2 += rakeOut(last.x, last.z, x, z, kit.rake + 2 * kit.pull, 1, false, most - m2);
    last.part += m2 * RAKE.perM2;
    if (m2) rake.dark = 0.5;
    if (last.part >= 1) last.part -= combUp(last.part, x, z);
    if (isFull()) last.part = 0;
  }
  last.x = x;
  last.z = z;
}
export function initRake(): void {
  absorbed.push(() => rake.dark > 0);
}
