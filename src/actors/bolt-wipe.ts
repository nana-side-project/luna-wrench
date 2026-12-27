// Bolt at the ship's tail (movie C): he leaps up, hangs on her hull by his soles, and his right hand goes over her paint: the flat
// palm wipes, one finger follows a letter. The pose is the one in which he mends her (actors/bolt-mend.ts); this moves its numbers.
import * as THREE from 'three';
import { angLerp, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { reduced } from '../game/state';
import { CLING, hang, place, valuesAt } from '../story/mend-score';
import { heightAt } from '../world/terrain';
import { B } from './bolt';
import { newMending } from './bolt-mend';

const M = newMending(), her = valuesAt(3, 0), UP = V(0, 1, 0), ONE = V(1, 1, 1);
const yaw = new THREE.Quaternion(), frame = new THREE.Matrix4(), p = V(0, 0, 0);
type Where = { at: THREE.Vector3; q: THREE.Quaternion };
/** His way from one place to the next: k 0..1 of `secs`; up: how high he leaps on it (m), cling: how much he hangs on her at its ends. */
const way = { from: null as Where | null, to: null as Where | null, k: 1, secs: 1, up: 0, cling: [0, 0] as [number, number] };
const turnAt = (at: THREE.Vector3): THREE.Quaternion => new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-at.x, -at.z));

/** His hand: the point of the world it goes for (null: it hangs), how flat it lies there (0 a finger .. 1 the palm), and what he looks at. */
export const hand = { at: null as THREE.Vector3 | null, flat: 1, look: null as THREE.Vector3 | null, reach: 0 };
/** Once a frame, before he is moved: whoever leads the hand sets it here, for this moment of the story. */
let lead: (() => void) | null = null;
export const leadHand = (f: (() => void) | null): void => void (lead = f);
const flat = { k: 1 }, dir = V(0, 0, 1);
/** From his palm to the tip of his fingers (m). */
const TIP = 0.1;

/** He stands before her, on the ground. */
export function standAtHull(az: number, r: number): void {
  const at = place(az, r);
  at.y = heightAt(at.x, at.z);
  Object.assign(way, { from: null, to: { at, q: turnAt(at) }, k: 1, cling: [0, 0] });
  Object.assign(hand, { at: null, look: null, reach: 0, flat: 1 });
  M.cut = true;
  B.mend = M;
  step(0);
}
/** He hangs before the point [az, y] of her from now on, or after `secs` of a leap (up: how high it carries him) or of sidling along her. */
export function hangAt(az: number, y: number, secs = 0, up = 0): void {
  const to = hang([az, y], her), was = way.to;
  Object.assign(way, { from: secs > 0 ? here(was!) : null, to, k: secs > 0 ? 0 : 1, secs, up, cling: [B.mend ? M.cling : 0, 1] });
}
const here = (w: Where): Where => (way.k < 1 ? { at: B.pos.clone(), q: (B.hang ?? turnAt(B.pos)).clone() } : { at: w.at.clone(), q: w.q.clone() });
export const hanging = (): boolean => way.k >= 1 && M.cling >= 1;

/** Once a frame (story/movies/index.ts): where he is and what his hand does. */
function step(dt: number): void {
  if (B.mend !== M) return;
  lead?.();
  const { from, to } = way, still = reduced();
  way.k = still ? 1 : Math.min(1, way.k + dt / way.secs);
  const k = from ? way.k : 1, e = smooth(0, 1, k);
  B.pos.copy(from ? from.at : to!.at).lerp(to!.at, e);
  if (from) B.pos.y += way.up * 4 * k * (1 - k);
  const q = (from ? from.q.clone() : to!.q.clone()).slerp(to!.q, e);
  M.cling = way.cling[0] + (way.cling[1] - way.cling[0]) * smooth(way.cling[1] ? 0.45 : 0, way.cling[1] ? 1 : 0.5, k);
  B.hang = M.cling > 0 || k < 1 ? (B.hang ?? new THREE.Quaternion()).copy(q) : null;
  B.face = angLerp(B.face, Math.atan2(-B.pos.x, -B.pos.z), 1);
  B.vel.set(0, 0, 0);
  B.vy = 0;
  B.moveAmt = 0;
  B.ground = M.cling === 0 && k >= 1;
  M.dip = 0;
  M.wall = CLING.wall;
  M.work = 0;
  // where his hand goes, as he sees it himself
  frame.compose(B.pos, B.hang ?? yaw.setFromAxisAngle(UP, B.face), ONE).invert();
  const cut = still || M.cut;
  hand.reach += ((hand.at ? 1 : 0) - hand.reach) * (cut ? 1 : 1 - Math.exp(-7 * dt));
  flat.k += (hand.flat - flat.k) * (cut ? 1 : 1 - Math.exp(-6 * dt));
  // the palm lies along the paint, fingers up and to the side; one finger comes from below, so that its letter is seen over it
  dir.set(-0.75 * flat.k - 0.12 * (1 - flat.k), 0.55 * flat.k + 0.85 * (1 - flat.k), 0.28 * flat.k + 0.42 * (1 - flat.k)).normalize();
  if (hand.at) {
    p.copy(hand.at).applyMatrix4(frame).addScaledVector(dir, -TIP * (1 - flat.k));
    M.palm = (M.palm ?? p.clone()).lerp(p, cut || hand.reach < 0.02 ? 1 : 1 - Math.exp(-22 * dt));
  }
  M.palmDir.copy(dir);
  M.grip = smooth(0, 1, hand.reach);
  if (hand.reach < 0.01) M.palm = null;
  const at = hand.look ?? hand.at;
  if (at) {
    p.copy(at).applyMatrix4(frame);
    M.look = [Math.max(-0.6, Math.min(0.5, -Math.atan2(p.y - 1.45, Math.hypot(p.x, p.z)))), Math.max(-1.15, Math.min(1.15, Math.atan2(p.x, p.z)))];
  } else M.look = [0, 0];
}
export const stepWipe = (rdt: number): void => {
  step(rdt);
  M.cut = false;
};
/** Everything he had here is off him again. Safe to call at any time. */
export function leaveHull(): void {
  lead = null;
  if (B.mend !== M) return;
  Object.assign(hand, { at: null, look: null, reach: 0 });
  M.cling = M.grip = 0;
  M.palm = null;
  B.mend = B.hang = null;
  B.ground = true;
  B.vy = 0;
}
