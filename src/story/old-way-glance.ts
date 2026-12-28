// The ways he walked before the game begins, once a frame: the first time he comes near the prints and the groove that lead
// south, his head turns after them for a moment. His feet go on, nothing sounds, and nobody says a word (docs/design/second-waking.md).
// And the test fire, which blows the soil round the ship clean of every print.
import { OLD_TRACKS as O } from '../config/tuning';
import { smooth } from '../core/math';
import { B, glance, notice } from '../actors/bolt';
import { blowPrints } from '../fx/ground-marks';
import { inLaterChapter } from '../game/chapters';
import { G, S } from '../game/state';
import { cam } from '../camera/state';
import { watching } from '../ui/watch';
import { sweepTracks, sweptNow } from '../world/old-tracks';
import { oldOut } from '../world/old-way';
import { ignite } from '../world/rocket';
import { heightAt } from '../world/terrain';

let left = 0, look = 0;
/** A few places along it are enough to know how near he is. */
const posts = oldOut.map((p, i) => ({ p, i })).filter(({ i }) => i % 10 === 0);

/** The point of the way he will look at, or null while he is not near, or it lies behind him. */
function ahead(): { x: number; z: number } | null {
  let near = O.near ** 2, at = -1;
  for (const { p, i } of posts) {
    const d = (p.x - B.pos.x) ** 2 + (p.z - B.pos.z) ** 2;
    if (d < near) [near, at] = [d, i];
  }
  if (at < 0) return null;
  const to = oldOut[Math.min(oldOut.length - 1, at + O.ahead * 10)]!, a = Math.atan2(to.x - B.pos.x, to.z - B.pos.z) - B.face;
  return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1.5 ? to : null;
}

export function stepOldWay(rdt: number): void {
  if (ignite.on && sweptNow() < O.swept) {
    const r = O.swept * smooth(0, O.sweep, ignite.t);
    sweepTracks(r);
    blowPrints(r, B.pos.x, B.pos.z);
  }
  if (left > 0) {
    left -= rdt;
    const t = O.glance - left;
    glance.k = left > 0 ? smooth(0, 0.2, t) * smooth(0, 0.25, left) : 0;
    return;
  }
  if (S.oldWay || S.phase !== 'play' || inLaterChapter()) return;
  if ((look -= rdt) > 0) return;
  look = 0.2;
  // when the player can see it: he is in the picture, and his head is free
  if (cam.fp || watching() || G.holdKind || B.carryMesh || !B.ground || B.lie > 0.01 || B.stumble > 0 || B.throwT != null || B.strikeT != null || notice.k > 0.1) return;
  const to = ahead();
  if (!to) return;
  S.oldWay = true;
  left = O.glance;
  glance.at.set(to.x, heightAt(to.x, to.z) + 0.3, to.z);
}
/** How it stands (debug hooks). */
export const glanceNow = (): { k: number; done: boolean } => ({ k: glance.k, done: S.oldWay });
