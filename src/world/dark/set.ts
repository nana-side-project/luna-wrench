// The dark floor of the south crater as a stage of its own (render/stage.ts): while it is on, the plain is not drawn at all. Bolt, the
// camera, his footprints and the dust he throws up come over into it and go back afterwards. The rest of the game talks to `dark`
// and to the few functions below; what light does with what stands here is in shade.ts and beams.ts.
import * as THREE from 'three';
import { angLerp, lerp, smooth } from '../../core/math';
import { V, col, glowSprite } from '../../core/three-helpers';
import { cam } from '../../camera/state';
import { B, bolt, boltRoot } from '../../actors/bolt';
import { prints } from '../../fx/ground-marks';
import { dust, sparks } from '../../fx/particles';
import { place } from '../../game/place';
import { camera, flash, getRenderer, scene as plain } from '../../render/renderer';
import type { Look } from '../../render/post';
import { stage, type Stage } from '../../render/stage';
import { heightAt } from '../terrain';
import { contacts } from '../terrain/mesh-material';
import { sunAt } from '../sky';
import { ANSWER, apart, beamWay, normalOf, trace, way, type Hit, type Turning } from './beams';
import { F, FLOOR_Y, ICE, MIRROR, ROCKS, SHADOW_ENTRY, floorR, keepIn, type P3 } from './plan';
import { darkMaterial, groundGeometry } from './ground';
import { U, groundTile } from './shade';
import { darkSky } from './sky';
import { darkThings, type Mirror } from './things';
import { air, darkAir } from './air';
import { farPose } from './fallen';

/** The hour of the visit: a low evening sun that only touches the rim (docs/design/chapter2.md 3.2). */
export const DARK_TAU = 0.73;

/** Everything about the place that changes. Whoever writes here sees it in the next picture. */
export const dark = {
  /** where the two mirrors on the floor send their light (rad, like B.face) */
  turn: { near: -1.3, far: 2.4 } as Record<Turning, number>,
  /** the far mirror: 0 fallen .. 1 upright */
  up: 0,
  /** 0..1: sun on the way rim -> near mirror, out of the near one, out of the far one */
  on: [1, 1, 0] as [number, number, number],
  /** how clearly each way shows: dust in it. burst: s that thrown sand still flies there */
  shown: [0.26, 0.10, 0.1] as [number, number, number],
  front: [1, 1, 1] as [number, number, number],
  burst: 0,
  /** the ice: s since light reached it (-1: not yet) */
  ice: -1,
  /** 0..1: colour and form won back so far; `won` follows `want` */
  won: 0,
  want: 0,
  /** his lamp: 0..1 */
  lamp: 0,
  lampWant: 0,
  /** turned by a scene instead of his way (rad), or null */
  lampTo: null as number | null,
  /** where it points now (written here, rad) */
  beamYaw: 0,
  /** 0..1: his face shows in the near mirror */
  face: 0,
  /** what stops the light of the near and the far mirror (written here) */
  hit: { near: { len: 0, on: 'none' }, far: { len: 0, on: 'none' } } as Record<Turning, Hit>,
};
/** The far mirror has the sun and passes it on. */
export const linked = (): boolean => dark.up >= 1 && Math.abs(apart(dark.turn.near, ANSWER.near)) < 0.004;

export interface DarkSet extends Stage {
  things: ReturnType<typeof darkThings>;
  air: ReturnType<typeof darkAir>;
}
let set: DarkSet | null = null;
export const darkSet = (): DarkSet => (set ??= build());
export const inDark = (): boolean => stage.now !== null && stage.now === set;

const sunDir = V(0, 0, 0), lampAt = V(0, 0, 0), lampDir = V(0, 0, 1), tmp = V(0, 0, 0), tmp2 = V(0, 0, 0), Z = V(0, 0, 1), q = new THREE.Quaternion(), turnM = new THREE.Matrix4();
let lampYaw = 0, clock = 0;

function build(): DarkSet {
  const scene = new THREE.Scene();
  sunDir.copy(sunAt(DARK_TAU));
  U.uTile.value = groundTile();
  U.uSunDir.value.copy(sunDir);
  U.uIce.value.set(ICE.x, ICE.y + 0.6, ICE.z, 0);
  const ground = new THREE.Mesh(groundGeometry(sunDir), darkMaterial());
  ground.frustumCulled = false;
  const things = darkThings(), a = darkAir();
  scene.add(ground, things.group, darkSky(), a.motes, a.shafts, a.cone, a.steam);

  // Bolt's own lights: starlight, a cool edge from behind that keeps his outline, what his lamp and the mirrors throw back, a beam he stands in
  const hemi = new THREE.HemisphereLight(col('#7f8fe0'), col('#2b2a55'), 0.42), edge = new THREE.DirectionalLight(col('#9db4ff'), 1.5);
  const back = new THREE.PointLight(col('#ffb66b'), 0, 16, 1.4), own = new THREE.PointLight(col('#ffcf96'), 0, 5, 1.6), sun = new THREE.DirectionalLight(col('#ffb05c'), 0), ice = new THREE.PointLight(col('#a8dcff'), 0, 30, 1.2);
  scene.add(hemi, edge, edge.target, back, own, sun, sun.target, ice);
  scene.environmentIntensity = 0.16;
  const lens = glowSprite('#ffdcae', 0.55, 0.9);
  scene.add(lens);

  const look: Look = { exposure: 1.12, amber: 0, bloom: 0.42, bloomThreshold: 0.85 };
  const mirrorTurn = (m: Mirror, into: P3, out: P3): void => {
    const n = normalOf(into, out);
    m.plate.quaternion.setFromUnitVectors(Z, tmp.set(n.x, n.y, n.z));
    // no roll: its lower edge stays level
    const e = new THREE.Euler(-Math.asin(n.y), Math.atan2(n.x, n.z), 0, 'YXZ');
    m.plate.quaternion.setFromEuler(e);
  };
  const ways: P3[] = [way(MIRROR.rim, MIRROR.near), { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 1 }];
  const froms = [MIRROR.rim, MIRROR.near, MIRROR.far], lens_ = [Math.hypot(MIRROR.rim.x - MIRROR.near.x, MIRROR.rim.y - MIRROR.near.y, MIRROR.rim.z - MIRROR.near.z), 1, 1];
  mirrorTurn(things.mirrors.rim, { x: -sunDir.x, y: -sunDir.y, z: -sunDir.z }, ways[0]!);
  const mirrorFace = faceIn(things.mirrors.near, scene, [hemi, edge, back, own, sun, ice]);

  function light(rdt: number): void {
    // the way of the sun
    for (const w of ['near', 'far'] as const) {
      const i = w === 'near' ? 1 : 2, from = MIRROR[w], out = beamWay(w, dark.turn[w]);
      ways[i] = out;
      let hit = trace(from, out, heightAt);
      if (w === 'near' && linked()) hit = { len: Math.hypot(MIRROR.far.x - from.x, MIRROR.far.z - from.z), on: 'none' };
      dark.hit[w] = hit;
      lens_[i] = hit.len;
    }
    mirrorTurn(things.mirrors.near, ways[0]!, ways[1]!);
    const far = things.mirrors.far;
    far.root.quaternion.setFromRotationMatrix(farPose(dark.up, turnM));
    if (dark.up >= 1) {
      mirrorTurn(far, linked() || dark.on[2] > 0 ? ways[1]! : { x: 0, y: 0, z: 1 }, ways[2]!);
      far.plate.quaternion.premultiply(q.copy(far.root.quaternion).invert());
    } else far.plate.quaternion.identity();
    things.mirrors.near.lit.value = dark.on[0] * smooth(0.95, 1, dark.front[0]);
    // before the light stays it flashes there when it passes: here, a little back
    const past = dark.on[2] || dark.up < 1 ? 0 : dark.on[1] * smooth(0.11, 0.03, Math.abs(apart(dark.turn.near, ANSWER.near)));
    things.mirrors.far.lit.value = Math.max(dark.on[2], past);
    things.mirrors.rim.lit.value = 1;
    dark.won += (dark.want - dark.won) * (1 - Math.exp(-rdt * 0.9));
    dark.burst = Math.max(0, dark.burst - rdt);
    const flying = smooth(0, 1.6, dark.burst);
    for (let i = 0; i < 3; i++) {
      const w = ways[i]!, f = froms[i]!, before = i ? smooth(0.97, 1, dark.front[i - 1]!) : 1, on = dark.on[i]! * before;
      U.uFrom.value[i]!.set(f.x + w.x * 0.12, f.y + w.y * 0.12, f.z + w.z * 0.12, on);
      U.uWay.value[i]!.set(w.x, w.y, w.z, lens_[i]! - 0.12);
      const s = Math.min(1.6, dark.shown[i]! + (i ? flying * 1.25 : flying * 0.3));
      air.shown.value.setComponent(i, s);
      air.front.value.setComponent(i, dark.front[i]!);
      U.uSpill.value.setComponent(i, i ? 0.05 + 0.34 * s * dark.front[i]! + 0.25 * dark.won : 0);
      // what the end of it throws back
      const at = lens_[i]! - 0.9, reach = smooth(0.94, 1, dark.front[i]!), k = i === 0 ? 1.5 : i === 1 ? (linked() ? 1.6 : 3.6) : dark.ice >= 0 ? 2.4 : 3.6;
      U.uPool.value[i]!.set(f.x + w.x * at, f.y + w.y * at + (i ? 0.2 : 0), f.z + w.z * at, on * reach * k);
    }
    // the ice
    const t = dark.ice, lit = t < 0 ? 0 : smooth(0, 5, t);
    U.uIceK.value = lit * 1.15;
    U.uIce.value.w = t < 0 ? 0 : 2 + 30 * (1 - Math.exp(-t / 6.5));
    air.steam.value = Math.max(0, t - 1.6);
    a.steam.visible = t > 1.6;
    U.uWon.value = dark.won;
    ice.position.set(ICE.x, ICE.y + 1.6, ICE.z);
    ice.intensity = lit * 16;
  }

  function lamp(rdt: number): void {
    dark.lamp += Math.max(-rdt / 0.6, Math.min(rdt / 0.35, dark.lampWant - dark.lamp));
    let to = dark.lampTo ?? (B.moveAmt > 0.12 ? B.face : cam.yaw + Math.PI);
    const off = Math.atan2(Math.sin(to - B.face), Math.cos(to - B.face));
    to = B.face + Math.max(-1.35, Math.min(1.35, off));
    lampYaw = angLerp(lampYaw, to, 1 - Math.exp(-rdt * 5));
    dark.beamYaw = lampYaw;
    const s = Math.sin(lampYaw), c = Math.cos(lampYaw);
    lampAt.set(B.pos.x + s * 0.34, B.pos.y + 1.62, B.pos.z + c * 0.34);
    lampDir.set(s, -0.13, c).normalize();
    air.him.value.set(B.pos.x, B.pos.y + 1.05, B.pos.z);
    U.uLampAt.value.copy(lampAt);
    U.uLampDir.value.copy(lampDir);
    U.uLamp.value = dark.lamp;
    a.cone.position.copy(lampAt);
    a.cone.quaternion.copy(q.setFromUnitVectors(Z, lampDir));
    a.cone.visible = dark.lamp > 0.01;
    lens.position.copy(lampAt).addScaledVector(lampDir, 0.03);
    const seen = Math.max(0, tmp.copy(camera.position).sub(lampAt).normalize().dot(lampDir));
    lens.material.opacity = dark.lamp * (0.10 + 0.9 * seen);
    lens.scale.setScalar(0.5 + 1.1 * seen);
    lens.visible = dark.lamp > 0.01;
    own.position.copy(lampAt).addScaledVector(lampDir, 1.2);
    own.position.y = B.pos.y + 0.35;
    own.intensity = Math.min(1, dark.lamp * 1.8) * 1.3;
  }

  function onBolt(): void {
    U.uFoot.value.forEach((f, i) => f.copy(contacts[i]!));
    // the edge light stands behind him, seen from the camera, and high
    tmp.copy(B.pos).sub(camera.position).setY(0).normalize();
    edge.position.set(B.pos.x + tmp.x * 6 + tmp.z * 3, B.pos.y + 6, B.pos.z + tmp.z * 6 - tmp.x * 3);
    edge.target.position.copy(B.pos);
    // the strongest lit place near him
    let best = 0, at: THREE.Vector4 = U.uPool.value[0]!;
    for (const p of U.uPool.value) {
      const k = p.w / (3 + tmp.set(p.x, p.y, p.z).distanceToSquared(B.pos));
      if (k > best) (best = k), (at = p);
    }
    back.position.set(at.x, at.y + 0.3, at.z);
    back.intensity = at.w * 4.2;
    // in a beam he is gold from that side
    let gold = 0;
    for (let i = 0; i < 3; i++) {
      const f = U.uFrom.value[i]!, w = U.uWay.value[i]!;
      if (f.w < 0.01) continue;
      tmp.set(w.x, w.y, w.z);
      tmp2.set(B.pos.x - f.x, B.pos.y + 1.0 - f.y, B.pos.z - f.z);
      const along = tmp2.dot(tmp), k = f.w * (1 - smooth(0.55, 1.15, tmp2.addScaledVector(tmp, -along).length())) * smooth(-0.2, 0.4, along) * (along < w.w ? 1 : 0);
      if (k <= gold) continue;
      gold = k;
      sun.position.copy(B.pos).addScaledVector(tmp, -8);
      sun.target.position.copy(B.pos);
    }
    const high = smooth(FLOOR_Y + 12.4, FLOOR_Y + 14.4, B.pos.y); // up on the rim the sun has him
    if (high > gold) {
      gold = high;
      sun.position.copy(B.pos).addScaledVector(sunDir, 8);
      sun.target.position.copy(B.pos);
    }
    sun.intensity = gold * 4.2;
    hemi.intensity = lerp(0.42, 0.75, dark.won) + 0.25 * high;
  }

  return {
    scene, camera, look, things, air: a,
    update(rdt) {
      clock += rdt;
      U.uT.value = clock;
      scene.environment = plain.environment;
      light(rdt);
      lamp(rdt);
      onBolt();
      air.at.value.copy(B.pos).addScaledVector(tmp.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)), 5);
      camera.updateMatrixWorld();
      mirrorFace(dark.face);
    },
  };
}

/** His face in a mirror: the same place seen from behind the glass, with only him in it. Drawn only while it is wanted. */
function faceIn(m: Mirror, scene: THREE.Scene, lights: THREE.Object3D[]): (k: number) => void {
  const LAYER = 5, eye = new THREE.PerspectiveCamera(), n = V(0, 0, 1), at = V(0, 0, 0), p = V(0, 0, 0), dir = V(0, 0, 0), clear = new THREE.Color();
  let map: THREE.WebGLRenderTarget | null = null;
  eye.layers.set(LAYER);
  return (k) => {
    m.face.k.value = k;
    if (k <= 0.001) return;
    if (!map) {
      map = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, samples: 2 });
      m.face.map.value = map.texture;
      bolt.group.traverse((o) => o.layers.enable(LAYER));
      for (const l of lights) l.layers.enable(LAYER);
    }
    m.plate.updateWorldMatrix(true, false);
    at.setFromMatrixPosition(m.plate.matrixWorld);
    n.set(0, 0, 1).transformDirection(m.plate.matrixWorld);
    p.copy(camera.position).sub(at);
    p.addScaledVector(n, -2 * p.dot(n)).add(at);
    camera.getWorldDirection(dir);
    dir.addScaledVector(n, -2 * dir.dot(n)).add(p);
    eye.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    eye.up.addScaledVector(n, -2 * eye.up.dot(n));
    eye.position.copy(p);
    eye.lookAt(dir);
    eye.projectionMatrix.copy(camera.projectionMatrix);
    eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    eye.updateMatrixWorld();
    m.face.m.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    const r = getRenderer(), was = r.getClearAlpha(), shadows = r.shadowMap.needsUpdate;
    r.getClearColor(clear);
    r.setClearColor(0, 0);
    r.shadowMap.needsUpdate = false;
    r.setRenderTarget(map);
    r.clear();
    r.render(scene, eye);
    r.setRenderTarget(null);
    r.setClearColor(clear, was);
    r.shadowMap.needsUpdate = shadows;
  };
}

/* ---------- going there and back ---------- */
const guests: [THREE.Object3D, THREE.Object3D | null][] = [];
export function enterDark(): DarkSet {
  const s = darkSet();
  if (inDark()) return s;
  for (const o of [boltRoot, dust.obj, sparks.obj, prints, flash]) {
    guests.push([o, o.parent]);
    s.scene.add(o);
  }
  stage.now = s;
  place.now = {
    colliders: [
      ...ROCKS.map((r) => ({ x: r.x, z: r.z, r: r.r, h: r.h + 1 })),
      { x: ICE.x, z: ICE.z, r: ICE.pit + 0.1 },
      { x: MIRROR.near.x, z: MIRROR.near.z, r: 0.55 }, { x: MIRROR.far.x, z: MIRROR.far.z, r: 0.75 }, { x: MIRROR.rim.x, z: MIRROR.rim.z, r: 0.5 },
    ],
    keep: keepIn,
    pitch: 0.13,
    lookAbove: 1.45,
    view: clearView,
    gaze: overFloor,
    step: (x, z) => (heightAt(x, z) < FLOOR_Y + 12.4 ? 'stepFrost' : null),
    music: () => (dark.won > 0.45 ? 'lit' : 'well'),
    cold: coldAt,
    dust: [0.2, 0.21, 0.34],
  };
  return s;
}
export function leaveDark(): void {
  if (!inDark()) return;
  for (const [o, home] of guests.splice(0)) home?.add(o);
  stage.now = null;
  place.now = null;
}
/** From the evening sun on the rim down to the floor; it never warms there. */
function coldAt(x: number, z: number): number {
  const y = heightAt(x, z) - FLOOR_Y;
  return Math.round(lerp(-231, -58, smooth(10.5, 14.6, y)));
}
/** 0..1: he is on the way down, neither on the rim nor on the floor. */
const onWay = (): number => smooth(0.8, 4, B.pos.y - FLOOR_Y) * (1 - smooth(13.2, 14.4, B.pos.y - FLOOR_Y));
/** On the way down the view leans out over the edge: the lit mirror and the floor stay in the picture, not a black wall. */
function overFloor(at: THREE.Vector3): void {
  const k = onWay();
  if (k <= 0) return;
  const m = MIRROR.near, dx = m.x - at.x, dz = m.z - at.z, l = Math.hypot(dx, dz) || 1;
  at.set(at.x + (dx / l) * 2.5 * k, at.y - 0.9 * k, at.z + (dz / l) * 2.5 * k);
}
/** The camera stays inside the walls: where one stands behind him it comes nearer instead of climbing it. */
function clearView(want: THREE.Vector3, at: THREE.Vector3): void {
  // on the way down what rises behind him is the way itself: over that it goes, and does not come nearer
  const behind = heightAt(want.x, want.z) + 1.5;
  if (onWay() > 0.05 && behind < at.y + 4.6) return void (want.y = Math.max(want.y, behind));
  for (let k = 1; k > 0.3; k -= 0.06) {
    const x = lerp(at.x, want.x, k), z = lerp(at.z, want.z, k);
    if (heightAt(x, z) < Math.max(want.y, at.y) - 0.4 && heightAt(x, z) < at.y + 2.2) {
      if (k < 1) {
        want.x = x;
        want.z = z;
        want.y = at.y + (want.y - at.y) * k + (1 - k) * 0.9;
      }
      return;
    }
  }
  // his back is against the wall: close over his shoulder, not up on top of it
  want.x = lerp(at.x, want.x, 0.32);
  want.z = lerp(at.z, want.z, 0.32);
  want.y = Math.max(at.y + 1.1, heightAt(want.x, want.z) + 0.5);
}
export { F, SHADOW_ENTRY, floorR };
