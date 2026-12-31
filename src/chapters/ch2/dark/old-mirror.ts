// The two scenes at the old mirror (docs/design/ch2-parts/dark.md 2), each once in a game: he looks into it and sees himself, and his hand
// lies down in the print of one and fits. She wonders at both and explains neither. Both can be left; what they change is then done all the
// same. `alive` says whether the visit they belong to still goes on: where it does not, nothing is touched any more.
import type * as THREE from 'three';
import { smooth } from '../../../core/math';
import { V } from '../../../core/three-helpers';
import { cue } from '../../../audio/sfx';
import { zoomCam } from '../../../camera/rig';
import { FACE, FIT } from '../../../config/ch2-dark';
import { runSequence } from '../../../story/sequencer';
import { heightAt } from '../../../world/terrain';
import { toward } from '../../../world/dark/beams';
import { ORIGIN, faceOf, groundAt, toWorld, type Spot } from '../../../world/dark/plan';
import { dark, darkSet } from '../../../world/dark/set';
import { PRINT } from '../../../world/dark/things';
import { B } from '../../../actors/bolt';
import { SAY } from './lines';

interface Eye { pos: THREE.Vector3; look: THREE.Vector3 }
export interface Tools {
  /** he and the player's hands are the scene's from here .. to here; end() gives the view back behind him */
  begin(): void;
  end(): void;
  /** along these places in `secs`; one alone is a cut */
  travel(secs: number, ...path: Eye[]): void;
  scene: { step: ((rdt: number) => void) | null; palm: number | null };
  powder(n: number): void;
  /** the glass is on his back, and this is written down */
  fitted(): void;
}
const put = (s: Spot, face: number): void => {
  const w = toWorld({ ...s, h: groundAt(s.u, s.v) });
  B.pos.set(w.x, w.y, w.z);
  B.vel.set(0, 0, 0);
  B.face = face;
};

/** First person: his own round eyes in the old glass, frost at its edge. at: where he stands for it, and which way he looks. */
export async function faceScene(t: Tools, at: { spot: Spot; az: number }, alive: () => boolean): Promise<void> {
  t.begin();
  dark.noFace = false;
  dark.lampWant = FACE.lamp;
  put(at.spot, faceOf(at.az));
  const glass = darkSet().things.C.plate.getWorldPosition(V(0, 0, 0)), s = Math.sin(B.face), c = Math.cos(B.face);
  t.travel(0, { pos: V(B.pos.x + s * FACE.ahead - c * FACE.right, B.pos.y + FACE.up, B.pos.z + c * FACE.ahead + s * FACE.right), look: glass });
  await runSequence({ id: 'c2-dark-face', skipFirst: true, checkpoint: false }, async (q) => {
    await q.hold(FACE.tilt);
    B.tilt = 1.6;
    await q.hold(FACE.first);
    await q.say(SAY.face[0]);
    await q.hold(FACE.second);
    await q.say(SAY.face[1]);
    await q.hold(FACE.rest);
  });
  if (alive()) t.end();
}

/** The empty print, his hand that fills it, and the glass that he lifts on his back. at: where he stands behind it. True: seen to its end. */
export async function handScene(t: Tools, at: Spot, alive: () => boolean): Promise<boolean> {
  t.begin();
  const C = darkSet().things.C, w = toWorld({ ...dark.light.C, h: 0 });
  put(at, toward(toWorld({ ...at, h: 0 }), w));
  // where the print is, seen from behind the glass: from his side of it, and beside him
  C.plate.updateWorldMatrix(true, false);
  const e = C.plate.matrixWorld, p = V(-C.half - 0.03, PRINT.y, -0.06).applyMatrix4(e), b = V(0, 0, -1).transformDirection(e), s = V(1, 0, 0).transformDirection(e), lit = dark.lit?.on.has('B');
  dark.lampWant = lit ? 1 : FIT.lamp;
  zoomCam(FIT.lens, 0);
  t.scene.palm = 0;
  t.travel(0, { pos: p.clone().addScaledVector(b, FIT.back).addScaledVector(s, FIT.side).setY(p.y + FIT.up), look: p });
  let lay = -1, up = -1, touched = false, loose = false;
  t.scene.step = (rdt) => {
    if (lay >= 0) {
      lay = Math.min(FIT.lay, lay + rdt);
      const k = 1 - (1 - lay / FIT.lay) ** 2; // it comes and slows down
      if (up < 0) t.scene.palm = k;
      if (k >= 1 && !touched) (touched = true), cue('snapOn', { level: 0.25 });
    }
    if (up < 0) return;
    up += rdt;
    if (!loose) (loose = true), (dark.pull = 0), t.powder(8), cue('iceTug');
    dark.lift = smooth(FIT.rock, FIT.lift, up);
    t.scene.palm = 1 - smooth(0.12, 0.4, dark.lift);
  };
  const how = await runSequence({ id: 'c2-dark-hand', skipFirst: true, checkpoint: false }, async (q) => {
    await q.hold(FIT.reach);
    lay = 0;
    await q.hold(FIT.line - FIT.reach);
    await q.say(SAY.hand[0]);
    await q.hold(FIT.after);
    // he, whole, and it on its way to his back: from his free side, unless a rock stands there
    zoomCam(null, 0);
    const from = (side: number): THREE.Vector3 => {
      const a = B.face + side * FIT.off * (Math.PI / 180), x = B.pos.x + Math.sin(a) * FIT.dist, z = B.pos.z + Math.cos(a) * FIT.dist;
      return V(x, Math.max(B.pos.y, heightAt(x, z)) + FIT.eye, z);
    };
    const open = (o: THREE.Vector3): boolean => o.y - FIT.eye < B.pos.y + 0.6 && ((v) => v < 44 && v > -9)(ORIGIN.z - o.z);
    const eye = open(from(1)) ? from(1) : from(-1), look = V(B.pos.x, B.pos.y + 1.15, B.pos.z);
    t.travel(0, { pos: eye, look });
    dark.lampWant = lit ? 1 : FIT.lamp;
    up = 0;
    await q.hold(FIT.lift * 1000);
    if (alive()) t.fitted();
    await q.hold(FIT.rest);
  });
  if (!alive()) return false;
  if (!dark.carried) t.fitted();
  t.end();
  dark.lampWant = 1;
  return how === 'done';
}
