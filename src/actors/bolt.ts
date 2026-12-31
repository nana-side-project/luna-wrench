// BOLT-7: the robot model, his state `B`, and his per-frame animation (pose, eyes, wrench strikes, antenna tip,
// the part he carries). The poses come from actors/bolt-anim.ts; movement and collisions live in actors/controller.ts.
import * as THREE from 'three';
import { lerp, smooth } from '../core/math';
import { getModel, getNode } from '../core/models';
import { V, col, glowSprite, legacyLightFactor, linHex } from '../core/three-helpers';
import { LAMP } from '../config/ch2-ship';
import { CARRY, IRON_FEEL, LIGHTS, MOVE, PAINT } from '../config/tuning';
import { cue } from '../audio/sfx';
import { emit, sparks } from '../fx/particles';
import { light } from '../render/lighting';
import { FLASH, camera, flash, keyDir, scene } from '../render/renderer';
import { shrinkTextures } from '../render/shrink';
import { tier } from '../render/quality';
import { HEADLAMP, headlamp, lampPlace } from '../world/headlamp';
import { fitPlace, landed, landing, rowStride } from '../world/old-fit';
import { COLLIDERS } from '../world/props';
import { losHit, losTest } from '../game/los';
import { heightAt, shadowAmt } from '../world/terrain';
import { contacts } from '../world/terrain/mesh-material';
import { cam } from '../camera/state';
import { speech } from '../story/speech';
import { carriesInArms, strapped, work } from '../game/carry';
import { needOf } from '../game/holds';
import { G, OP, S, sig } from '../game/state';
import { BoltAnim, JOINTS, type BoltInput, type Pose } from './bolt-anim';
import type { Mending } from './bolt-mend';

/* ---------- eyes: two soft rectangles that lie on the visor and change shape ---------- */
const EYE = { x: 0.15, y: 0.33, w: 0.088, h: 0.19 }; // from the head joint
/** The visor's surface over the head joint, a little in front of the glass. */
const visorZ = (x: number, y: number): number => 0.391 + 0.045 * Math.sqrt(Math.max(0, 1 - (x / 0.38) ** 4 - ((y - 0.325) / 0.25) ** 4));

function eyeGeometry(): THREE.BufferGeometry {
  const N = 28, RINGS = 3;
  const base: number[] = [], happy: number[] = [], worry: number[] = [], focus: number[] = [], index: number[] = [];
  for (const side of [-1, 1]) {
    const first = base.length / 3;
    const put = (x: number, y: number): void => {
      const w = EYE.w / 2, h = EYE.h / 2, u = x / w, v = y / h;
      const at = (out: number[], ex: number, ey: number): void => {
        const wx = side * EYE.x + ex;
        out.push(wx, ey, visorZ(wx, EYE.y + ey));
      };
      at(base, x, y);
      at(happy, x * 1.35, y * 0.3 + h * (0.5 - 0.75 * u * u)); // an arch
      at(worry, x, y * 0.78 - h * 0.2 * (u * side) * (0.6 + 0.4 * v)); // the inner corners rise
      at(focus, x * 1.12, y * 0.52 + h * 0.12 * (u * side)); // narrow, the inner corners sink
    };
    put(0, 0);
    for (let r = 1; r <= RINGS; r++) {
      for (let k = 0; k < N; k++) {
        const a = (k / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / 3.2;
        put(((Math.sign(c) * Math.abs(c) ** e * EYE.w) / 2) * (r / RINGS), ((Math.sign(s) * Math.abs(s) ** e * EYE.h) / 2) * (r / RINGS));
        const i = first + 1 + (r - 1) * N + k, j = first + 1 + (r - 1) * N + ((k + 1) % N);
        if (r === 1) index.push(first, i, j);
        else index.push(i - N, i, j, i - N, j, j - N);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3));
  g.morphAttributes.position = [happy, worry, focus].map((m) => new THREE.Float32BufferAttribute(m, 3));
  g.setIndex(index);
  return g;
}

/* ---------- the robot ---------- */
export interface Robot {
  group: THREE.Group;
  head: THREE.Object3D;
  /** The joints named in bolt-anim.ts, all children of the model's root. */
  joints: { o: THREE.Object3D; pose: Pose }[];
  anim: BoltAnim;
  skin: THREE.SkinnedMesh;
  eyes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  tipMat: THREE.MeshBasicMaterial; // antenna tip
  tipGlow: THREE.Sprite;
  tipMarker: THREE.Object3D; // wrench head, where sparks fly from
  beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; // scan cone while digging: apex at its origin, along -y
}

/** Most triangles he draws into the shadow map (a phone's has not the room to show more). */
const CAST_TRIS = tier.name === 'phone' ? 6000 : 10000;
/** all: a place that lives by his shadow has every part of him cast it, down to the aerial; unseen: he is not drawn, only his shadow (first person). */
export const casting = { all: false, unseen: false };

export function buildRobot(): Robot {
  const R = new THREE.Group(), model = getModel('bolt'), anim = new BoltAnim(heightAt);
  shrinkTextures(model, 1024, 512);
  R.add(model);
  const skin = getNode<THREE.SkinnedMesh>(model, 'Bolt_Skin'), mat = skin.material as THREE.MeshStandardMaterial;
  mat.color.setScalar(PAINT);
  // his dark parts (grilles, lettering, joints) are dusty grey in the bake and would turn tan in full sun
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(.5, 1., smoothstep(.05, .25, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))));');
  };
  skin.frustumCulled = false; // its bounds are those of the rest pose
  skin.castShadow = skin.receiveShadow = true;
  for (const t of [mat.map, mat.normalMap, mat.roughnessMap]) if (t) t.anisotropy = tier.anisotropy;
  // the index buffer holds the parts his outline needs first (art/shadow-order.mjs): screws and slats need not cast
  const cast = 3 * Math.min(CAST_TRIS, skin.userData.castTris as number);
  skin.onBeforeShadow = () => skin.geometry.setDrawRange(0, casting.all ? 3 * (skin.userData.castTris as number) : cast);
  skin.onAfterShadow = () => skin.geometry.setDrawRange(0, casting.unseen ? 0 : Infinity);

  const head = getNode(model, 'Bolt_Head');
  const eyes = new THREE.Mesh(eyeGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.3, 1.75) }));
  eyes.position.y = EYE.y;
  eyes.frustumCulled = false;
  head.add(eyes);
  const tip = getNode<THREE.Mesh>(model, 'Bolt_AntennaTip'), tipMat = new THREE.MeshBasicMaterial();
  tip.material = tipMat;
  const tipGlow = glowSprite('#ff4d3d', 0.35, 0.8);
  tipGlow.position.copy(tip.position);
  tip.parent!.add(tipGlow);
  const beam = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(
    new THREE.ConeGeometry(0.42, 1, 24, 1, true).translate(0, -0.5, 0),
    new THREE.MeshBasicMaterial({ color: col('#7ef3ff'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.visible = false;
  R.add(beam);
  const joints = JOINTS.map((n) => ({ o: getNode(model, 'Bolt_' + n), pose: anim.joints[n] }));
  return { group: R, head, joints, anim, skin, eyes, tipMat, tipGlow, tipMarker: getNode(model, 'Wrench_Tip'), beam };
}

export const bolt = buildRobot();
/** Positioned at B.pos and turned to B.face every frame. */
export const boltRoot = new THREE.Group();
boltRoot.add(bolt.group);
scene.add(boltRoot);

/* ---------- the light of his eyes on what he looks at ---------- */
const EL = LIGHTS.eye, eyeMax = EL.r128 * legacyLightFactor(EL.range, EL.decay, EL.matchAt, EL.newDecay);
/** In the scene, not on his head: he is hidden at times, and a different number of lights would rebuild every lit material. */
const eyeLight = new THREE.SpotLight(col(EL.color), 0, EL.range, EL.angle, 1, EL.newDecay);
scene.add(eyeLight, eyeLight.target);
/** The glass of his headlamp, seen only while it burns. */
const lampGlow = glowSprite('#fff0d8', LAMP.glow, 0), eyeColor = eyeLight.color.clone(), lampColor = new THREE.Color(HEADLAMP.color);
lampGlow.position.set(0, LAMP.y, LAMP.z);
lampGlow.visible = false;
bolt.head.add(lampGlow);
let eyeK = 1, eyeWant = 1, eyeCheck = 0;

/** Does the ground or a big rock stand between a place on the ground and the sun (the Earth at night)? Rough: it only sets the strength of a glow. */
function inShade({ x, y, z }: THREE.Vector3): boolean {
  const flat = Math.hypot(keyDir.x, keyDir.z), rise = keyDir.y / flat, dx = keyDir.x / flat, dz = keyDir.z / flat;
  for (let d = 1.5; d < 80; d *= 1.35) if (heightAt(x + dx * d, z + dz * d) > y + 1.2 + rise * d) return true;
  for (const c of COLLIDERS) {
    if (c.r < 1.5) continue;
    const ox = c.x - x, oz = c.z - z, along = ox * dx + oz * dz;
    if (along > 0 && Math.abs(ox * dz - oz * dx) < c.r && 1.2 + rise * along < c.r * 3) return true;
  }
  return false;
}
function updateEyeLight(dt: number): void {
  eyeCheck -= dt;
  if (eyeCheck <= 0) {
    eyeCheck = 0.3;
    eyeWant = Math.max(inShade(B.pos) ? EL.inShade : EL.inSun, shadowAmt(B.pos.x, B.pos.z), 1 - light.day);
    if (notice.at) {
      const p = eyeLight.position, q = notice.at;
      sees.want = losTest(p.x, p.y, p.z, q.x, q.y, q.z, sees.hit, heightAt, 1, -0.15).clear ? 1 : 0;
      sees.power = Math.max(inShade(q) ? 1 : NO.inSun, shadowAmt(q.x, q.z), 1 - light.day);
    }
  }
  eyeK += (eyeWant - eyeK) * Math.min(1, dt * 3);
  bolt.head.updateWorldMatrix(true, false);
  bolt.head.localToWorld(eyeLight.position.set(0, -0.02, 0.5));
  bolt.head.localToWorld(eyeLight.target.position.set(0, -1.1, 1.75));
  eyeLight.intensity = bolt.group.visible ? eyeMax * eyeK : 0;
  eyeLight.angle = EL.angle;
  eyeLight.distance = EL.range;
  // his headlamp is the same light grown strong: from his forehead, ahead of him and a little down
  const h = headlamp.k;
  lampGlow.visible = h > 0.01;
  lampGlow.material.opacity = 0.9 * h;
  eyeLight.color.copy(eyeColor).lerp(lampColor, smooth(0, 0.3, h));
  eyeLight.penumbra = lerp(1, 0.5, h);
  if (h > 0) {
    eyeLight.position.lerp(bolt.head.localToWorld(tmpV.set(0, LAMP.y, LAMP.z + 0.1)), h);
    eyeLight.target.position.lerp(bolt.head.localToWorld(tmpV.set(0, LAMP.y - LAMP.down, LAMP.z + 5)), h);
    eyeLight.intensity = lerp(eyeLight.intensity, LAMP.power, h);
    eyeLight.angle = lerp(EL.angle, LAMP.angle, h);
    eyeLight.distance = lerp(EL.range, LAMP.range, h);
    return;
  }
  // his eyes' light goes there only if nothing stands between; else he just turns his head
  sees.k += (sees.want - sees.k) * Math.min(1, dt * 3);
  const k = notice.k * sees.k;
  if (k < 0.004) return;
  // from the glow before his feet to a narrow light on what he has noticed (in first person, too: it comes from his eyes)
  eyeLight.target.position.lerp(noticed, smooth(0, 0.5, k));
  const d = Math.max(1, eyeLight.position.distanceTo(noticed));
  eyeLight.angle = lerp(EL.angle, Math.atan(NO.spot / d), smooth(0, 0.5, k));
  eyeLight.distance = d * 1.5; // and not on what stands behind it
  eyeLight.intensity = lerp(eyeLight.intensity, NO.power * sees.power * d ** EL.newDecay, k * k);
}
/* ---------- something he has noticed: he keeps his head turned to it, and the light of his eyes lies on it ---------- */
/** The point (world), or null. Set it as long as it holds; he looks when his hands are free and it is before him. */
export const notice = { at: null as THREE.Vector3 | null, k: 0 };
const NO = LIGHTS.notice, noticed = V(0, 0, 0);
/** Whether the light of his eyes can reach it (want, eased: k), and how strong it is there. */
const sees = { want: 0, k: 0, power: 1, hit: losHit() };
/** The way he turns by himself when a scene asks for it (radians, or null). */
let turnWant: number | null = null;
/** Turn him on the spot to a heading; his own steps end it. */
export function turnBolt(face: number): void {
  turnWant = face;
}
function stepNotice(dt: number): void {
  if (turnWant !== null) {
    const d = Math.atan2(Math.sin(turnWant - B.face), Math.cos(turnWant - B.face));
    B.face += d * Math.min(1, dt * 5);
    if (Math.abs(d) < 0.03 || B.moveAmt > 0.1) turnWant = null;
  }
  const p = notice.at;
  let on = false;
  if (p) {
    noticed.copy(p);
    const dx = p.x - B.pos.x, dz = p.z - B.pos.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz) - B.face;
    on = d > NO.near && d < NO.far && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < NO.turn && B.lie < 0.01 && !G.holdKind && !S.carry && !B.carryMesh && !gaze.at;
  }
  notice.k += ((on ? 1 : 0) - notice.k) * Math.min(1, dt * NO.ease);
  if (notice.k < 0.004) notice.k = 0;
}

/** Take a picture without him in it. */
export function withoutBolt<T>(take: () => T): T {
  const shown = boltRoot.visible, eye = eyeLight.intensity;
  boltRoot.visible = false;
  eyeLight.intensity = 0;
  const r = take();
  boltRoot.visible = shown;
  eyeLight.intensity = eye;
  return r;
}

/** Where a carried part sits: on his hands over his head. */
export const carryAnchor = new THREE.Object3D();
carryAnchor.position.set(0, 2.3, 0.1);
bolt.group.add(carryAnchor);
/** Where the part lies strapped on his basket (bolt-load.ts puts it there and turns it for each part). */
export const backSeat = new THREE.Object3D();
/** What Bolt holds in first person: lower right of the view. */
export const fpHold = new THREE.Group();
fpHold.position.set(0.46, -0.5, -1.3);
camera.add(fpHold);

/* ---------- Bolt's state ---------- */
export interface CarryMesh {
  m: THREE.Object3D; // the part
  gl: THREE.Sprite; // its glow
  t: number; // seconds since it was dug up
  from: THREE.Vector3;
}
export interface BoltState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  vy: number;
  ground: boolean;
  face: number; // heading, radians (0 = +z)
  moveAmt: number; // 0..1 of top speed
  walkT: number; // drives the first-person bob (camera/rig.ts); his feet keep their own time
  dustT: number;
  carryMesh: CarryMesh | null;
  lie: number; // 0 upright .. 1 lying on his back (the opening)
  lieTarget: number;
  /** 0..1: a scene has his eyes; null: his own */
  lids: number | null;
  /** a scene's: he sways to his left (radians), lifts the fingers of his right hand, his left boot, is tired (0..1 each) */
  sway: number;
  sign: number;
  boot: number;
  tired: number;
  air: number; // seconds in the air
  stumble: number;
  strikeT: number | null; // wrench strike in progress
  struck: boolean;
  tilt: number; // head tilt ("huh?")
  blinkT: number;
  throwT: number | null; // seconds into a throw (game/throwing.ts)
  heaveT: number | null; // seconds since a scoop of dark sand came up
  load: number; // 0..1 how full the tray on his back is, as it is seen
  gladT: number; // > 0: pleased, he looks up at the ship
  pack: number; // 0..1 how large the basket on his back is
  haul: number; // 0..1 how hard the rake behind him pulls
  work: number | null; // at the workbench: 0 the wrench raised .. 1 on the piece
  proud: boolean; // ... and pleased with what he has made there
  /** he goes down a slope on both feet; and 0..1: he lifts his right hand */
  slide: boolean;
  hail: number;
  /** 0..1: both arms lifted wide before him */
  hug: number;
  /** his right hand lies on something: the wrist and how the hand is turned (world), 0..1 how much */
  palm: { p: THREE.Vector3; q: THREE.Quaternion; k: number };
  mend: Mending | null; // he mends the ship: story/mending.ts moves him, not the player
  hang: THREE.Quaternion | null; // ... and hangs on her hull: his whole turn
}

export const B: BoltState = {
  pos: V(-2.5, 0, 5.5),
  vel: V(0, 0, 0),
  vy: 0,
  ground: true,
  face: Math.PI,
  moveAmt: 0,
  walkT: 0,
  dustT: 0,
  carryMesh: null,
  lie: 0,
  lieTarget: 0,
  lids: null,
  sway: 0,
  sign: 0,
  boot: 0,
  tired: 0,
  air: 0,
  stumble: 0,
  strikeT: null,
  struck: false,
  tilt: 0,
  blinkT: 0,
  throwT: null,
  heaveT: null,
  load: 0,
  gladT: 0,
  pack: 0,
  haul: 0,
  work: null,
  proud: false,
  slide: false,
  hail: 0,
  hug: 0,
  palm: { p: new THREE.Vector3(), q: new THREE.Quaternion(), k: 0 },
  mend: null,
  hang: null,
};

/** Gameplay hooks animateBolt calls (set by the game; the goal text refreshes when a dug-up part reaches his hands). */
export const boltHooks = {
  onCarryStart: (): void => {},
  /** The wrench has hit the ship, at this point (world). */
  onHit: (_at: THREE.Vector3): void => {},
  /** A boot has just taken his weight: world position, heading (0 = +z) and side (+1 his left). */
  onStep: (_x: number, _z: number, _yaw: number, _side: number): void => {},
};

/** His head alone turns to a point for a moment, walking or not: nothing else of him, and no light of his eyes. k 0..1. */
export const glance = { at: V(0, 0, 0), k: 0 };
/** A scene has him look at a point of the world (null: his own ideas). */
export const gaze = { at: null as THREE.Vector3 | null };

const tmpV = V(0, 0, 0), tmpW = V(0, 0, 0), DOWN = V(0, -1, 0);
const look = { yaw: 0, pitch: 0 }, aside = { yaw: 0, pitch: 0, k: 0 };
const input: BoltInput = {
  dt: 0, t: 0, x: 0, y: 0, z: 0, face: 0, vx: 0, vz: 0, vy: 0, ground: true, lie: 0, wait: 0, stumble: 0, tilt: 0, strike: null,
  dig: false, carry: false, reveal: false, look: null, blink: false, heave: null, throw: null, give: false, load: 0, glad: false, pack: 0, haul: 0, work: null, proud: false,
};
bolt.anim.footing = landing;
bolt.anim.onFit = landed;
bolt.anim.onStep = (x, z, yaw, side) => boltHooks.onStep(x, z, yaw, side);

/** Sparks from a point (world). */
function spray(p: THREE.Vector3, n: number, speed: number, life: number): void {
  for (let i = 0; i < n; i++)
    emit(sparks, p.x, p.y, p.z, (Math.random() - 0.5) * speed, 0.6 + Math.random() * speed, (Math.random() - 0.5) * speed, life + Math.random() * life * 1.5, 1.6, 0.9, 0.3);
}

/* ---------- the carried part ---------- */
/** offset: where the part still is on its way from the hole to his hands; spin: the turn it still has; turn: how it was turned when it set out for his basket, seen from there; fresh: a part he has only now, from a save: it is where it belongs at once. */
const held = { m: null as THREE.Object3D | null, offset: V(0, 0, 0), k: 0, spin: 0, turn: new THREE.Quaternion(), fresh: false };
const box = new THREE.Box3(), part = new THREE.Box3(), inv = new THREE.Matrix4(), mm = new THREE.Matrix4();

const backUp = V(0, 1, 0), tmpQ = new THREE.Quaternion();
/** Size of a part without its glow, once per part, so that his hands fit it. */
function measure(m: THREE.Object3D): void {
  held.m = m;
  held.fresh = true;
  m.updateWorldMatrix(true, true);
  inv.copy(m.matrixWorld).invert();
  box.makeEmpty();
  m.traverse((o) => {
    const g = (o as THREE.Mesh).geometry;
    if (!(o as THREE.Mesh).isMesh || !g) return;
    if (!g.boundingBox) g.computeBoundingBox();
    box.union(part.copy(g.boundingBox!).applyMatrix4(mm.multiplyMatrices(inv, o.matrixWorld)));
  });
  const L = bolt.anim.load;
  if (box.isEmpty()) return;
  L.h = Math.min(0.6, Math.max(0.05, -box.min.y));
  L.w = Math.min(0.6, Math.max(0.1, Math.min(box.max.x, -box.min.x))); // the pump's pipe sticks out on one side
}

/** The part floats up out of the hole, then rides on his hands (or in his hand in first person). */
function carryPart(c: CarryMesh, dt: number, t: number, rdt: number): void {
  c.t += rdt;
  if (!S.carry) {
    held.fresh = false;
    const k = Math.min(1, c.t / CARRY.reveal);
    c.m.position.y = c.from.y + Math.sin(k * Math.PI * 0.5) * CARRY.rise;
    c.m.rotation.y += dt * 5;
    if (c.t > CARRY.reveal) {
      S.carry = true;
      c.m.getWorldPosition(held.offset);
      bolt.group.worldToLocal(held.offset).sub(carryAnchor.position);
      held.k = 1;
      held.spin = Math.atan2(Math.sin(c.m.rotation.y), Math.cos(c.m.rotation.y));
      carryAnchor.add(c.m);
      c.m.position.copy(held.offset); // where it is, seen from his hands: from there it may go on to his basket
      c.m.rotation.y = held.spin - B.face;
      c.gl.material.opacity = 0.35;
      boltHooks.onCarryStart();
    }
  }
  if (!S.carry) return;
  const back = strapped(), want = back ? backSeat : cam.fp ? fpHold : carryAnchor;
  if (c.m.parent !== want) {
    if (!cam.fp && !held.fresh && (back || c.m.parent === backSeat)) {
      // onto his back, or from there into his hands: it goes over his head, not through it
      c.m.getWorldPosition(held.offset);
      want.updateWorldMatrix(true, false);
      want.worldToLocal(held.offset);
      held.turn.copy(want.getWorldQuaternion(tmpQ).invert()).multiply(c.m.getWorldQuaternion(tmpQ));
      held.k = 1;
    }
    want.add(c.m);
  }
  held.fresh = !c.m.visible; // out of sight in a movie watched again: afterwards it lies where it lay, and does not fly there
  if (back) {
    held.k = cam.fp ? 0 : Math.max(0, held.k - dt / CARRY.over);
    const k = held.k * held.k * (3 - 2 * held.k);
    c.m.position.copy(held.offset).multiplyScalar(k);
    c.m.position.addScaledVector(backUp.set(0, 1, 0).applyQuaternion(tmpQ.copy(backSeat.quaternion).invert()), CARRY.overUp * Math.sin(Math.PI * k));
    c.m.scale.setScalar(1);
    c.m.quaternion.identity().slerp(held.turn, k);
    c.gl.material.opacity = 0.35 * k;
    return;
  }
  held.k *= Math.exp(-13 * dt);
  if (held.k < 0.002) held.k = 0;
  c.m.position.copy(held.offset).multiplyScalar(cam.fp ? 0 : held.k);
  c.m.scale.setScalar(cam.fp ? 0.5 : 1);
  c.gl.material.opacity = cam.fp ? 0 : 0.35 * (1 - (B.mend?.bring ?? 0)); // the light round it is gone when it sits
  c.m.rotation.set(0, cam.fp ? 0.7 + Math.sin(t * 1.5) * 0.05 : held.spin * held.k + Math.sin(t * 1.5) * 0.06, 0);
}

/* ---------- per frame ---------- */
/** The wrench meets metal: sparks, flash and a warm tonk. */
function hit(): void {
  bolt.tipMarker.getWorldPosition(tmpV);
  spray(tmpV, 30, 2.6, 1);
  flash.position.copy(tmpV);
  flash.intensity = FLASH.strike;
  cue('tonk');
  boltHooks.onHit(tmpV);
}

/** Where he turns his head: a point seen from his own head and heading. */
function lookAt(x: number, y: number, z: number): void {
  look.yaw = Math.max(-1.1, Math.min(1.1, Math.atan2(x, z)));
  look.pitch = Math.max(-0.5, Math.min(0.5, -Math.atan2(y, Math.hypot(x, z))));
}
/** The palm of his right hand (world). */
export function palmOf(o: THREE.Vector3): THREE.Vector3 {
  const h = bolt.anim.joints.HandR;
  return o.set(0, -0.13, 0.02).applyQuaternion(h.q).add(h.p).applyMatrix4(boltRoot.matrix);
}
/** He turns his head to the ship when Mira speaks and he has nothing else to do. */
function listening(hold: typeof G.holdKind): boolean {
  if (speech.who === 'mira' ? speech.t < 0.4 : speech.quiet > 0.6) return false;
  return speech.who !== 'ship' && speech.who !== 'yui' && B.ground && B.moveAmt < 0.05 && B.lie < 0.01 && !hold && !S.carry && G.waitK < 0.05 && Math.hypot(B.pos.x, B.pos.z) > 3;
}

const palmIn = { p: new THREE.Vector3(), q: new THREE.Quaternion(), k: 0 }, palmQ = new THREE.Quaternion();
/** Per-frame animation. dt = physics step (max 0.05 s), t = game time, rdt = real elapsed time. */
export function animateBolt(dt: number, t: number, rdt: number): void {
  const R = bolt, A = R.anim, holdKind = G.holdKind;
  boltRoot.position.copy(B.pos);
  if (B.hang) boltRoot.quaternion.copy(B.hang);
  else boltRoot.rotation.set(0, B.face, 0);
  B.lie += (B.lieTarget - B.lie) * Math.min(1, 2.4 * dt);
  if (B.stumble > 0) B.stumble = Math.max(0, B.stumble - dt * 1.1);
  if (B.tilt > 0) B.tilt = Math.max(0, B.tilt - dt);
  if (B.blinkT > 0) B.blinkT -= dt;
  if (B.gladT > 0) B.gladT -= rdt;
  if (B.heaveT != null && (B.heaveT += dt) > IRON_FEEL.heave) B.heaveT = null;
  if (B.strikeT != null) B.strikeT += dt;
  B.walkT += dt * B.moveAmt * 10.5;
  work.at = !!B.mend && !B.mend.aside;
  const c = B.carryMesh;
  if (c && c.m !== held.m) measure(c.m);
  else if (!c) held.m = null;

  // he glances at the camera now and then
  camera.getWorldPosition(tmpV).sub(B.pos);
  const lx = tmpV.x * Math.cos(B.face) - tmpV.z * Math.sin(B.face), lz = tmpV.x * Math.sin(B.face) + tmpV.z * Math.cos(B.face);
  lookAt(lx, tmpV.y - 1.6, lz);
  stepNotice(dt);
  const sees = notice.k > 0.2 && !gaze.at, glad = B.gladT > 0 && !holdKind, listens = gaze.at !== null || sees || glad || listening(holdKind);
  if (listens) {
    // up at the ship's windows, where a scene has him look, or at what he has noticed
    const at = gaze.at ?? (sees ? noticed : null), hx = (at?.x ?? 0) - B.pos.x, hz = (at?.z ?? 0) - B.pos.z, hy = at?.y ?? heightAt(0, 0) + 8;
    lookAt(hx * Math.cos(B.face) - hz * Math.sin(B.face), hy - B.pos.y - 1.6, hx * Math.sin(B.face) + hz * Math.cos(B.face));
  }

  const I = input;
  I.dt = dt;
  I.t = t;
  I.x = B.pos.x;
  I.y = B.pos.y;
  I.z = B.pos.z;
  I.face = B.face;
  I.vx = B.vel.x;
  I.vz = B.vel.z;
  I.vy = B.vy;
  I.ground = B.ground;
  I.lie = B.lie < 0.004 ? 0 : B.lie;
  I.wait = G.waitK < 0.004 ? 0 : G.waitK;
  I.stumble = B.stumble;
  I.tilt = B.tilt;
  I.strike = B.strikeT;
  I.dig = holdKind === 'dig';
  I.stroke = I.dig && !G.inter?.iron ? G.holdT / needOf() : null;
  I.carry = carriesInArms();
  I.reveal = !!c && !S.carry;
  I.look = listens || B.proud || t % 7 > 4.5 ? look : null;
  if (glance.k > 0) {
    const gx = glance.at.x - B.pos.x, gz = glance.at.z - B.pos.z;
    aside.yaw = Math.max(-1.25, Math.min(1.25, Math.atan2(gx * Math.cos(B.face) - gz * Math.sin(B.face), gx * Math.sin(B.face) + gz * Math.cos(B.face))));
    aside.pitch = Math.max(-0.3, Math.min(0.45, -Math.atan2(glance.at.y - B.pos.y - 1.6, Math.hypot(gx, gz))));
    aside.k = glance.k;
  }
  I.glance = glance.k > 0 ? aside : null;
  I.heave = B.heaveT;
  I.throw = B.throwT;
  I.give = holdKind === 'give';
  I.load = B.load;
  I.pack = B.pack;
  I.haul = B.haul;
  I.work = B.work;
  I.proud = B.proud;
  I.slide = B.slide;
  I.hail = B.hail;
  I.hug = B.hug;
  if (B.palm.k > 0.001) {
    const back = palmQ.copy(boltRoot.quaternion).invert();
    palmIn.p.copy(B.palm.p).sub(boltRoot.position).applyQuaternion(back);
    palmIn.q.copy(back).multiply(B.palm.q);
    palmIn.k = B.palm.k;
    I.palm = palmIn;
  } else I.palm = null;
  I.mend = B.mend;
  I.lids = B.lids;
  I.sway = B.sway;
  I.sign = B.sign;
  I.boot = B.boot;
  I.tired = B.tired;
  I.glad = glad;
  I.blink = B.blinkT > 0 && B.blinkT % 0.32 < 0.12;
  fitPlace(B.pos.x, B.pos.z, B.face);
  lampPlace(B.pos.x, B.pos.z);
  A.stride = B.moveAmt * MOVE.run < 3.6 ? rowStride() : 0;
  A.update(I);
  for (const j of R.joints) {
    j.o.position.copy(j.pose.p);
    j.o.quaternion.copy(j.pose.q);
  }
  boltRoot.updateMatrix();
  R.group.updateMatrix();
  for (let n = 0; n < 3; n++) {
    const p = tmpV.copy((n === 0 ? A.joints.FootL : n === 1 ? A.joints.FootR : A.joints.Hips).p).applyMatrix4(R.group.matrix).applyMatrix4(boltRoot.matrix);
    contacts[n].set(p.x, p.y, p.z, n < 2 ? 0.28 : 0.4);
  }
  carryAnchor.position.copy(A.anchor.p);
  carryAnchor.quaternion.copy(A.anchor.q);

  // eyes
  const E = A.eyes, inf = R.eyes.morphTargetInfluences!, strong = Math.max(1, E.happy + E.worry + E.focus);
  R.eyes.scale.y = lerp(E.open, Math.max(E.open, 0.75), E.happy);
  R.eyes.position.x = E.x;
  R.eyes.position.y = EYE.y + E.y;
  inf[0] = E.happy / strong;
  inf[1] = E.worry / strong;
  inf[2] = E.focus / strong;

  if (B.strikeT != null) {
    if (!B.struck && B.strikeT >= 0.43) {
      B.struck = true;
      hit();
    }
    if (B.strikeT > 1.1) {
      B.strikeT = null;
      B.struck = false;
    }
  }

  // scan beam: from the visor to the spot he digs
  R.beam.visible = A.dig > 0.03 && !c;
  if (R.beam.visible) {
    const h = A.joints.Head, fx = Math.sin(B.face) * 0.8, fz = Math.cos(B.face) * 0.8;
    R.beam.position.set(0, EYE.y - 0.05, 0.42).applyQuaternion(h.q).add(h.p);
    tmpW.set(0, heightAt(B.pos.x + fx, B.pos.z + fz) - B.pos.y - 0.05, 0.8).sub(R.beam.position);
    R.beam.scale.set(1, tmpW.length(), 1);
    R.beam.quaternion.setFromUnitVectors(DOWN, tmpW.normalize());
    R.beam.material.opacity = (0.2 + Math.sin(t * 20) * 0.07) * A.dig;
  }

  // antenna tip: in puzzle 2 it shows the signal (cyan clear, amber muffled); otherwise a slow red blink, and Mira's voice.
  // The two signal colours are deep, so that they do not wash out to white in the tone mapping.
  if (S.p === 2 && !S.gather && !S.found && S.opened) {
    const c2 = sig.clear ? TIP.cyan : TIP.amber;
    R.tipMat.color.copy(c2).multiplyScalar(1 + sig.flash);
    R.tipGlow.material.color.copy(c2);
    R.tipGlow.material.opacity = 0.25 + sig.flash * 0.75;
  } else if (speech.level > 0.01 && speech.place !== 'near') {
    // she speaks over the radio: his antenna answers with a small glow, far less than the ship's (she is the one speaking)
    R.tipMat.color.copy(TIP.amber).multiplyScalar(0.15 + 0.25 * speech.level);
    R.tipGlow.material.color.copy(TIP.amber);
    R.tipGlow.material.opacity = 0.08 + 0.2 * speech.level;
  } else {
    const on = t % 1.2 < 0.6;
    R.tipMat.color.copy(on ? TIP.red : TIP.off);
    R.tipGlow.material.color.copy(TIP.red);
    R.tipGlow.material.opacity = on ? 0.45 : 0.03;
  }
  if (c) carryPart(c, dt, t, rdt);
  const seen = !cam.fp || !!OP.cineCam || (!!OP.pull && OP.pull.u > 0.22);
  bolt.group.visible = seen || casting.all;
  if (casting.unseen !== (casting.all && !seen)) {
    casting.unseen = casting.all && !seen;
    for (const o of [R.eyes, R.beam, R.tipGlow]) o.layers.set(casting.unseen ? 31 : 0);
  }
  updateEyeLight(dt);
}

const TIP = { cyan: new THREE.Color(0.06, 0.85, 1.2), amber: new THREE.Color(1.5, 0.45, 0.04), red: linHex(0xff4d3d), off: linHex(0x3a1210) };
