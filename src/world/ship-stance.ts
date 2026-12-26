// Where every moving part of the ship is for a given state of damage: pure sums, no scene (tests: ship-stance.test.ts).
// `Hurt` says how much is wrong, each value 1 as the wreck lies there and 0 when it is mended. The healings
// (story/mending.ts) run the values down one by one, shipPose() (ship-pose.ts) sets them by stage.
// Frames: the ship's own (rocket.inner: azimuth in degrees, 0 = the porthole; y up along the hull) and the ground's (rocket.outer).
import * as THREE from 'three';
import { POSE, type ShipStage } from '../config/ship';
import { smooth } from '../core/math';
import { heightAt } from './terrain';

export interface Hurt {
  /** she has slumped over her low leg, which is thrown out */
  lean: number;
  /** the terminal has slid up the hull */
  terminal: number;
  nose: number;
  /** the wing that hangs half off: out and askew */
  loose: number;
  /** the two wings on the ground: at 110 and at -42 */
  fin110: number;
  finL: number;
  /** these two back at their places, but still standing off below (POSE.ajar) */
  ajar110: number;
  ajarL: number;
  /** the new cover of the meteor hole hangs open on its lower edge */
  cover: number;
  /** 1: she stands upright on a longer leg (the end of the story) */
  upright: number;
}
export function hurtAt(stage: ShipStage): Hurt {
  const on = (until: number): number => (stage <= until ? 1 : 0);
  return { lean: on(POSE.lean.until), terminal: on(POSE.terminal.until), nose: on(POSE.nose.until), loose: on(POSE.loose.until), fin110: on(POSE.torn[0].until), finL: on(POSE.torn[1].until), ajar110: 0, ajarL: 0, cover: 0, upright: stage === 5 ? 1 : 0 };
}

/** The hull's radius at height y (art/blender/game_rocket.py, rad()). */
export function hullR(y: number): number {
  return y < 4.6 ? 1.86 + (4.6 - y) * 0.045 : Math.max(0.02, 1.86 * (1 - Math.min(1, (y - 4.6) / 7) ** 1.5) ** 0.75);
}
const rad = THREE.MathUtils.degToRad, M = (): THREE.Matrix4 => new THREE.Matrix4();
/** A point at azimuth az, radius r, height y. */
export const pol = (az: number, r: number, y: number): THREE.Vector3 => new THREE.Vector3(Math.sin(rad(az)) * r, y, Math.cos(rad(az)) * r);
/** To the right of whoever looks outward from the axis: turning about it by a positive angle tips a part outwards and down. */
const across = (az: number): THREE.Vector3 => pol(az + 90, 1, 0);
/** Turned by deg about the axis through p. */
const about = (p: THREE.Vector3, axis: THREE.Vector3, deg: number): THREE.Matrix4 =>
  M().makeTranslation(p).multiply(M().makeRotationAxis(axis, rad(deg))).multiply(M().makeTranslation(-p.x, -p.y, -p.z));
const times = (...m: THREE.Matrix4[]): THREE.Matrix4 => m.slice(1).reduce((a, b) => a.multiply(b), m[0]!.clone());

/** rocket.outer turns her by so much about the vertical (rocket.ts). */
export const OUTER = 0.35;
/** As she stood when Bolt found her in the first version, and stands from stage 1 to 4: rocket.inner against the ground. */
export const STANDING = M().makeTranslation(0, -0.5, 0).multiply(M().makeRotationFromEuler(new THREE.Euler(0.06, 0, -0.2)));
/** The soil's height at a place of the ground frame, above that under her middle. */
const soil = (p: THREE.Vector3): number => {
  const c = Math.cos(OUTER), s = Math.sin(OUTER);
  return heightAt(p.x * c + p.z * s, p.z * c - p.x * s) - heightAt(0, 0);
};

const L = POSE.lean, LEG = POSE.leg;
const footA = pol(L.axis[0][0], L.axis[0][1], 0.18), footB = pol(L.axis[1][0], L.axis[1][1], 0.18), line = footB.clone().sub(footA).normalize();
const shoulder = pol(LEG.az, LEG.shoulder.r, LEG.shoulder.y), ankle = pol(LEG.az, LEG.ankle.r, LEG.ankle.y), ankleHome = ankle.clone().applyMatrix4(STANDING);
/** Height of the ankle above the soil: at home, and with the foot thrown out. */
const CLEAR = [ankleHome.y - soil(ankleHome), LEG.clear] as const;

/** rocket.inner: k 1 leaning over the low leg, 0 standing; below 0 towards upright. */
const leaning = (k: number): THREE.Matrix4 => about(footA, line, L.deg * k).multiply(STANDING);
/** How far the low leg must swing out for its foot to stand on the soil. */
function splay(at: THREE.Matrix4, k: number): number {
  const want = CLEAR[0] + (CLEAR[1] - CLEAR[0]) * k, p = new THREE.Vector3();
  for (let d = 0; d <= 90; d += 0.5) if (p.copy(ankle).applyMatrix4(times(at, about(shoulder, across(LEG.az), -d))).y >= soil(p) + want) return d;
  return LEG.out;
}
const STEPS = 20;
let outs: number[] | null = null;
/** The same, from a table (made once): k 0..1. */
function legOut(k: number): number {
  outs ??= Array.from({ length: STEPS + 1 }, (_, i) => (i ? splay(leaning(i / STEPS), i / STEPS) : 0));
  const u = Math.max(0, Math.min(1, k)) * STEPS, i = Math.min(STEPS - 1, Math.floor(u));
  return outs[i]! + (outs[i + 1]! - outs[i]!) * (u - i);
}

export type Joint = 'nose' | 'fin110' | 'fin222' | 'finL' | 'leg' | 'foot' | 'terminal' | 'cover';
export interface Stance {
  /** rocket.inner against rocket.outer */
  inner: THREE.Matrix4;
  /** each joint against the ship's frame: what moves its parts from where the model has them */
  joints: Record<Joint, THREE.Matrix4>;
  /** the low foot, on the ground (ground frame) */
  foot: THREE.Vector3;
  /** the leg is longer than it was by so much (m) */
  longer: number;
}

/** A torn-off wing on the ground (ground frame), from its place in the model. */
function onGround(i: 0 | 1): THREE.Matrix4 {
  const t = POSE.torn[i], at = pol(t.at[0], t.at[1], 0);
  at.y = soil(at) + t.lift;
  // first to the origin: radius along x, height along y, thickness along z; `grip` is the point that comes to lie there
  return times(M().makeTranslation(at), M().makeRotationY(rad(t.turn)), M().makeRotationX(rad(t.pitch)), M().makeRotationZ(rad(t.roll)), M().makeTranslation(-t.grip[0], -t.grip[1], 0), M().makeRotationY(rad(90 - t.az)));
}
const grounded: (THREE.Matrix4 | undefined)[] = [];
const p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), s0 = new THREE.Vector3(), p1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), s1 = new THREE.Vector3();
/** The middle of a wing that sits at azimuth az, in the model. */
export const wingMid = (az: number): THREE.Vector3 => pol(az, 2.2, 5.6);
/** 0..1 at an even pace, with a soft start and a soft end. */
function even(x: number): number {
  const e = 0.22, t = Math.min(1, Math.max(0, x));
  return (t < e ? (t * t) / (2 * e) : t > 1 - e ? 1 - e - (1 - t) ** 2 / (2 * e) : t - e / 2) / (1 - e);
}
const mid = new THREE.Vector3(), a0 = new THREE.Vector3(), b0 = new THREE.Vector3();
/**
 * A wing from its place (k 0, `a`) to the ground (k 1, `b`), in an arc `lift` m high: on its way home it goes round the hull, never
 * through it, stops a hand's breadth outside its place and comes in from there.
 */
function between(a: THREE.Matrix4, b: THREE.Matrix4, k: number, lift: number, az: number): THREE.Matrix4 {
  a.decompose(p0, q0, s0);
  b.decompose(p1, q1, s1);
  const u = 1 - k, round = even((u - 0.03) / 0.83), near = even(u / 0.72), m = wingMid(az);
  a0.copy(m).applyMatrix4(a);
  b0.copy(m).applyMatrix4(b);
  const ra = Math.hypot(a0.x, a0.z), rb = Math.hypot(b0.x, b0.z), wa = Math.atan2(a0.x, a0.z), wb = Math.atan2(b0.x, b0.z), d = wa - wb - 2 * Math.PI * Math.round((wa - wb) / (2 * Math.PI));
  const r = rb + (ra + OUTSIDE - rb) * near - OUTSIDE * smooth(0.78, 1, u), w = wb + d * round;
  mid.set(Math.sin(w) * r, b0.y + (a0.y - b0.y) * round + lift * Math.sin(Math.PI * k), Math.cos(w) * r);
  q0.slerp(q1, smooth(0.1, 0.9, k));
  return M().compose(mid, q0, s1).multiply(M().makeTranslation(-m.x, -m.y, -m.z));
}
const OUTSIDE = 0.9;

export function stance(h: Hurt): Stance {
  const lean = h.lean - (POSE.upright.deg / L.deg) * h.upright, inner = leaning(lean), toShip = inner.clone().invert();
  const joints = {} as Stance['joints'];
  joints.terminal = M().makeTranslation(0, POSE.terminal.up * h.terminal, 0);
  joints.nose = about(pol(POSE.nose.hinge.az, hullR(POSE.nose.hinge.y) + 0.05, POSE.nose.hinge.y), across(POSE.nose.hinge.az), POSE.nose.deg * h.nose);
  {
    const f = POSE.loose, at = pol(f.az, hullR(f.hingeY), f.hingeY);
    joints.fin222 = about(at, across(f.az), -f.out * h.loose).multiply(about(at, pol(f.az, 1, 0), f.skew * h.loose));
  }
  // the low leg: its foot stays on the soil whatever she does
  joints.leg = about(shoulder, across(LEG.az), -legOut(h.lean));
  const an = ankle.clone().applyMatrix4(joints.leg), foot = an.clone().applyMatrix4(inner);
  let longer = 0;
  if (h.upright > 0) {
    const along = ankle.clone().sub(shoulder).normalize();
    while (longer < 1.2 && foot.copy(ankle).addScaledVector(along, longer).applyMatrix4(inner).y > soil(foot) + CLEAR[0]) longer += 0.01;
  }
  joints.foot = times(toShip, M().makeTranslation(foot), M().makeRotationZ(rad(LEG.tilt * h.lean)), M().makeTranslation(-ankleHome.x, -ankleHome.y, -ankleHome.z), STANDING);
  joints.cover = about(pol(POSE.cover.az, POSE.cover.r, POSE.cover.y), across(POSE.cover.az), POSE.cover.open * h.cover);
  for (const [i, name, k, ajar] of [[0, 'fin110', h.fin110, h.ajar110], [1, 'finL', h.finL, h.ajarL]] as const) {
    const { az } = POSE.torn[i], top = POSE.loose.hingeY, place = ajar ? about(pol(az, hullR(top), top), across(az), -POSE.ajar * ajar) : M();
    if (k <= 0) joints[name] = place;
    else {
      const lying = times(toShip, (grounded[i] ??= onGround(i)));
      joints[name] = k >= 1 ? lying : between(place, lying, k, POSE.torn[i].arc, az);
    }
  }
  return { inner, joints, foot, longer };
}
