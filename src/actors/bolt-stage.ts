// Bolt as an actor in a set of the short movies: the same robot, taken out of the plain and put on a mark, with a second
// animator of his own (breath, sway, blinking go on) and over it what a scene asks for: where he looks, how he feels, and
// a hand that reaches a grip and holds it. actors/bolt.ts goes on by itself meanwhile; this runs after it and has the last word.
import * as THREE from 'three';
import { smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { drawNow, stage } from '../render/stage';
import { cabin, cabinCast } from '../world/cabin';
import { reduced } from '../game/state';
import { bolt, boltRoot, carryAnchor } from './bolt';
import { BoltAnim, FORE, UPPER, twoBone, type BoltInput, type JointName, type Pose } from './bolt-anim';

export type Mood = 'calm' | 'happy' | 'worry' | 'focus';
type Side = 'L' | 'R';
interface Reach {
  /** hand's place (his own frame: metres, +z ahead, +x his left) and how far the elbow points outward */
  at: THREE.Vector3;
  out: number;
  k: number;
  want: number;
  secs: number;
}

/** A mark in the set and what he does there; the movies write here. */
export const actor = {
  on: false,
  yaw: 0,
  look: { yaw: 0, pitch: 0 },
  mood: 'calm' as Mood,
  /** he leans against a pull, radians (+ to his left) */
  lean: 0,
  /** 0..1: how hard the hand closes */
  squeeze: 0,
  /** he is not to be seen in this look */
  gone: false,
  /** he sits: how his thighs, shins and feet are turned (degrees) */
  sit: null as { thigh: number; shin: number; spread: number } | null,
  /** seen through his own eyes: his head is not drawn */
  headless: false,
  /** he lies or leans: how he is turned as a whole, in place of `yaw` */
  turn: null as THREE.Quaternion | null,
};
const hands: Record<Side, Reach> = { L: newReach(), R: newReach() };
function newReach(): Reach {
  return { at: V(0, 1, 0.4), out: 0.3, k: 0, want: 0, secs: 0.6 };
}
let anim = new BoltAnim(() => 0);
const input: BoltInput = {
  dt: 0, t: 0, x: 0, y: 0, z: 0, face: 0, vx: 0, vz: 0, vy: 0, ground: true, lie: 0, wait: 0, stumble: 0, tilt: 0, strike: null,
  dig: false, carry: false, reveal: false, look: null, blink: false, heave: null, throw: null, give: false, load: 0, glad: false,
};
const mark = new THREE.Group();
const feel = { happy: 0, worry: 0, focus: 0 };
let leaning = 0, clock = 0;
cabinCast.shaders.push(bolt.group);
/** One frame with him in the cabin; the frame loop draws the real picture over it before anybody sees it. */
cabinCast.rehearse = (): void => {
  const home = bolt.group.parent, was = stage.now;
  cabin.scene.add(bolt.group);
  stage.now = cabin;
  try {
    drawNow(true);
  } finally {
    stage.now = was;
    home?.add(bolt.group);
  }
};

/** Take him off the plain and stand him at `pos` in the set. */
export function putBolt(set: THREE.Object3D, pos: THREE.Vector3, yaw: number, mood: Mood = 'calm'): void {
  Object.assign(actor, { on: true, yaw, mood, lean: 0, squeeze: 0, gone: false, sit: null, headless: false, turn: null, look: { yaw: 0, pitch: 0 } });
  for (const h of Object.values(hands)) h.k = h.want = 0;
  leaning = 0;
  clock = 1;
  feel.happy = feel.worry = feel.focus = 0;
  if (mood !== 'calm') feel[mood] = 1;
  mark.position.copy(pos);
  set.add(mark);
  mark.add(bolt.group);
  anim = new BoltAnim(() => 0);
  for (let i = 0; i < 90; i++) pose(1 / 60); // he has stood there for a while when the picture opens
}
/** Stand, seat or lay him in a set as a memory has him: without his tools and what he wears since, his arms where they are wanted. */
export function poseBolt(set: THREE.Object3D, o: { at: THREE.Vector3; yaw?: number; turn?: THREE.Quaternion; sit?: typeof actor.sit; headless?: boolean; L?: readonly number[]; R?: readonly number[] }): void {
  putBolt(set, o.at, o.yaw ?? 0);
  Object.assign(actor, { sit: o.sit ?? null, headless: !!o.headless, turn: o.turn ?? null });
  for (const [side, a] of [['L', o.L], ['R', o.R]] as const) {
    if (!a) continue;
    reach(side, V(a[0]!, a[1]!, a[2]!), 0.01, a[3] ?? 0.3);
    hands[side].k = 1;
  }
  bare(true);
}
/** What he wears since he came to the Moon: off for a memory, on again after it. By layer, because the things themselves are shown and hidden by those who made them. */
const worn: THREE.Object3D[] = [];
let memory = false;
const OWN = new Set<THREE.Object3D>([bolt.skin, bolt.eyes, bolt.beam, bolt.tipGlow]);
function bare(on: boolean): void {
  memory = on;
  for (const o of worn.splice(0)) o.layers.set(0);
  if (!on) return;
  const led = bolt.group.getObjectByName('Bolt_LED')!; // its light would shine through the open chest, and his batteries show nothing yet
  worn.push(led);
  led.layers.disableAll();
  bolt.group.traverse((o) => {
    if (OWN.has(o) || o.name.startsWith('Bolt_') || o.parent?.name === 'Workshop' || !(o as THREE.Mesh).isMesh || !o.layers.isEnabled(0)) return;
    for (let p = o.parent; p && p !== bolt.group; p = p.parent) if (p.name === 'Chest') return; // his chest of that time is part of the picture
    worn.push(o);
    o.layers.disableAll();
  });
}
/** Back to the plain. Safe to call when he is there already. */
export function returnBolt(): void {
  if (!actor.on) return;
  actor.on = actor.gone = false;
  bolt.group.visible = true;
  boltRoot.add(bolt.group);
  bolt.group.rotation.set(0, 0, 0);
  bare(false);
  Object.assign(actor, { sit: null, headless: false, turn: null });
  for (const n of ['Bolt_Head', 'Bolt_Antenna', 'Bolt_Wrench', 'Bolt_Torch']) bolt.group.getObjectByName(n)!.scale.setScalar(1);
  carryAnchor.visible = true;
}
/** A hand goes to a place (his own frame) over `secs`, or back to his side with null. */
export function reach(side: Side, at: THREE.Vector3 | null, secs = 0.7, out = 0.3): void {
  const h = hands[side];
  if (at) {
    h.at.copy(at);
    h.out = out;
  }
  h.want = at ? 1 : 0;
  h.secs = secs;
}
export const reached = (side: Side): number => hands[side].k;

const root = V(0, 0, 0), inner = V(0, 0, 0), dir = V(0, 0, 0), end = V(0, 0, 0), hinge = V(1, 0, 0), p = V(0, 0, 0), q = new THREE.Quaternion();
const mid: Pose = { p: V(0, 0, 0), q: new THREE.Quaternion() }, upper: Pose = { p: V(0, 0, 0), q: new THREE.Quaternion() };
const FULL = (UPPER + FORE) * 0.985;

/** Bend the arm to the hand's place; the wrist slides out of the forearm for what the arm lacks. */
function arm(side: Side): void {
  const h = hands[side], J = anim.joints, s = side === 'L' ? 1 : -1;
  if (h.k <= 0) return;
  const e = smooth(0, 1, h.k);
  root.copy(J[`Arm${side}`].p);
  dir.subVectors(h.at, root);
  const dist = dir.length(), extra = Math.max(0, dist - FULL);
  dir.multiplyScalar(1 / dist);
  // on its way the hand swings out in a small arc and arrives from in front
  inner.copy(root).addScaledVector(dir, Math.min(dist, FULL));
  inner.z += 0.16 * Math.sin(e * Math.PI);
  twoBone(root, inner, UPPER, FORE, hinge.set(1, s * h.out, 0).normalize(), -1, mid, upper, end);
  const put = (n: JointName, pos: THREE.Vector3, rot: THREE.Quaternion): void => {
    J[n].p.lerp(pos, e);
    J[n].q.slerp(rot, e);
  };
  J[`Arm${side}`].q.slerp(upper.q, e);
  put(`Forearm${side}`, mid.p, mid.q);
  p.copy(end).addScaledVector(dir, extra);
  put(`Tele${side}`, p, mid.q);
  put(`Hand${side}`, p, mid.q);
  p.add(root.set(s * 0.062, 0, 0).applyQuaternion(mid.q));
  put(`Fingers${side}`, p, q.copy(mid.q).multiply(CURL.setFromAxisAngle(hinge.set(0, 0, 1), -s * 0.5 * actor.squeeze * e)));
}
const CURL = new THREE.Quaternion();
const X = V(1, 0, 0), UP = V(0, 1, 0), spread = new THREE.Quaternion(), RAD = Math.PI / 180;
/** His legs as he sits on the edge of something. */
function legs({ thigh, shin, spread: out }: NonNullable<typeof actor.sit>): void {
  const J = anim.joints;
  for (const [d, s] of [['L', 1], ['R', -1]] as const) {
    spread.setFromAxisAngle(UP, s * out);
    const T = J[`Thigh${d}`], S = J[`Shin${d}`], F = J[`Foot${d}`];
    T.p.set(s * 0.235, 0.625, 0);
    T.q.copy(spread).multiply(q.setFromAxisAngle(X, thigh * RAD));
    S.p.set(0, -0.24, 0).applyQuaternion(T.q).add(T.p);
    S.q.copy(spread).multiply(q.setFromAxisAngle(X, shin * RAD));
    F.p.set(0, -0.25, 0).applyQuaternion(S.q).add(S.p);
    F.q.copy(spread);
  }
}

function pose(dt: number): void {
  clock += dt;
  const I = input;
  I.dt = dt;
  I.t = clock;
  I.look = actor.look;
  I.tilt = 0;
  leaning += (actor.lean - leaning) * (1 - Math.exp(-2.6 * dt));
  if (actor.turn) mark.quaternion.copy(actor.turn);
  else mark.rotation.set(0, actor.yaw, 0);
  anim.update(I);
  for (const s of ['L', 'R'] as const) {
    const h = hands[s];
    h.k += Math.max(-dt / h.secs, Math.min(dt / h.secs, h.want - h.k));
    arm(s);
  }
  if (actor.sit) legs(actor.sit);
}

/** Once a frame, after animateBolt(). */
export function updateActor(rdt: number): void {
  if (!actor.on) return;
  const A = anim, n = Math.max(1, Math.min(20, Math.ceil(rdt / 0.08)));
  for (let i = 0; i < n; i++) pose(rdt / n); // small steps, so that a slow device sees the same movement
  for (const j of bolt.joints) {
    const name = j.o.name.slice(5) as JointName;
    j.o.position.copy(A.joints[name].p);
    j.o.quaternion.copy(A.joints[name].q);
  }
  if (memory) {
    const none = actor.headless ? 1e-4 : 1; // a joint of no size draws nothing
    for (const [n, k] of [['Bolt_Head', none], ['Bolt_Antenna', none], ['Bolt_Wrench', 1e-4], ['Bolt_Torch', 1e-4]] as const) bolt.group.getObjectByName(n)!.scale.setScalar(k);
  }
  bolt.group.visible = !actor.gone;
  bolt.group.rotation.set(0, 0, reduced() ? 0 : leaning);
  bolt.beam.visible = false;
  carryAnchor.visible = false; // what he carries on the plain stays there
  const k = 1 - Math.exp(-7 * rdt);
  for (const m of ['happy', 'worry', 'focus'] as const) feel[m] += ((actor.mood === m ? 1 : 0) - feel[m]) * k;
  const inf = bolt.eyes.morphTargetInfluences!;
  inf[0] = feel.happy;
  inf[1] = feel.worry;
  inf[2] = feel.focus * 0.7;
  bolt.eyes.scale.y = A.eyes.open + (Math.max(A.eyes.open, 0.75) - A.eyes.open) * feel.happy;
  bolt.eyes.position.x = A.eyes.x;
}
