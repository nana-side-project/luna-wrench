// How BOLT-7 looks while he mends the ship: the wrench drawn back over his shoulder, the fall, the blow that goes through his hips
// and back, his palm on her hull. Pure sums for actors/bolt-anim.ts; who moves the numbers is story/mending.ts.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { lerp, smooth } from '../core/math';

/** His work on the ship, all of it in his own frame (origin on the ground under him, +z ahead, +x his left). */
export interface Mending {
  /** 0..1: how much of him works; below 1 the rest walks, leaps and stands as always */
  work: number;
  /** the point the wrench's jaws touch, the way it points there, its flat side */
  aim: Vector3;
  dir: Vector3;
  up: Vector3;
  /** 0 on the metal .. 1 raised .. a little more: he draws back for the blow */
  raise: number;
  /** 0..1: raised over his head instead of out beside it */
  high: number;
  crouch: number;
  /** his body turned to the left (+) */
  twist: number;
  /** where he looks: pitch, yaw */
  look: [pitch: number, yaw: number];
  /** the part he carries comes from over his head to `part`, 0..1 */
  bring: number;
  part: Vector3;
  /** ... and its upper side turns to there */
  partUp: Vector3;
  /** 0..1: he crouches before a leap, or takes up a load; pull: the wrench on a nut has come round */
  dip: number;
  pull: number;
  /** not the ship, a thing of his own (the workbench): a part strapped on his basket stays there */
  aside?: boolean;
  /** a cut: nothing is blended */
  cut: boolean;
  /** he hangs on her: 0 he stands .. 1; wall: how far before him she is; palm: his right hand lies there (grip: 0..1), fingers along palmDir */
  cling: number;
  grip: number;
  wall: number;
  palm: Vector3 | null;
  palmDir: Vector3;
}
export const newMending = (): Mending => ({
  work: 0, aim: new Vector3(0.4, 1, 0.8), dir: new Vector3(0, 0, 1), up: new Vector3(0, 1, 0), raise: 1, high: 0, crouch: 0, twist: 0, look: [0, 0],
  bring: 0, part: new Vector3(0, 1.4, 0.9), partUp: new Vector3(0, 1, 0), dip: 0, pull: 0, cut: false, cling: 0, grip: 0, wall: 0.6, palm: null, palmDir: new Vector3(-0.1, 0.35, 1),
});

/** How far the blow has come, 0 raised .. 1 on the metal: hips and back go first, the hand follows, the wrist comes last. */
export const down = (m: Mending): number => 1 - Math.min(1, m.raise);
export const back = (m: Mending): number => Math.max(0, m.raise - 1);
const lead = (m: Mending): number => 1 - (1 - down(m)) ** 1.8;

const e = new Euler(), q = new Quaternion(), v = new Vector3(), x = new Vector3(), y = new Vector3(), z = new Vector3(), m4 = new Matrix4();
/** Hips: he shifts his weight back with the wrench and goes down and forward into the blow. k: how much of it. */
export function mendHips(m: Mending, k: number, p: Vector3, turn: Quaternion): void {
  const l = lead(m), b = back(m), c = m.cling;
  p.y -= (k * (0.035 + (0.03 + 0.12 * m.crouch) * l + 0.1 * b) + 0.2 * m.dip) * (1 - c);
  p.z += (k * (0.09 * l - 0.035 - 0.3 * b) - 0.07 * m.dip) * (1 - c);
  turn.slerp(q.setFromEuler(e.set(0.02 + 0.13 * l * (0.4 + m.crouch) - 0.2 * b, m.twist * 0.35 + lerp(0.2, -0.12, l) + 0.5 * b, 0, 'YXZ')), k * (1 - c));
  if (m.dip) turn.multiply(q.setFromEuler(e.set(0.28 * m.dip * (1 - c), 0, 0)));
  if (!c) return;
  // on her hull: his hips hang before the wall, and rise from his legs with every pull
  p.lerp(v.set(0, 0.57 - 0.07 * m.dip + 0.1 * m.pull, -0.03 - 0.05 * m.dip), c);
  turn.slerp(q.setFromEuler(e.set(-0.12, m.twist * 0.35 * k, 0, 'YXZ')), c);
}
/** His back: pitch and yaw. */
export const mendPitch = (m: Mending): number => lerp(-0.09 + lead(m) * (0.27 + 0.27 * m.crouch) - 0.5 * back(m), 0.1 * m.dip - 0.16 * m.pull + 0.12 * lead(m) - 0.05, m.cling);
export const mendYaw = (m: Mending): number => m.twist + lerp(0.42, -0.2, lead(m)) + 0.7 * back(m);

/** The wrench's head, from the wrist (its own frame: z along it, y its flat side). */
const HEAD = new Vector3(0, -0.06, 0.575);
/**
 * His left hand with the wrench: a curve from beside his head over and down onto the point. shoulder: a point given in rest-pose
 * coordinates, carried by the body. Sets the wrist and the hand's turn; on the metal the jaws lie exactly on m.aim.
 */
export function mendHand(m: Mending, onBody: (x: number, y: number, z: number, out: Vector3) => Vector3, wrist: Vector3, turn: Quaternion): void {
  const d = down(m), b = back(m), h = m.high, late = d ** 1.7;
  z.copy(m.dir).normalize();
  x.crossVectors(m.up, z).normalize();
  y.crossVectors(z, x);
  q.setFromRotationMatrix(m4.makeBasis(x, y, z));
  v.copy(HEAD).applyQuaternion(q);
  wrist.copy(m.aim).sub(v);
  turn.setFromAxisAngle(x, -(1.35 - 0.25 * h) * (1 - late) - 1.6 * b).multiply(q);
  onBody(0.69 - 0.16 * h, 1.66 + 0.3 * h + 0.25 * b, 0.1 + 0.42 * h - 0.8 * b, v);
  onBody(0.6 - 0.1 * h, 1.86 + 0.1 * h, 0.5 + 0.15 * h, y);
  const i = 1 - d;
  wrist.multiplyScalar(d * d).addScaledVector(y, 2 * i * d).addScaledVector(v, i * i);
}
/** His right arm balances: ahead while he draws back, behind him with the blow [x, y, z, out]. */
export function balance(m: Mending): [number, number, number, number] {
  const l = lead(m);
  return [lerp(0.6, 0.7, l), lerp(0.94, 0.7, l), lerp(0.36, -0.18, l) + 0.4 * back(m), lerp(0.35, 0.6, l)];
}
/** 0..1: where the part is between his head and its place. */
export const brought = (m: Mending): number => smooth(0, 1, m.bring);
