// BOLT-7's procedural animation: from the state of the game (speed, ground, what he is doing) to the pose of every joint.
// Pure maths, no scene and no DOM, so tests/unit/bolt-anim.test.ts can run it. All joints are given in model space:
// origin on the ground under him, +z ahead of him, +x his left. Nothing here moves him; actors/controller.ts does.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { HOLDS } from '../config/line';
import { THROW } from '../config/throwing';
import { IRON_FEEL } from '../config/tuning';
import { angLerp, lerp, smooth } from '../core/math';
import { balance, brought, mendHand, mendHips, mendPitch, mendYaw, type Mending } from './bolt-mend';

export const JOINTS = [
  'Hips', 'Body', 'Head', 'Antenna', 'ArmR', 'ForearmR', 'TeleR', 'HandR', 'FingersR', 'ArmL', 'ForearmL', 'TeleL', 'HandL', 'FingersL',
  'ThighR', 'ShinR', 'FootR', 'ThighL', 'ShinL', 'FootL', 'Wrench', 'Torch', 'Hose1', 'Hose2', 'Hose3', 'Hose4',
] as const;
export type JointName = (typeof JOINTS)[number];

/** Rest positions, as in art/blender/game_bolt.py (which has the mirror image for the right side). */
const HIPS = new Vector3(0, 0.66, 0), BODY = new Vector3(0, 0.76, 0), HEAD = new Vector3(0, 1.27, 0), ANTENNA = new Vector3(0.24, 1.95, -0.06);
const LEG_X = 0.235, HIP_DY = -0.035, ANKLE = 0.135;
const SHOULDER_Y = 1.06, ARM_X = 0.49;
export const THIGH = 0.24, SHIN = 0.25, UPPER = 0.305, FORE = 0.31;
/** How far the wrists can slide out of the forearms. */
const TELE_MAX = 0.42;
const TORCH = new Vector3(-0.445, 1.02, -0.575), WRENCH_CLIP = new Vector3(0.425, 1.0, -0.575);
const HOSE = [new Vector3(-0.4, 0.62, -0.64), new Vector3(-0.52, 0.56, -0.66), new Vector3(-0.6, 0.72, -0.68), new Vector3(-0.6, 0.98, -0.68)];
/** Toe and heel edges of the sole, from the ankle. */
const TOE = 0.24, HEEL = -0.17;

const NO_STROKE = { reach: 0, up: 0 };
const LEG = (THIGH + SHIN) * 0.995;
const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
/** Frame-rate independent approach. */
const damp = (x: number, to: number, rate: number, dt: number): number => x + (to - x) * (1 - Math.exp(-rate * dt));
const frac = (x: number): number => x - Math.floor(x);
const wrap = (a: number): number => a - TAU * Math.round(a / TAU);

/** One frame of input. Lengths in metres, angles in radians, times in seconds. */
export interface BoltInput {
  dt: number;
  t: number;
  x: number;
  y: number;
  z: number;
  face: number;
  vx: number;
  vz: number;
  vy: number;
  ground: boolean;
  lie: number; // 0 upright .. 1 on his back
  wait: number; // 0..1 sitting down to wait
  stumble: number; // 1 -> 0
  tilt: number; // > 0: head tilted
  strike: number | null; // seconds into a wrench strike
  dig: boolean;
  /** 0..1 of a dig in pale soil: a long stroke and a shorter one (HOLDS.second); null: his hand only sifts */
  stroke?: number | null;
  carry: boolean;
  reveal: boolean; // a part is floating up out of the hole
  look: { yaw: number; pitch: number } | null; // where to look (model space), or null for his own idea
  /** his head alone turns there while he goes on with what he does; k 0..1 */
  glance?: { yaw: number; pitch: number; k: number } | null;
  blink: boolean;
  /** seconds since a scoop of sand came up: he throws it over his shoulder; or null */
  heave: number | null;
  /** seconds into a throw (THROW.windup: drawn back, THROW.letGo: it leaves his right hand), or null */
  throw?: number | null;
  /** he tips the tray on his back towards the ship */
  give: boolean;
  /** 0..1: how full it is */
  load: number;
  /** pleased with himself */
  glad: boolean;
  /** 0..1: how large the basket on his back is, and how hard the rake he pulls holds him back */
  pack?: number;
  haul?: number;
  /** at the workbench: 0 the wrench raised .. 1 on the piece; or null */
  work?: number | null;
  /** he shows what he has made: hands on his hips */
  proud?: boolean;
  /** he slides down a slope on both feet, his arms out */
  slide?: boolean;
  /** 0..1: his right hand is lifted, high beside his head */
  hail?: number;
  /** his right hand lies on something: the wrist, how the hand is turned (model space), and 0..1 how much it does */
  palm?: { p: Vector3; q: Quaternion; k: number } | null;
  /** 0..1: both arms lifted wide before him, as round something thick */
  hug?: number;
  /** he mends the ship (actors/bolt-mend.ts); or null */
  mend?: Mending | null;
  /** 0..1: how far his eyes are open, whatever else he does; null: his own idea */
  lids?: number | null;
  /** radians: he sways to his left */
  sway?: number;
  /** 0..1: the fingers of his right hand are lifted off the ground he lies on */
  sign?: number;
  /** 0..1: he stands and lifts his left boot to look at what is under it */
  boot?: number;
  /** 0..1: he is drowsy: shoulders and head hang */
  tired?: number;
}
/** A print in which a foot may come down (world). */
export interface FootPlace {
  x: number;
  z: number;
  yaw: number;
}

export interface Pose {
  p: Vector3;
  q: Quaternion;
}

/* ---------- two-bone IK ---------- */

const _a = new Vector3(), _x = new Vector3(), _z = new Vector3(), _y1 = new Vector3(), _z1 = new Vector3(), _m = new Matrix4();

/**
 * Bend a limb so that its end reaches `target`. Both bones hang along -y in the rest pose. `hinge` is the wanted axis of
 * the middle joint; `side` +1 bends it forward (knee), -1 backward (elbow) when the hinge is +x and the limb hangs down.
 * The end goes to the nearest reachable point.
 */
export function twoBone(root: Vector3, target: Vector3, l1: number, l2: number, hinge: Vector3, side: 1 | -1, mid: Pose, upper: Pose, end: Vector3): void {
  _a.subVectors(target, root);
  let d = _a.length();
  if (d < 1e-5) _a.set(0, -1, 0);
  else _a.multiplyScalar(1 / d);
  d = clamp(d, Math.abs(l1 - l2) + 0.06, (l1 + l2) * 0.9995);
  _x.copy(hinge).addScaledVector(_a, -hinge.dot(_a));
  if (_x.lengthSq() < 1e-6) _x.set(-_a.y, _a.x, 0.001);
  _x.normalize();
  _z.crossVectors(_a, _x); // = hinge x (-a)
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)) * side;
  end.copy(root).addScaledVector(_a, d);
  mid.p.copy(root).addScaledVector(_a, c).addScaledVector(_z, h);
  upper.p.copy(root);
  _y1.subVectors(root, mid.p).normalize();
  upper.q.setFromRotationMatrix(_m.makeBasis(_x, _y1, _z1.crossVectors(_x, _y1)));
  _y1.subVectors(mid.p, end).normalize();
  mid.q.setFromRotationMatrix(_m.makeBasis(_x, _y1, _z1.crossVectors(_x, _y1)));
}

/* ---------- gait ---------- */

/** Share of a stride each foot is on the ground, by speed: a walk above 0.5, a run with flight below. */
export const duty = (v: number): number => 0.17 + 0.47 * Math.pow(1 - smooth(0.2, 7.8, v), 1.7);
/** How far he travels over a planted foot (m). */
export const contact = (v: number): number => 0.24 + 0.36 * smooth(0, 5.5, v);
/** Strides per second. */
export const cadence = (v: number): number => (v * duty(v)) / contact(v);

export interface Foot {
  side: 1 | -1;
  off: number; // phase offset
  down: boolean;
  /** Where the sole is planted, in the world: under the ankle when flat. */
  x: number;
  y: number;
  z: number;
  yaw: number; // world heading
  u: number; // 0..1 through the swing
  /** Swing start, model space. */
  fx: number;
  fz: number;
  fy: number;
  pitch: number; // + heel up
  slopeP: number;
  slopeR: number;
  /** This frame, model space: sole point, heading and ankle. */
  mx: number;
  my: number;
  mz: number;
  myaw: number;
  ankle: Vector3;
  /** the old print it is on its way to; undefined: not asked yet */
  to: FootPlace | null | undefined;
}

const newFoot = (side: 1 | -1): Foot => ({
  side, off: side > 0 ? 0 : 0.5, down: true, x: 0, y: 0, z: 0, yaw: 0, u: 0, fx: 0, fz: 0, fy: 0, pitch: 0, slopeP: 0, slopeR: 0,
  mx: side * LEG_X, my: 0, mz: 0, myaw: 0, ankle: new Vector3(), to: undefined,
});

/* ---------- the animator ---------- */

/**
 * A dig in pale soil, k 0..1 of it: twice his hand goes out, down into the soil and back to him, the second time less far.
 * reach: how far before him his hand is; up: how high over the hole.
 */
export function strokeOf(k: number | null | undefined): { reach: number; up: number } {
  if (k == null) return NO_STROKE;
  const [a, b, far] = k < HOLDS.second ? [0, HOLDS.second, 1] : [HOLDS.second, 1, 0.65], u = clamp((k - a) / (b - a), 0, 1);
  const out = smooth(0, 0.28, u) * (1 - smooth(0.34, 0.9, u)), up = Math.sin(Math.PI * clamp(u / 0.4, 0, 1)) + 0.45 * smooth(0.8, 1, u) * (1 - smooth(0.98, 1.02, k));
  return { reach: far * out, up: far * Math.min(1, up) };
}
/** 0..1: how far the hand with a scoop of sand has come up from the ground, t seconds after it came out: quickly up, a little slower back. */
export const heaved = (t: number): number => smooth(0, 0.3, t / H) * (1 - smooth(0.5, 1, t / H));
const H = IRON_FEEL.heave;
/** A throw t seconds in, each 0..1: how far he is drawn back, over with it, and swung across. */
export const thrown = (t: number): { back: number; over: number; across: number } => ({ back: smooth(0, THROW.windup - 0.02, t) * (1 - smooth(THROW.windup, THROW.letGo + 0.02, t)), over: smooth(THROW.windup - 0.01, THROW.letGo + 0.02, t), across: smooth(THROW.letGo + 0.01, 0.44, t) });

interface Arm {
  /** Wrist target, hinge of the elbow and heading of the hand (model space). */
  t: Vector3;
  hinge: Vector3;
  q: Quaternion;
  free: number; // 1: the hand simply continues the forearm
  tele: number;
  curl: number; // fingers: 1 fist, 0 open
}
const newArm = (): Arm => ({ t: new Vector3(), hinge: new Vector3(1, 0, 0), q: new Quaternion(), free: 1, tele: 0, curl: 0.5 });

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), e1 = new Euler();
const CLIP_WRENCH = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0)); // head up

export class BoltAnim {
  readonly joints: Record<JointName, Pose>;
  readonly feet: [Foot, Foot] = [newFoot(1), newFoot(-1)];
  /** Where a carried part belongs (its centre), and its lean. */
  readonly anchor: Pose = { p: new Vector3(0, 2.3, 0.1), q: new Quaternion() };
  /** Half height and half width of the carried part, for the hands. */
  load = { h: 0.25, w: 0.3 };
  /** Eye shape: open 0..1.2, happy (arched), worry (slanted), focus (narrow), and a small shift toward what he looks at. */
  readonly eyes = { open: 1, happy: 0, worry: 0, focus: 0, x: 0, y: 0 };
  dig = 0;
  /** Called when a foot takes his weight: world position, heading and side (+1 left). */
  onStep: ((x: number, z: number, yaw: number, side: number) => void) | null = null;

  /** Asked once a step, early in the swing: the old print this foot is to come down in, for where it would come down by itself (world); null: none. */
  footing: ((x: number, z: number, yaw: number, side: 1 | -1) => FootPlace | null) | null = null;
  /** Called with onStep when the foot has come down in such a print. */
  onFit: ((p: FootPlace) => void) | null = null;
  /** The length of a step (m) his legs keep to while his feet go into old prints; 0: his own. */
  stride = 0;

  private readonly heightAt: (x: number, z: number) => number;
  private readonly w = { move: 0, run: 0, air: 0, strike: 0, carry: 0, receive: 0, wrench: 0, tuck: 0, reach: 0, load: 0, give: 0, throw: 0, pack: 0, haul: 0, work: 0, proud: 0, mend: 0, slide: 0 };
  /** his last work on the ship: he comes out of the pose he was in */
  private mended: Mending | null = null;
  /** where the last throw stood: called off, he comes out of the pose he was in */
  private threw = 0;
  private phase = 0;
  private moving = false;
  private wasGround = true;
  private px = 1e9;
  private pz = 0;
  private pface = 0;
  private pvx = 0;
  private pvz = 0;
  private lastVy = 0;
  private hip = { y: 0, v: 0 }; // spring under the hips: landings and take-offs
  private drop = 0;
  private wide = 1;
  private lean = { x: 0, z: 0, yaw: 0 };
  private head = { yaw: 0, pitch: 0, roll: 0 };
  private ant = { x: 0, z: 0, vx: 0, vz: 0 };
  private readonly arms: [Arm, Arm] = [newArm(), newArm()]; // left, right
  private readonly hipP = new Vector3();
  private readonly hipQ = new Quaternion();
  private readonly bodyP = new Vector3();
  private readonly bodyQ = new Quaternion();
  private cos = 1;
  private sin = 0;

  constructor(heightAt: (x: number, z: number) => number) {
    this.heightAt = heightAt;
    this.joints = Object.fromEntries(JOINTS.map((n) => [n, { p: new Vector3(), q: new Quaternion() }])) as Record<JointName, Pose>;
  }

  /** A point given in rest-pose coordinates, carried along by the body. */
  private onBody(x: number, y: number, z: number, out: Vector3): Vector3 {
    return out.set(x - BODY.x, y - BODY.y, z - BODY.z).applyQuaternion(this.bodyQ).add(this.bodyP);
  }

  /** A cut: he stands anew, both boots under him, and prints nothing. */
  standAnew(): void {
    this.px = 1e9;
  }

  update(i: BoltInput): void {
    const dt = clamp(i.dt, 0, 0.1), w = this.w, v = Math.hypot(i.vx, i.vz);
    this.cos = Math.cos(i.face);
    this.sin = Math.sin(i.face);
    const c = this.cos, s = this.sin;
    if (Math.hypot(i.x - this.px, i.z - this.pz) > 0.8 + v * dt * 2) this.reset(i);

    // velocity and acceleration as he feels them
    const vx = i.vx * c - i.vz * s, vz = i.vx * s + i.vz * c;
    const ax = dt > 0 ? (i.vx - this.pvx) / dt : 0, az = dt > 0 ? (i.vz - this.pvz) / dt : 0;
    const lax = clamp(ax * c - az * s, -40, 40), laz = clamp(ax * s + az * c, -40, 40);
    const turn = dt > 0 ? clamp(wrap(i.face - this.pface) / dt, -8, 8) : 0;

    /* ---- weights ---- */
    const still = i.ground && v < 0.6;
    const lieSit = smooth(0, 0.5, i.lie), back = smooth(0.42, 1, i.lie), sit = Math.max(lieSit, smooth(0, 1, i.wait));
    const digging = i.dig || (i.reveal && still);
    this.dig = damp(this.dig, digging ? 1 : 0, digging ? 20 : v > 0.6 ? 18 : 8, dt);
    w.slide = damp(w.slide, i.slide ? 1 : 0, 9, dt);
    w.move = damp(w.move, i.ground && !i.slide ? smooth(0.1, 1.6, v) : 0, 14, dt);
    w.run = damp(w.run, i.ground && !i.slide ? smooth(2, 6.5, v) : 0, 12, dt);
    w.air = damp(w.air, i.ground ? 0 : 1 - (i.mend?.cling ?? 0), i.ground ? 13 : 11, dt);
    w.carry = damp(w.carry, i.carry ? 1 : 0, 11, dt);
    w.receive = damp(w.receive, i.reveal ? 1 : 0, i.reveal ? 9 : 12, dt);
    w.give = damp(w.give, i.give ? 1 : 0, i.give ? 14 : 9, dt);
    w.load = damp(w.load, i.load, 6, dt);
    w.pack = damp(w.pack, i.pack ?? 0, 6, dt);
    w.haul = damp(w.haul, i.haul ?? 0, i.haul ? 6 : 9, dt);
    w.work = damp(w.work, i.work != null ? 1 : 0, 16, dt);
    w.proud = damp(w.proud, i.proud ? 1 : 0, 11, dt);
    if (i.mend) this.mended = i.mend;
    w.mend = damp(w.mend, i.mend?.work ?? 0, 16, dt);
    if (i.mend?.cut) (w.mend = i.mend.work), (w.air = i.ground ? 0 : 1 - i.mend.cling), (w.move = w.run = 0);
    const tow = w.haul * w.move * (1 - w.carry), big = w.pack * (0.35 + 0.65 * w.load); // the rake holds him back; the basket swings after him
    const heave = i.heave == null ? 0 : heaved(i.heave) * this.dig, stroke = strokeOf(i.stroke);
    const throwing = i.throw != null && i.throw < 0.46;
    if (i.throw != null) this.threw = i.throw;
    w.throw = damp(w.throw, throwing ? 1 : 0, throwing ? 26 : 9, dt);
    const T = thrown(this.threw), back2 = T.back * w.throw, over = T.over * w.throw;
    const st = i.strike;
    w.strike = damp(w.strike, st != null && st < 0.72 ? 1 : 0, st != null && st < 0.72 ? 30 : 8, dt);
    w.wrench = damp(w.wrench, i.carry || i.reveal ? 1 : 0, i.carry || i.reveal ? 18 : 10, dt);
    // in the air: how close the ground is (s)
    const fall = i.ground ? 0 : (i.y - this.heightAt(i.x, i.z)) / Math.max(0.3, -i.vy);
    w.tuck = damp(w.tuck, !i.ground && i.vy < 1.7 && (i.vy > -0.4 || fall > 0.38) ? 1 : 0, 7, dt);
    w.reach = damp(w.reach, !i.ground && i.vy < 0 && fall < 0.38 ? 1 : 0, 12, dt);

    /* ---- take-off and landing: a spring under the hips ---- */
    if (i.ground && !this.wasGround) {
      this.hip.v -= clamp(-this.lastVy * 1.25, 0.6, 4.6);
      this.land(i);
    } else if (!i.ground && this.wasGround) this.hip.v -= 1.8;
    this.wasGround = i.ground;
    this.lastVy = i.vy;
    for (let n = 0; n < 2; n++) {
      const h = dt / 2;
      this.hip.v += (-this.hip.y * 230 - this.hip.v * 21) * h;
      this.hip.y = clamp(this.hip.y + this.hip.v * h, -0.22, 0.05);
    }
    const squash = clamp(-this.hip.y / 0.18, 0, 1);

    /* ---- gait ---- */
    const was = this.moving;
    this.moving = i.ground && v > (was ? 0.3 : 0.45) && sit < 0.2;
    const d = duty(v), reach = contact(v), own = v / Math.max(0.1, cadence(v)) / 2, keep = this.stride > 0 ? clamp(own / this.stride, 0.7, 1.35) : 1, dph = dt * cadence(v) * keep, dx = v > 0.01 ? vx / v : 0, dz = v > 0.01 ? vz / v : 1;
    if (this.moving) {
      if (!was) {
        // the rear foot goes first
        const [L, R] = this.feet, l = L.mx * dx + L.mz * dz - LEG_X * dx, r = R.mx * dx + R.mz * dz + LEG_X * dx;
        this.phase = l < r ? d : d + 0.5;
      } else this.phase = frac(this.phase + dph);
    }
    for (const f of this.feet) this.stepFoot(f, i, dt, d, reach, dph, dx, dz, sit, back);

    /* ---- hips ---- */
    const ph = this.phase * TAU, bobP = Math.cos(2 * ph - d * TAU); // 1 at mid-stance
    const walk = w.move * (1 - w.run);
    const sway = Math.sin(i.t * 0.62) * (1 - w.move) * (1 - sit) * (1 - this.dig);
    const breath = Math.sin(i.t * 2.1);
    this.lean.x = damp(this.lean.x, clamp(laz * 0.011, -0.24, 0.26), 13, dt);
    this.lean.z = damp(this.lean.z, clamp(-lax * 0.007 - turn * v * 0.0035, -0.24, 0.24), 10, dt);
    this.lean.yaw = damp(this.lean.yaw, clamp(turn * 0.05, -0.3, 0.3), 10, dt);
    const stum = i.stumble > 0 ? Math.sin(Math.min(1, (1 - i.stumble) * 2.2) * Math.PI) : 0;

    const legYaw = -Math.cos(ph - d * Math.PI) * (0.16 * walk + 0.30 * w.run);
    let hy = HIPS.y - 0.016 - 0.014 * walk - 0.035 * w.run + bobP * (0.013 * walk - 0.042 * w.run) + breath * 0.004 * (1 - w.move) + this.hip.y - 0.10 * stum;
    let hx = sway * 0.018 + this.swayWalk(ph, d) * 0.022 * walk, hz = 0.02 * w.run, hp = 0.05 * walk + 0.13 * w.run + this.lean.x * 0.55 + squash * 0.18 + stum * 0.25;
    hy = lerp(hy, 0.325, this.dig);
    hx = lerp(hx, 0.02, this.dig);
    hz = lerp(hz, -0.02, this.dig);
    hp = lerp(hp, 0.12, this.dig) - 0.1 * heave;
    hy += 0.045 * heave - (0.012 + 0.03 * w.pack) * w.load * (1 - this.dig) * (1 - sit) - 0.035 * tow; // the weight of the sand
    hz -= 0.05 * tow;
    hp += 0.05 * tow + 0.05 * w.work - 0.05 * w.proud - 0.12 * w.slide;
    // a throw: his weight goes back, then forward with the arm
    hy -= 0.075 * back2 * (1 - w.run) + 0.02 * over;
    hz += 0.07 * over - 0.05 * back2;
    hp += 0.16 * over - 0.07 * back2;
    if (sit > 0) {
      const g = this.heightAt(i.x - s * 0.2, i.z - c * 0.2) - i.y, mid = Math.sin(sit * Math.PI);
      const th = back * 1.2, lieY = 0.655 * Math.sin(th) - 0.015 * Math.cos(th) - 0.05;
      hy = lerp(hy, Math.max(0.14, lieY) + g, sit);
      hx *= 1 - sit;
      hz = lerp(hz, -0.2, sit) - mid * 0.07;
      hp = lerp(hp, -0.1 - th + 0.1 * back, sit) + mid * 0.35 * (1 - back);
    }
    const st0 = st != null ? st : 0, wind = w.strike * smooth(0, 0.3, st0) * (1 - smooth(0.34, 0.43, st0)), hit = w.strike * smooth(0.34, 0.43, st0);
    this.hipQ.setFromEuler(e1.set(hp * 0.6, legYaw + 0.12 * wind - 0.12 * hit - 0.14 * back2 + 0.16 * over, this.lean.z * 0.5 + sway * 0.02 + this.swayWalk(ph, d) * (0.05 + 0.05 * big) * w.move, 'YXZ'));
    if (sit > 0) this.hipQ.setFromEuler(e1.set(lerp(hp * 0.6, hp, sit), legYaw * (1 - sit), e1.z * (1 - sit), 'YXZ'));
    if (i.sway) {
      this.hipQ.multiply(q1.setFromEuler(e1.set(0, 0, -i.sway * 0.5)));
      hx += Math.sin(i.sway) * 0.5;
    }
    this.hipP.set(hx, hy, hz);
    if (this.mended && (w.mend > 0.001 || this.mended.cling || this.mended.dip)) mendHips(this.mended, w.mend, this.hipP, this.hipQ);
    this.plantLegs(i, dt, sit);

    /* ---- body ---- */
    const J = this.joints;
    J.Hips.p.copy(this.hipP);
    J.Hips.q.copy(this.hipQ);
    this.bodyP.set(0, BODY.y - HIPS.y, 0).applyQuaternion(this.hipQ).add(this.hipP);
    let bp = hp + w.run * 0.10 + this.lean.x * 0.45 + squash * 0.22 + stum * 0.42 + breath * 0.006 + this.dig * 0.30 - w.tuck * 0.02 + w.air * 0.08 - w.reach * 0.06;
    bp += (0.10 * hit - 0.10 * wind) * 1.4;
    bp = lerp(bp, 0.02 + this.lean.x * 0.4 + squash * 0.1 + w.run * 0.05, w.carry * (1 - sit) * (1 - this.dig));
    bp += 0.46 * w.give + (0.05 + 0.04 * w.pack) * w.load * (1 - this.dig) * (1 - sit) * (1 - w.give) - 0.16 * heave + 0.09 * tow + (0.1 + 0.07 * (i.work ?? 0)) * w.work - 0.17 * w.proud;
    bp += 0.22 * over - 0.12 * back2;
    bp += 0.07 * stroke.reach * this.dig;
    let by = -legYaw * 0.75 + this.lean.yaw + 0.5 * wind - 0.42 * hit + 0.1 * this.dig - 0.42 * back2 + 0.5 * over;
    by = lerp(by, legYaw * 0.15, w.carry) - 0.2 * heave + (0.12 - 0.2 * (i.work ?? 0)) * w.work;
    bp += 0.2 * (i.tired ?? 0) * (1 - sit);
    if (this.mended) {
      bp = lerp(bp, mendPitch(this.mended), w.mend);
      by = lerp(by, mendYaw(this.mended), w.mend);
    }
    this.bodyQ.setFromEuler(e1.set(bp, by * (1 - sit), this.lean.z - sway * 0.015 - this.swayWalk(ph, d) * (0.03 + 0.05 * big) * w.move + Math.sin(i.t * 17) * 0.05 * stum - (i.sway ?? 0), 'YXZ'));
    J.Body.p.copy(this.bodyP);
    J.Body.q.copy(this.bodyQ);

    this.moveHead(i, dt, bp, by, sit, back, v, laz, lax);
    this.moveArms(i, dt, ph, d, sit, back, st0, wind, hit, stum, squash);
    this.moveTools();

    this.px = i.x;
    this.pz = i.z;
    this.pface = i.face;
    this.pvx = i.vx;
    this.pvz = i.vz;
  }

  /** Side-to-side shift over the planted foot: +1 over the left. */
  private swayWalk(ph: number, d: number): number {
    return Math.cos(ph - d * Math.PI);
  }

  /* ---------- feet ---------- */

  private toModel(f: Foot, i: BoltInput): void {
    const x = f.x - i.x, z = f.z - i.z;
    f.mx = x * this.cos - z * this.sin;
    f.mz = x * this.sin + z * this.cos;
    f.my = f.y - i.y;
    f.myaw = wrap(f.yaw - i.face);
  }

  /** Put a foot down where it is now (model x, z), on the ground, tilted with the slope. */
  private plant(f: Foot, i: BoltInput): void {
    const c = this.cos, s = this.sin;
    f.x = i.x + f.mx * c + f.mz * s;
    f.z = i.z - f.mx * s + f.mz * c;
    f.yaw = i.face + f.myaw;
    f.y = this.heightAt(f.x, f.z);
    f.my = f.y - i.y;
    this.slope(f);
    f.down = true;
    f.u = 0;
    this.onStep?.(f.x, f.z, f.yaw, f.side);
    if (f.to) this.onFit?.(f.to);
    f.to = undefined;
  }

  private slope(f: Foot): void {
    const sx = Math.sin(f.yaw), sz = Math.cos(f.yaw), h = this.heightAt;
    const toe = h(f.x + sx * TOE, f.z + sz * TOE), heel = h(f.x + sx * HEEL, f.z + sz * HEEL);
    const a = h(f.x + sz * 0.12, f.z - sx * 0.12), b = h(f.x - sz * 0.12, f.z + sx * 0.12);
    f.slopeP = clamp(-Math.atan2(toe - heel, TOE - HEEL), -0.5, 0.5);
    f.slopeR = clamp(Math.atan2(a - b, 0.24), -0.35, 0.35);
    f.y = Math.max(f.y, (toe * -HEEL + heel * TOE) / (TOE - HEEL)); // rest on the higher of the middle and the ends
  }

  private lift(f: Foot): void {
    f.down = false;
    f.u = 0;
    f.fx = f.mx;
    f.fz = f.mz;
    f.fy = f.my;
    f.to = undefined;
  }

  private reset(i: BoltInput): void {
    for (const f of this.feet) {
      f.mx = f.side * LEG_X;
      f.mz = f.side * 0.045;
      f.myaw = f.side * 0.13;
      f.pitch = 0;
      const cb = this.onStep;
      this.onStep = null;
      this.plant(f, i);
      this.onStep = cb;
    }
    this.hip.y = this.hip.v = this.drop = 0;
    this.pvx = i.vx;
    this.pvz = i.vz;
    this.pface = i.face;
    this.moving = false;
    this.wasGround = i.ground; // he is put there: no landing
  }

  /** Both feet meet the ground. */
  private land(i: BoltInput): void {
    for (const f of this.feet) this.plant(f, i);
    this.moving = false;
  }

  private stepFoot(f: Foot, i: BoltInput, dt: number, d: number, reach: number, dph: number, dx: number, dz: number, sit: number, back: number): void {
    const run = this.w.run, p = frac(this.phase + f.off);
    if (f.down) this.toModel(f, i);
    if (!i.ground) {
      // free legs: stretch after take-off, tuck at the top, reach for the ground
      const { tuck, reach: down } = this.w, h = this.hipP.y;
      const lead = f.side > 0 ? 1 : -0.55, leap = 0.25 * smooth(2, 7, Math.hypot(i.vx, i.vz)); // a running jump is a long stride
      f.down = false;
      const tx = f.side * (0.21 + 0.03 * tuck), tz = lerp(lerp(-0.17 + 0.05 * f.side, 0.10 + 0.13 * lead, tuck) + leap * lead * (1 - 0.6 * tuck), 0.05 + 0.05 * f.side, down);
      const ty = h - lerp(lerp(0.63 - leap * (f.side > 0 ? 0.55 : 0.1), 0.44 - 0.05 * f.side, tuck), 0.615, down), tp = lerp(lerp(f.side > 0 ? lerp(0.75, 0.15, leap * 4) : 0.75, f.side > 0 ? 0.1 : 0.6, tuck), 0.05, down);
      const k = 1 - Math.exp(-(tuck > 0.5 ? 9 : 16) * dt), c = this.cos, s = this.sin;
      f.mx += (tx - f.mx) * k;
      f.mz += (tz - f.mz) * k;
      // the ground under this foot, middle and toe: under his body it may lie lower
      const under = (z: number): number => this.heightAt(i.x + f.mx * c + z * s, i.z - f.mx * s + z * c) - i.y, g = Math.max(under(f.mz), under(f.mz + TOE));
      f.my = Math.max(g, f.my + (ty - f.my) * k);
      f.myaw = angLerp(f.myaw, f.side * 0.08, k);
      f.pitch += (tp - f.pitch) * k;
      f.slopeP = damp(f.slopeP, 0, 8, dt);
      f.slopeR = damp(f.slopeR, 0, 8, dt);
      return;
    }
    // where this foot belongs when he stands, kneels or sits
    let hx = f.side * LEG_X, hz = f.side * 0.045, hyaw = f.side * 0.13, rate = 5.5, tol = 0.11, hold = 0;
    const kneel = this.dig > 0.05 && i.ground && (i.dig || i.reveal) && !this.moving;
    if (kneel) {
      hz = f.side > 0 ? 0.17 : -0.42;
      hyaw = f.side * 0.06;
      rate = 9;
      tol = 0.05;
      hold = f.side < 0 ? 1.25 : 0;
    } else if (sit > 0.15) {
      hx = f.side * (0.23 + 0.03 * back);
      hz = lerp(0.22 + 0.05 * f.side, 0.03, back);
      hyaw = f.side * 0.2;
      rate = 4;
      tol = 0.06;
    } else if (i.throw != null && i.throw > THROW.letGo && f.side < 0) {
      hz = 0.2; // the right foot comes after the arm
    } else if (i.mend && i.mend.work > 0.5) {
      hx = f.side * 0.27; // the right foot ahead, well apart
      hz = f.side * -0.15 - 0.02;
      hyaw = f.side * 0.16;
      rate = 6.5;
    } else if (i.strike != null && i.strike < 0.9) hz = f.side * -0.10;

    const other = this.feet[f.side > 0 ? 1 : 0];
    if (f.down) {
      if (this.moving) {
        const far = Math.hypot(f.mx - f.side * LEG_X, f.mz) > reach / 2 + 0.13;
        if (p >= d || far) this.lift(f);
      } else if (Math.hypot(f.mx - hx, f.mz - hz) > tol || Math.abs(wrap(f.myaw - hyaw)) > 0.45) {
        if (kneel || other.down) this.lift(f);
      }
    }
    if (f.down && f.side > 0 && i.boot && !this.moving) {
      // he lifts it straight off its print, heel first, and a little to himself
      const k = smooth(0, 1, i.boot);
      f.my += 0.2 * k;
      f.mz -= 0.05 * k;
      f.pitch = damp(f.pitch, 0.42 * k, 14, dt);
      return;
    }
    if (f.down) {
      let want = hold;
      if (this.moving && p < d) {
        const q = p / d;
        want = -0.22 * (1 - smooth(0, 0.22, q)) + (0.55 + 0.35 * run) * smooth(0.5, 1, q);
      }
      f.pitch = damp(f.pitch, want, 26, dt);
      return;
    }
    // swing
    let tx = hx, tz = hz, du = rate * dt;
    if (this.moving) {
      const half = reach / 2, lat = f.side * lerp(LEG_X, 0.19, run);
      tx = lat + dx * half;
      tz = dz * half + 0.02;
      hyaw = f.side * 0.06;
      du = p >= d ? (1 - f.u) * Math.min(1, dph / Math.max(1 - p, 1e-4)) : Math.max(dt / 0.09, 1e-3);
    }
    f.u = Math.min(1, f.u + du);
    const u = f.u, e = u * u * (3 - 2 * u);
    // the foot folds up behind him first, then swings through and is already moving back as it lands
    const over = this.moving ? 0.10 * run * u * u * (1 - u) * 6.75 : 0;
    const c = this.cos, s = this.sin;
    if (this.moving && this.footing) {
      // where this foot would come down, and the old print there: the foot leans over to it on its way
      if (f.to === undefined && u > 0.12) {
        const left = p >= d ? Math.max(0, 1 - p) / Math.max(dph / Math.max(dt, 1e-4), 1e-3) : 0;
        f.to = this.footing(i.x + tx * c + tz * s + i.vx * left, i.z - tx * s + tz * c + i.vz * left, i.face, f.side);
      }
      if (f.to) {
        const wx = f.to.x - i.x, wz = f.to.z - i.z, k = smooth(0.12, 1, u);
        // the print as he sees it now: he is still on his way to it, so only as much of it counts as the foot has gone
        const left = p >= d ? Math.max(0, 1 - p) / Math.max(dph / Math.max(dt, 1e-4), 1e-3) : 0, ax = wx - i.vx * left, az = wz - i.vz * left;
        if (Math.hypot(ax * c - az * s - tx, ax * s + az * c - tz) > 0.6) f.to = null; // he has turned away or stopped
        else {
          tx = lerp(tx, ax * c - az * s, k);
          tz = lerp(tz, ax * s + az * c, k);
          hyaw = lerp(hyaw, wrap(f.to.yaw - i.face), 0.8);
        }
      }
    }
    f.mx = lerp(f.fx, tx, e);
    f.mz = lerp(f.fz, tz, e) + over * dz;
    const g = this.heightAt(i.x + f.mx * c + f.mz * s, i.z - f.mx * s + f.mz * c) - i.y;
    const arc = Math.pow(u, 0.72), high = this.moving ? lerp(0.075, 0.27, run) : kneel ? 0.03 : 0.055;
    f.my = lerp(Math.max(f.fy, g), g, e) + high * Math.sin(arc * Math.PI);
    f.myaw = angLerp(f.myaw, hyaw, Math.min(1, du * 3));
    const want = this.moving ? lerp(0.5 + 0.7 * run, -0.22, smooth(0.15, 0.9, u)) : hold * u + 0.35 * Math.sin(u * Math.PI);
    f.pitch = damp(f.pitch, want, 24, dt);
    f.slopeP = damp(f.slopeP, 0, 10, dt);
    f.slopeR = damp(f.slopeR, 0, 10, dt);
    if (f.u >= 1) this.plant(f, i);
  }

  /** Ankle from the sole point: the boot rolls about its toe or heel edge. */
  private ankle(f: Foot): void {
    const p = f.pitch + f.slopeP, z = p > f.slopeP ? TOE : HEEL, c = Math.cos(p), s = Math.sin(p);
    // the edge itself lies on the slope
    const ey = -Math.sin(f.slopeP) * z, ez = Math.cos(f.slopeP) * z;
    const y = ANKLE * c + z * s + ey, a = ez + ANKLE * s - z * c;
    f.ankle.set(f.mx + Math.sin(f.myaw) * a, f.my + y, f.mz + Math.cos(f.myaw) * a);
  }

  /** Lower the hips until both planted feet are in reach, then solve the legs. */
  private plantLegs(i: BoltInput, dt: number, sit: number): void {
    let need = 0;
    for (const f of this.feet) {
      this.ankle(f);
      if (i.mend?.cling) f.ankle.lerp(v1.set(f.side * 0.27, 0.36 + 0.07 * f.side, i.mend.wall - ANKLE), i.mend.cling); // his soles against her
      if (!f.down) continue;
      if (!this.moving) {
        // a boot he stands on stays flat and still: his breathing would roll it up and let it fall back all the time
        need = Math.max(need, this.overreach(f));
        continue;
      }
      for (let n = 0; n < 9; n++) {
        const over = this.overreach(f);
        if (over <= 0) break;
        if (n === 8) need = Math.max(need, over);
        else {
          // roll onto the toes (or heel) before the hips give way
          const behind = f.mz < this.hipP.z + 0.03;
          if (behind ? f.pitch >= 1.05 : f.pitch <= -0.3) {
            need = Math.max(need, over);
            break;
          }
          const from = f.pitch;
          f.pitch = behind ? Math.min(1.05, from + 0.09) : Math.max(-0.3, from - 0.05);
          this.ankle(f);
          if (this.overreach(f) > 0) continue;
          // no further than it must: a whole step too much falls back and is taken again, and the boot trembles in a slow walk
          let lo = from, hi = f.pitch;
          for (let m = 0; m < 5; m++) {
            f.pitch = (lo + hi) / 2;
            this.ankle(f);
            if (this.overreach(f) > 0) lo = f.pitch;
            else hi = f.pitch;
          }
          f.pitch = hi;
          this.ankle(f);
        }
      }
    }
    need = Math.min(need, 0.2);
    this.drop = this.moving && need > this.drop ? need : damp(this.drop, need, this.moving ? 14 : 22, dt); // he settles gently when he stops
    if (sit < 0.5 && this.dig < 0.9) this.hipP.y -= this.drop;
    const J = this.joints;
    for (const f of this.feet) {
      const L = f.side > 0, th = L ? J.ThighL : J.ThighR, sh = L ? J.ShinL : J.ShinR, ft = L ? J.FootL : J.FootR;
      v1.set(f.side * LEG_X, HIP_DY, 0).applyQuaternion(this.hipQ).add(this.hipP);
      // knees follow the toes a little
      const yaw = f.myaw * 0.6;
      v2.set(Math.cos(yaw), 0, -Math.sin(yaw)).applyQuaternion(q1.copy(this.hipQ).slerp(q2.identity(), 0.5));
      twoBone(v1, f.ankle, THIGH, SHIN, v2, 1, sh, th, ft.p);
      const c = i.mend?.cling ?? 0;
      ft.q.setFromEuler(e1.set(lerp(f.pitch + f.slopeP, -1.15, c), lerp(f.myaw, f.side * 0.25, c), f.slopeR, 'YXZ'));
      if (f.down && ft.p.distanceTo(f.ankle) > 0.05 && i.ground && this.moving) this.lift(f);
    }
  }

  private overreach(f: Foot): number {
    v1.set(f.side * LEG_X, HIP_DY, 0).applyQuaternion(this.hipQ).add(this.hipP);
    const h2 = (v1.x - f.ankle.x) ** 2 + (v1.z - f.ankle.z) ** 2;
    return v1.y - f.ankle.y - Math.sqrt(Math.max(0, LEG * LEG - h2));
  }

  /* ---------- head ---------- */

  private moveHead(i: BoltInput, dt: number, bp: number, by: number, sit: number, back: number, v: number, laz: number, lax: number): void {
    const h = this.head, w = this.w, E = this.eyes;
    const idle = !i.mend && i.work == null && v < 0.4 && !i.dig && !i.give && i.strike == null && i.throw == null && i.lie < 0.3;
    let yaw = 0, pitch = 0;
    if (i.look && idle) {
      yaw = i.look.yaw * 0.8;
      pitch = i.look.pitch * 0.6;
    } else if (idle) {
      // his own idea: a slow look to one side, now and then
      const n = Math.floor(i.t / 7), k = i.t % 7, r = frac(Math.sin(n * 127.1 + 3.7) * 43758.5);
      if (k > 1 && k < 3.4) {
        yaw = (r - 0.5) * 1.5;
        pitch = -0.12 * frac(r * 7.3);
      }
      if (sit > 0.5) pitch -= 0.16;
    }
    if (i.glance) (yaw = lerp(yaw, i.glance.yaw, i.glance.k)), (pitch = lerp(pitch, i.glance.pitch, i.glance.k));
    yaw += clamp(this.lean.yaw * 1.6, -0.4, 0.4);
    if (i.dig) pitch = 0.38;
    if (i.reveal) pitch = -0.22;
    if (i.work != null) (yaw = 0.05), (pitch = 0.26); // down on the piece
    if (i.give) (yaw = 0), (pitch = -0.3); // up at the intake
    if (i.throw != null) (yaw = 0), (pitch = -0.14); // where it shall go
    if (i.mend) [pitch, yaw] = i.mend.look;
    if (i.carry) pitch += 0.05;
    if (i.tired) (pitch += 0.3 * i.tired), (yaw *= 1 - 0.8 * i.tired);
    if (i.boot) (pitch = lerp(pitch, 0.5, i.boot)), (yaw = lerp(yaw, 0.35, i.boot)); // down at his boot
    if (!i.ground && !i.mend) pitch += i.vy > 0 ? -0.16 : 0.22;
    if (i.strike != null) pitch += 0.08;
    const roll = i.tilt > 0 ? 0.36 : i.proud ? 0.16 : i.stumble > 0 && i.stumble < 0.5 ? Math.sin(i.t * 34) * 0.2 : 0;
    h.yaw = damp(h.yaw, yaw, idle ? 5 : 11, dt);
    h.pitch = damp(h.pitch, pitch, 8, dt);
    h.roll = damp(h.roll, roll, i.stumble > 0 ? 20 : 9, dt);
    // the head stays much steadier than the body
    const J = this.joints, nod = this.hip.v * 0.018;
    J.Head.q.setFromEuler(e1.set(clamp(bp * 0.38 + h.pitch - nod, -0.6, 0.75), by * 0.25 + h.yaw, this.lean.z * 0.5 + h.roll, 'YXZ'));
    if (back > 0) J.Head.q.slerp(q1.copy(this.bodyQ).multiply(q2.setFromEuler(e1.set(0.18, 0, 0))), back);
    this.onBody(HEAD.x, HEAD.y - 0.035 * w.carry + clamp(this.hip.y * 0.12, -0.02, 0.01), HEAD.z, J.Head.p);
    // antenna: a whip on a spring
    const a = this.ant, n = 3, k = dt / n;
    for (let m = 0; m < n; m++) {
      a.vx += (-a.x * 260 - a.vx * 7 - clamp(laz, -30, 30) * 1.6 + this.hip.v * 9) * k;
      a.vz += (-a.z * 260 - a.vz * 7 + clamp(lax, -30, 30) * 1.6) * k;
      a.x = clamp(a.x + a.vx * k, -0.7, 0.7);
      a.z = clamp(a.z + a.vz * k, -0.7, 0.7);
    }
    J.Antenna.p.subVectors(ANTENNA, HEAD).applyQuaternion(J.Head.q).add(J.Head.p);
    // folded back while a part is overhead
    J.Antenna.q.setFromEuler(e1.set(a.x - 1.25 * w.carry, 0, a.z, 'XYZ')).premultiply(J.Head.q);

    // eyes
    const c = (i.t + 1.3 * Math.floor(i.t / 9)) % 4.3, blink = i.blink || i.lie > 0.9 ? 0.08 : smooth(0, 0.07, Math.abs(c - 4.1)) * 0.92 + 0.08;
    const busy = (!!i.mend && i.mend.work > 0.4) || i.work != null || i.dig || i.give || (i.throw != null && i.throw < 0.3) || (i.strike != null && i.strike < 0.5);
    E.focus = damp(E.focus, busy ? 1 : 0, 14, dt);
    E.happy = damp(E.happy, i.glad || i.proud || i.reveal || (i.carry && v < 0.5 && i.t % 9 < 1.6) ? 1 : 0, 12, dt);
    E.worry = damp(E.worry, i.tilt > 0 || i.stumble > 0 ? 1 : 0, 12, dt);
    this.wide = damp(this.wide, i.ground ? 1 : 1.12, 10, dt);
    E.open = i.lids != null ? Math.max(0.05, i.lids) : this.wide * blink;
    E.x = damp(E.x, clamp(h.yaw * 0.05, -0.03, 0.03), 9, dt);
    E.y = damp(E.y, clamp(-h.pitch * 0.05, -0.025, 0.025), 9, dt);
  }

  /* ---------- arms ---------- */

  /** Blend an arm toward a pose: wrist (rest-pose coordinates, carried by the body), elbow hinge, hand heading. */
  private armTo(a: Arm, side: number, k: number, x: number, y: number, z: number, out: number, px: number, py: number, pz: number, tele: number, curl: number, onBody = true): void {
    if (k <= 0.001) return;
    if (onBody) this.onBody(side * x, y, z, v1);
    else v1.set(side * x, y, z);
    a.t.lerp(v1, k);
    // out: 0 elbow behind .. 1 elbow out to the side with the arm raised
    v2.set(1 - out, 0, side * (0.3 * (1 - out) - out)).applyQuaternion(this.bodyQ);
    a.hinge.lerp(v2, k);
    q1.setFromEuler(e1.set(px, side * py, side * pz, 'YXZ')).premultiply(this.bodyQ);
    a.q.slerp(q1, k);
    a.free *= 1 - k;
    a.tele = lerp(a.tele, tele, k);
    a.curl = lerp(a.curl, curl, k);
  }

  private moveArms(i: BoltInput, dt: number, ph: number, d: number, sit: number, back: number, st: number, wind: number, hit: number, stum: number, squash: number): void {
    const w = this.w, J = this.joints, breath = Math.sin(i.t * 2.1 + 0.5);
    const load = this.load, cw = clamp(load.w + 0.03, 0.2, 0.45);
    // the part: over his head
    const up = w.carry;
    this.onBody(0, 1.93 + load.h, 0.1, this.anchor.p); // resting on it
    const M = this.mended, wm = w.mend, set = i.mend ? brought(i.mend) : 0;
    if (set > 0) {
      // from over his head, a little out and round, to its place on her
      this.anchor.p.lerp(M!.part, set);
      this.anchor.p.z += 0.22 * Math.sin(Math.PI * set);
    }
    this.anchor.q.copy(this.bodyQ);
    if (set > 0) this.anchor.q.slerp(q1.setFromUnitVectors(v3.set(0, 1, 0), M!.partUp), set);

    for (const n of [0, 1] as const) {
      const a = this.arms[n], s = n === 0 ? 1 : -1;
      const swing = -Math.cos(ph - d * Math.PI * 0.5) * s; // forward with the other leg
      const g = n === 0 ? 1 - w.wrench : 0; // holding the wrench
      const walk = w.move * (1 - w.run), run = w.run;
      // standing, walking and running are one continuous pose
      const x = 0.525 - 0.045 * run + 0.01 * breath * (1 - w.move) - 0.05 * run * Math.max(0, swing);
      const y = 0.485 + 0.02 * g + 0.004 * breath + walk * 0.03 + run * (0.27 + 0.10 * swing);
      const z = 0.07 + walk * 0.20 * swing + run * (0.07 + 0.25 * swing);
      a.free = 1;
      a.tele = 0;
      a.curl = n === 0 ? 1 : 0.55 + 0.3 * run;
      this.onBody(s * x, y, z, a.t);
      a.hinge.set(1, 0, s * (0.32 + 0.15 * run)).applyQuaternion(this.bodyQ);
      q1.setFromEuler(e1.set(lerp(0.52, -0.42, run) + 0.12 * walk * swing, s * 0.10, s * 0.05, 'YXZ')).premultiply(this.bodyQ);
      a.q.copy(q1);
      a.free = 1 - g;

      // in the air: arms out for balance, up when he falls, forward for the landing
      const flap = Math.sin(i.t * 7 + n * 2) * 0.03;
      this.armTo(a, s, w.air, lerp(0.70, 0.60, w.reach), lerp(lerp(0.72, 1.02, w.tuck), 0.95, w.reach) + flap, lerp(lerp(-0.12, 0.10, w.tuck), 0.34, w.reach), 0.3, -0.5, 0.25, 0.2, 0, n === 0 ? 1 : 0.2);
      this.armTo(a, s, squash * (1 - w.run) * (1 - w.carry) * 0.8, 0.60, 0.74, 0.30, 0.25, 0, 0.2, 0.1, 0, n === 0 ? 1 : 0.3);
      if (stum > 0) this.armTo(a, s, stum * 0.9, 0.74, 1.06 + 0.22 * Math.sin(i.t * 15 + n * Math.PI), 0.12 + 0.2 * Math.cos(i.t * 15 + n * Math.PI), 0.4, -0.6, 0.3, 0.2, 0, n === 0 ? 1 : 0);

      if (w.slide > 0.001) this.armTo(a, s, w.slide, 0.74, 0.98 + flap * 2, 0.16 * s, 0.35, -0.6, 0.3, 0.2, 0, n === 0 ? 1 : 0.2);

      // dig: right hand in the soil, left on his knee
      if (this.dig > 0.001) {
        const sift = Math.sin(i.t * 19), stroke = strokeOf(i.stroke);
        if (n === 1) {
          if (i.stroke != null) this.armTo(a, s, this.dig, 0.22, 0.13 + 0.26 * stroke.up, 0.46 + 0.3 * stroke.reach, 0.12, -0.35 - 0.5 * stroke.up, 0, 0, 0.12, 0.3, false);
          else this.armTo(a, s, this.dig, 0.20 + 0.05 * sift, 0.16 + 0.02 * Math.cos(i.t * 19), 0.52, 0.12, -0.35, 0, 0, 0.12, 0.25, false);
          // a scoop goes up over his shoulder
          if (i.heave != null) this.armTo(a, s, heaved(i.heave) * this.dig, 0.47, 1.42, 0.02, 0.75, -2.5, 0, 0.2, 0.1, 0.1);
        }
        else this.armTo(a, s, this.dig, 0.36, 0.48, 0.32, 0.25, 0.15, 0.25, 0.1, 0, 1, false);
      }
      // sitting: one hand on the ground beside him, the wrench across his knee; on his back: arms spread
      if (sit > 0) {
        if (n === 1) this.armTo(a, s, sit, 0.62, 0.60, -0.12, 0.2, 0.1, 0.4, 0.2, 0, 0.1);
        else this.armTo(a, s, sit, 0.36, 0.86, 0.38, 0.3, 0.1, -0.5, 0.1, 0, 1);
        this.armTo(a, s, back, 0.80, 0.86, -0.36, 0.45, -0.3, 0.9, 0.5, 0, n === 0 ? 1 : 0.2);
      }
      // the part comes to his hands, then goes over his head
      this.armTo(a, s, w.receive * (1 - up), 0.34, 1.12, 0.52, 0.2, -1.5, 0, 0.9, 0.1, 0);
      this.armTo(a, s, up, cw, 1.93 + Math.min(0.2, load.h), 0.1, 0.85, 0, 0, -0.35, 0.36, 0.1);

      // handing in: both hands behind him, on the rim of the tray he tips
      this.armTo(a, s, w.give, 0.44, 1.12, -0.34, 0.75, -2.4, 0, 0.25, 0.1, n === 0 ? 1 : 0.4);

      // at the workbench: the wrench in his left hand comes down, the right one holds the piece
      if (w.work > 0.001) {
        const k = i.work ?? 0;
        if (n === 0) this.armTo(a, s, w.work, lerp(0.5, 0.2, k), lerp(1.44, 1.13, k), lerp(0.34, 0.6, k), 0.45 * (1 - k), lerp(-2, -0.75, k), 0, 0, 0.04, 1);
        else this.armTo(a, s, w.work, 0.2, 1.03, 0.6, 0.15, -1.3, -0.3, 0.2, 0.04, 0.3);
      }
      // pleased with it: hands on his hips
      this.armTo(a, s, w.proud * (1 - w.work), 0.44, 0.8, 0.13, 0.8, -0.5, -0.9, -0.6, 0, n === 0 ? 1 : 0.8);

      // his arms round something thick
      if (i.hug) this.armTo(a, s, smooth(0, 1, i.hug), 0.95, 1.3, 0.35, 0.5, -1.3, 0.3, 0.2, 0.2, 0);

      // he lifts a hand
      if (n === 1 && i.hail) this.armTo(a, s, smooth(0, 1, i.hail), 0.66, 1.98 + 0.02 * Math.sin(i.t * 1.7), 0.06, 0.9, -2.9, 0, 0.2, 0.06, 0);

      // wrench strike: up beside his head, then a whip forward. The hit is at 0.43 s.
      if (n === 0 && w.strike > 0.001) {
        const k = clamp((st - 0.31) / 0.12, 0, 1), e = k * k, m = 1 - e, rec = smooth(0.43, 0.52, st) * 0.09;
        const bx = m * m * 0.72 + 2 * m * e * 0.74 + e * e * 0.40, byy = m * m * 1.42 + 2 * m * e * 1.62 + e * e * 1.05, bz = m * m * -0.12 + 2 * m * e * 0.30 + e * e * 0.52;
        this.armTo(a, s, w.strike * smooth(0, 0.22, st), bx, byy + rec, bz - rec, 0.55 * m, lerp(-2.25, -0.08, e) - rec * 3, 0, 0, 0.05 + 0.12 * e, 1);
      }
      // a throw: the right hand goes back beside his head, whips over and swings across; the left one reaches ahead
      if (w.throw > 0.001) {
        const { over: e, across: f } = thrown(this.threw);
        if (n === 1) this.armTo(a, s, w.throw, lerp(lerp(0.92, 0.44, e), 0.02, f), lerp(lerp(1.56, 1.74, e), 0.86, f), lerp(-0.2, 0.52, e), lerp(0.95, 0.3, e), lerp(-2.5, -1.2, e) + 0.9 * f, 0, 0, 0.05 + 0.14 * e * (1 - f), lerp(0.75, 0.05, e));
        else this.armTo(a, s, w.throw * (1 - w.wrench) * 0.85, lerp(0.42, 0.62, e), lerp(1.06, 0.72, e), lerp(0.5, -0.12, e), 0.35, lerp(-1.2, 0.2, e), 0, 0.2, 0, 1);
      }
      // his hand on a glass: the wrist slides out only as far as it must
      if (n === 1 && i.palm && i.palm.k > 0.001) {
        const k = i.palm.k;
        a.t.lerp(i.palm.p, k);
        a.q.slerp(i.palm.q, k);
        a.hinge.lerp(v2.set(0.75, 0, 0.6).applyQuaternion(this.bodyQ), k);
        this.onBody(s * ARM_X, SHOULDER_Y, 0, v3);
        a.free *= 1 - k;
        a.tele = lerp(a.tele, clamp(v3.distanceTo(a.t) - (UPPER + FORE) * 0.95, 0, TELE_MAX), k);
        a.curl = lerp(a.curl, 0.8, k);
      }
      // he brings the part to its place with both hands
      if (set > 0) {
        a.t.lerp(v1.set(this.anchor.p.x + s * cw, this.anchor.p.y - 0.04, this.anchor.p.z - 0.05), set);
        q1.setFromEuler(e1.set(lerp(0, -1.45, set), 0, s * -0.35, 'YXZ')).premultiply(this.bodyQ);
        a.q.slerp(q1, set);
        v2.set(0.75, 0, s * -0.65).applyQuaternion(this.bodyQ);
        a.hinge.lerp(v2, set);
        this.onBody(s * ARM_X, SHOULDER_Y, 0, v3);
        a.tele = lerp(a.tele, clamp(v3.distanceTo(a.t) - (UPPER + FORE) * 0.93, 0, TELE_MAX), set);
      }
      const grip = M?.palm ? M.grip : 0, k = n === 0 ? wm : grip;
      if (M && (wm > 0.001 || grip > 0)) {
        this.onBody(s * ARM_X, SHOULDER_Y, 0, v3);
        if (n === 0) {
          mendHand(M, (x, y, z, o) => this.onBody(x, y, z, o), v4, q2);
          v2.set(0.4, 0, -0.9).applyQuaternion(this.bodyQ);
        } else {
          const [bx, by, bz, out] = balance(M);
          this.armTo(a, s, 0.8 * wm * (1 - grip), bx, by, bz, out, -0.2, 0, 0.3, 0, 0.5);
          if (M.palm) {
            q2.setFromUnitVectors(v1.set(0, -1, 0), v2.copy(M.palmDir).normalize());
            v4.copy(M.palm).addScaledVector(v2, -0.13);
            v2.set(0.4, 0, 0.9).applyQuaternion(this.bodyQ);
          }
        }
        if (k > 0) {
          a.t.lerp(v4, k);
          a.q.slerp(q2, k);
          a.hinge.lerp(v2, k);
          a.free *= 1 - k;
          a.tele = lerp(a.tele, clamp(v3.distanceTo(a.t) - (UPPER + FORE) * 0.93, 0, TELE_MAX), k); // the wrist slides out only as far as it must
          a.curl = lerp(a.curl, n === 0 ? 1 : 0, k);
        }
      }

      // solve
      const arm = n === 0 ? J.ArmL : J.ArmR, fo = n === 0 ? J.ForearmL : J.ForearmR, te = n === 0 ? J.TeleL : J.TeleR;
      const ha = n === 0 ? J.HandL : J.HandR, fi = n === 0 ? J.FingersL : J.FingersR;
      const shrug = 0.045 * up + 0.02 * wind * (n === 0 ? 1 : 0);
      this.onBody(s * ARM_X, SHOULDER_Y + shrug, 0, v3);
      const fore = FORE + clamp(a.tele, 0, TELE_MAX);
      twoBone(v3, a.t, UPPER, fore, a.hinge, -1, fo, arm, te.p);
      te.q.copy(fo.q);
      ha.p.copy(te.p);
      ha.q.copy(a.q).slerp(fo.q, a.free);
      if (n === 1 && i.sign) {
        // a small sign from someone nearly asleep: the wrist a little, the fingers more
        ha.q.multiply(q1.setFromEuler(e1.set(-0.32 * i.sign, 0, 0)));
        a.curl = lerp(a.curl, -0.45, i.sign);
      }
      // fingers turn about their knuckles
      v2.set(s * 0.062, 0, 0).applyQuaternion(ha.q);
      fi.p.copy(ha.p).add(v2);
      fi.q.setFromEuler(e1.set(0, 0, s * 0.75 * (1 - a.curl))).premultiply(ha.q);
    }
  }

  /* ---------- wrench, and what hangs on his pack ---------- */

  private moveTools(): void {
    const J = this.joints, kw = 1 - smooth(0, 1, this.w.wrench);
    // the torch stays in its clip, and its hose in a loop beside it
    this.onBody(TORCH.x, TORCH.y, TORCH.z, J.Torch.p);
    J.Torch.q.copy(this.bodyQ);
    HOSE.forEach((h, k) => {
      const n = HOSE_NAMES[k]!;
      this.onBody(h.x, h.y, h.z, J[n].p);
      J[n].q.copy(this.bodyQ);
    });
    // wrench: hand -> clip
    this.onBody(WRENCH_CLIP.x, WRENCH_CLIP.y, WRENCH_CLIP.z, v1);
    v2.set(0, -0.06, 0).applyQuaternion(J.HandL.q).add(J.HandL.p);
    J.Wrench.p.copy(v1).lerp(v2, kw);
    J.Wrench.q.copy(this.bodyQ).multiply(CLIP_WRENCH).slerp(J.HandL.q, kw);
    v3.set(0.16 * Math.sin(kw * Math.PI), 0, 0).applyQuaternion(this.bodyQ);
    J.Wrench.p.add(v3);
  }
}

const HOSE_NAMES = ['Hose1', 'Hose2', 'Hose3', 'Hose4'] as const;
