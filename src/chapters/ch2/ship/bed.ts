// The place in the evening sun where he lies down (`rest`) and wakes (`prints`), and his own new prints that lead to it.
import { BED } from '../../../config/ch2-ship';
import { addPrint } from '../../../fx/ground-marks';
import { B, bolt } from '../../../actors/bolt';
import { heightAt } from '../../../world/terrain';

const [x0, z0] = BED.from, LONG = Math.hypot(BED.x - x0, BED.z - z0), ux = (BED.x - x0) / LONG, uz = (BED.z - z0) / LONG;
export const WAY = { yaw: Math.atan2(ux, uz), long: LONG };
/** A place on his way to it, `left` m before it. */
export const before = (left: number): { x: number; z: number } => ({ x: BED.x - ux * left, z: BED.z - uz * left });

/** How far his new prints go already (m of the way); the page remembers them, a save does not. */
let laid = 0;
/** His new prints, up to `left` m before the place. */
export function layPrints(left = 0): void {
  let side = 1;
  for (let s = 0; s <= LONG - left + 0.01; s += BED.step / 2, side = -side) {
    if (s < laid) continue;
    const p = before(LONG - s);
    addPrint(p.x + uz * BED.foot * side, p.z - ux * BED.foot * side, WAY.yaw + side * 0.08);
  }
  laid = Math.max(laid, LONG - left + 0.02);
}
/** What he walks himself he prints himself. */
export const walked = (): void => void (laid = LONG + 1);
/** The soil is new: another game begins, and the prints of the last one are gone. */
export const freshSoil = (): void => void (laid = 0);

/** He is at a place at once: nothing of what he did before goes on. */
export function putBolt(x: number, z: number, face: number, lie = 0): void {
  B.pos.set(x, heightAt(x, z), z);
  B.vel.set(0, 0, 0);
  B.vy = 0;
  B.ground = true;
  B.face = face;
  B.moveAmt = 0;
  B.lie = B.lieTarget = lie;
  B.sway = B.sign = B.boot = B.tired = B.tilt = B.stumble = 0;
  bolt.anim.standAnew();
}
/** Asleep on his back, his new prints behind him. */
export function lieThere(): void {
  putBolt(BED.x, BED.z, BED.face, 1);
  layPrints();
}
