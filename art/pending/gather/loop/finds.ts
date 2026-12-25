// How Mira finds the four lost parts. Nothing glows by itself: every repair gives the ship one sense back, and that sense finds
// the next one. The lamp on the hull points it out. The parts and the scrap beside them lie there from the start.
import * as THREE from 'three';
import { smooth } from '../core/math';
import { getNode } from '../core/models';
import { V as V3 } from '../core/three-helpers';
import { B } from '../actors/bolt';
import { G, OP, S } from '../game/state';
import { pushing } from '../input/controls';
import { camera, flash, scene } from '../render/renderer';
import { tier } from '../render/quality';
import { dust, emit, sparks } from '../fx/particles';
import { halo } from '../world/halo';
import { COLLIDERS } from '../world/props';
import { ignite, resetIgnite, rocket, setRepairs } from '../world/rocket';
import { heightAt } from '../world/terrain';
import * as snd from '../audio/sfx';
import { combUniforms } from './combtex';
import { blast, ringLeft } from './field';
import { glancing, lookAtFind } from './glance';
import { buildAntenna, buildCore, buildIgniter, buildPump, partGlow } from './parts';
import { L, retarget } from './state';
import { N, PARTS, PART_ORDER, type PartKey } from './table';
import { clearRing, hand } from './throw';
import { gearMat, lampGeometry, partMoundGeometry, scrapGeometry } from './tools';

/* ---------- places ---------- */
export const places = PARTS.map((s) => {
  const p = { x: s.at[0], z: s.at[1] };
  for (let i = 0; i < 40 && COLLIDERS.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.r + 3); i++) {
    const d = Math.hypot(p.x, p.z);
    p.x += (p.x / d) * 0.5;
    p.z += (p.z / d) * 0.5;
  }
  return p;
});
/** The way the ship came down, over three scraps that always lay there. */
const FALL = [{ x: 80, z: -14 }, { x: 73, z: -11.5 }, { x: 64.5, z: -7 }, { x: 55.5, z: -1 }]; // all of it in sight of the lamp, clear of the great rock
const clearOf = (x: number, z: number): { x: number; z: number } => {
  for (const c of COLLIDERS) {
    const d = Math.hypot(x - c.x, z - c.z) || 0.01;
    if (d < c.r + 0.7) (x = c.x + ((x - c.x) / d) * (c.r + 0.7)), (z = c.z + ((z - c.z) / d) * (c.r + 0.7));
  }
  return { x, z };
};
/** The scraps: one behind each part (1.7 m farther out), three on the way of the fall. */
const scraps = [...places.map((p) => { const d = Math.hypot(p.x, p.z); return clearOf(p.x * (1 + 1.7 / d) + 0.35 * (p.z / d), p.z * (1 + 1.7 / d) - 0.35 * (p.x / d)); }), ...FALL.slice(1).map((p) => clearOf(p.x, p.z))];

/* ---------- scrap and mounds ---------- */
const heat = new THREE.InstancedBufferAttribute(new Float32Array(scraps.length), 1), scrapGeo = scrapGeometry(), scrapMat = gearMat.clone();
scrapGeo.setAttribute('aHeat', heat);
scrapMat.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHeat; varying float vHeat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat * step(.5, normal.z);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHeat;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .85, .62) * vHeat;');
};
const scrapMesh = new THREE.InstancedMesh(scrapGeo, scrapMat, scraps.length), partMounds = new THREE.InstancedMesh(partMoundGeometry(), gearMat, places.length);
scrapMesh.name = 'Scrap';
partMounds.name = 'PartMounds';
{
  const o = new THREE.Object3D();
  scraps.forEach((p, i) => {
    o.position.set(p.x, heightAt(p.x, p.z) - 0.1, p.z);
    o.rotation.set(0, Math.atan2(-p.x, -p.z) + [0.2, -0.25, 0.3, -0.2, 0.5, -0.3, 0.2][i]!, [0.1, -0.14, 0.12, -0.08, 0.3, -0.24, 0.16][i]!, 'YXZ');
    o.scale.setScalar(i < 4 ? 1 : 0.86);
    o.updateMatrix();
    scrapMesh.setMatrixAt(i, o.matrix);
    COLLIDERS.push({ x: p.x, z: p.z, r: 0.25 });
  });
  scrapMesh.castShadow = scrapMesh.receiveShadow = partMounds.receiveShadow = true;
  scrapMesh.frustumCulled = partMounds.frustumCulled = false;
  scene.add(scrapMesh, partMounds);
}
const m4 = new THREE.Matrix4();
function drawMounds(): void {
  let n = 0;
  places.forEach((p, i) => { if (!out[i]) partMounds.setMatrixAt(n++, m4.makeRotationY(Math.atan2(-p.x, -p.z)).setPosition(p.x, heightAt(p.x, p.z) - 0.02, p.z)); });
  partMounds.count = n;
  partMounds.visible = n > 0;
  partMounds.instanceMatrix.needsUpdate = true;
}

/* ---------- the parts themselves ---------- */
const partMesh = [buildPump(), buildAntenna(), buildCore(), buildIgniter()], partGl = partMesh.map(partGlow);
// on the phone the small bits of a part cast nothing
if (tier.name === 'phone') for (const m of partMesh) {
  let big = 0;
  const list: THREE.Mesh[] = [];
  m.traverse((o) => (o as THREE.Mesh).isMesh && list.push(o as THREE.Mesh));
  for (const o of list) big = Math.max(big, o.geometry.index?.count ?? 0);
  for (const o of list) o.castShadow = (o.geometry.index?.count ?? 0) === big;
}
/** Dug up already. */
const out = [false, false, false, false];
let carried = -1;
export const carriedName = (): string => (carried >= 0 ? PARTS[carried]!.name : '');
/** A buried part within r of (x, z), or -1. */
export const partNear = (x: number, z: number, r: number): number => places.findIndex((p, i) => !out[i] && Math.hypot(p.x - x, p.z - z) < r);
export function digPart(i: number, x: number, z: number): void {
  const m = partMesh[i]!, gl = partGl[i]!;
  m.position.set(x, heightAt(x, z) + 0.05, z);
  m.rotation.set(0.2, 0.4, 0);
  m.visible = true;
  gl.material.opacity = 0;
  gl.visible = false; // things do not glow by themselves here
  B.carryMesh = { m, gl, t: 0, from: m.position.clone() };
  out[i] = true;
  carried = i;
  drawMounds();
  snd.found();
}

/* ---------- the lamp on its rail ---------- */
const railMesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), gearMat);
const RAIL = 28, rail: THREE.Vector3[] = [];
{
  const hull = getNode<THREE.Mesh>(rocket.inner, 'Rocket_Hull'), side = hull.material as THREE.Material, ray = new THREE.Raycaster(), y = rocket.outer.position.y + 7.7;
  rocket.outer.updateMatrixWorld(true);
  side.side = THREE.DoubleSide;
  // the hull leans: its axis at this height is where rays from all round meet it on average
  let cx = 0, cz = 0;
  for (let k = 0; k < 3; k++) {
    let sx = 0, sz = 0, n = 0;
    rail.length = 0;
    for (let i = 0; i < RAIL; i++) {
      const a = (i / RAIL) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      ray.set(V3(cx + dx * 9, y, cz + dz * 9), V3(-dx, 0, -dz));
      const h = ray.intersectObject(hull, false)[0], r = h ? Math.min(3, Math.hypot(h.point.x - cx, h.point.z - cz)) : 1.6;
      rail.push(V3(cx + dx * (r + 0.42), y, cz + dz * (r + 0.42)));
      sx += cx + dx * r;
      sz += cz + dz * r;
      n++;
    }
    cx = sx / n;
    cz = sz / n;
  }
  side.side = THREE.FrontSide;
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail, true), 40, 0.035, 4, true), c = new Float32Array(g.getAttribute('position').count * 3).fill(0.12);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  railMesh.geometry = g;
  railMesh.name = 'LampRail';
  scene.add(railMesh);
}
const headM = new THREE.Mesh(lampGeometry(), gearMat), lens = new THREE.Mesh(new THREE.CircleGeometry(0.19, 14).translate(0, 0, 0.19), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.6, 1.7) })), lensGlow = halo('#ffd9a0', 1.7, 0);
headM.name = 'HullLamp';
headM.add(lens);
scene.add(headM, lensGlow);
const lampAt = V3(0, 0, 0), look = V3(0, 0, 0), tmp = V3(0, 0, 0), qm = new THREE.Matrix4(), qw = new THREE.Quaternion(), UP = V3(0, 1, 0);
function railAt(a: number, o: THREE.Vector3): THREE.Vector3 {
  const u = (((a / (Math.PI * 2)) % 1) + 1) % 1 * RAIL, i = Math.floor(u);
  return o.lerpVectors(rail[i % RAIL]!, rail[(i + 1) % RAIL]!, u - i);
}
const FOOT = Math.atan2(-9, 8), wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Where it stands on the rail, where its pool lies and wants to be; neck: 0 it hangs .. 1 mended. */
const lamp = { a: FOOT, x: 0, z: 0, k: 1, neck: 0, creakT: 0 };
export const pool = lamp;
const footSpot = (): { x: number; z: number } => ({ x: Math.cos(FOOT) * 4.6, z: Math.sin(FOOT) * 4.6 });

/* ---------- what Mira is looking for ---------- */
/** i: the part she has found (-1 none), t: seconds since she said so; seenIt: the pool has settled on it. */
export const find = { i: -1, /** she has not said so yet */ wait: false, waited: 0, t: 0, settled: false, ping: 0, call: 0, answers: 0, answerT: -1 };
export const findHooks = { /** shown: when the words really appear. may: false to wait, null to drop them. now: at once, over what stands there. */
  say: (_id: string, _text: string, _shown?: () => void, _may?: () => boolean | null): void => {}, now: (_id: string, _text: string): void => {}, installed: (_k: PartKey): void => {} };
const LINE: readonly [string, string][] = [
  ['pump', '首が、なおったわ。落ちるとき、あっちで何か外れたの。'],
  ['antenna', '小さな音がする。方角だけ、分かるの。'],
  ['nav', '呼んでみるね。'],
  ['igniter', '落ちた道が読めた。最後に外れたのが、これ。'],
];
const nextPart = (): number => PART_ORDER.findIndex((_k, i) => !out[i]);
/** What the compass may show: the place, or only its bearing. */
export function mark(): { x: number; z: number; arc: boolean } | null {
  if (find.i < 0 || find.wait || out[find.i]) return null;
  const p = places[find.i]!;
  return { ...p, arc: find.i === 1 && !find.settled && Math.hypot(p.x - B.pos.x, p.z - B.pos.z) > 14 };
}
const coreGlow = halo('#7ef3ff', 1.5, 0);
scene.add(coreGlow);

let blastT = -1, blastR = 0, ring0 = 1, ringT = 0, ringShare = 1;
/** Blow the plain clean again. */
export function burn(): void {
  if (blastT >= 0) return;
  L.burns++;
  blastT = 0;
}
export const burning = (): boolean => blastT >= 0;
/** The bench offers a test fire: the igniter is in, and the last burn's ring is mostly combed. */
export const mayBurn = (): boolean => L.parts.includes('igniter') && blastT < 0 && L.burns > 0 && ringShare < N.burnShare;
function updateBurn(dt: number): void {
  if (blastT < 0) {
    if (L.burns && (ringT -= dt) < 0) (ringT = 3), (ringShare = ringLeft() / ring0);
    return;
  }
  const was = blastT, T0 = 3.2;
  blastT += dt;
  if (was === 0) clearRing(N.blastR);
  if (was < T0 && blastT >= T0) {
    ignite.on = true;
    ignite.t = 0;
    snd.roar(N.burn);
    blastR = N.noComb;
  }
  if (blastT >= T0 && blastR < N.blastR) {
    // the front runs outward over the plain, fast at first
    const r = Math.min(N.blastR, N.noComb + (N.blastR - N.noComb) * smooth(-0.35, 1, (blastT - T0) / N.burn) * 1.12);
    if (r - blastR > 1.2 || r >= N.blastR) {
      blast(blastR, r, L.burns);
      blastR = r;
    }
    const a0 = Math.atan2(B.pos.z, B.pos.x);
    for (let i = 0; i < 5; i++) {
      const a = a0 + (Math.random() - 0.5) * 1.7, x = Math.cos(a) * r, z = Math.sin(a) * r;
      emit(dust, x, heightAt(x, z) + 0.1, z, Math.cos(a) * 9, 0.3 + Math.random() * 0.7, Math.sin(a) * 9, 0.9 + Math.random() * 0.6, 0.72, 0.68, 0.62);
    }
  }
  if (blastT >= T0 + N.burn) {
    ignite.on = false;
    ignite.off = 0.9;
    blastT = -1;
    ring0 = Math.max(1, ringLeft());
    ringShare = 1;
    ringT = 6;
  }
}

/** He has brought a part home: it goes in, and its sense comes back. */
export function installPart(): void {
  const i = carried, s = PARTS[i];
  if (!s) return;
  if (B.carryMesh) B.carryMesh.m.visible = false;
  B.carryMesh = null;
  S.carry = false;
  carried = -1;
  hide();
  L.parts.push(s.key);
  setRepairs(L.parts.map((k) => PART_ORDER.indexOf(k) + 1));
  L.log.push({ key: s.key, name: s.name, t: L.t, bank: L.bank, paid: 0 });
  if (find.i === i) find.i = -1;
  snd.takeTool();
  const say: Record<PartKey, string> = { pump: '電気が、もどった。', antenna: '鉄の声も聞こえる。遠くに、まるい所。', nav: 'かごに、うでを付けられるよ。', igniter: '点火、ためすね。……砂が、飛ぶよ。' };
  findHooks.say('in-' + s.key, say[s.key]);
  if (s.key === 'igniter') burn();
  retarget();
  findHooks.installed(s.key);
}
function hide(): void {
  for (const m of partMesh) {
    if (m.parent !== scene) scene.add(m);
    m.visible = false;
    m.scale.setScalar(1);
  }
}

/** Where the pool should lie now, and how fast it may go there (m/s). */
function wanted(dt: number): { x: number; z: number; v: number } {
  const f = footSpot(), i = find.i;
  if (i < 0 || find.wait || out[i]) return { ...f, v: 14 };
  const p = places[i]!, t = find.t, bd = Math.hypot(p.x - B.pos.x, p.z - B.pos.z);
  find.settled = false;
  if (i === 0) {
    // it lifts and finds Bolt, then runs from him to the place
    if (t < 1.6) return { x: B.pos.x, z: B.pos.z, v: 40 };
    const k = smooth(1.6, 4.6, t);
    if (k >= 1) find.settled = true;
    else if (t - dt < 1.6) (from.x = lamp.x), (from.z = lamp.z);
    return { x: from.x + (p.x - from.x) * k, z: from.z + (p.z - from.z) * k, v: 1e3 };
  }
  if (i === 1) {
    // only the bearing is known: to and fro along it, until his own antenna is near enough
    if (near || bd < 14) {
      near = true;
      find.settled = Math.hypot(lamp.x - p.x, lamp.z - p.z) < 1;
      return { ...p, v: 12 };
    }
    const d = Math.hypot(p.x, p.z), r = 45 + 15 * Math.sin((t / 8) * Math.PI * 2 - 1.2);
    return { x: (p.x / d) * r, z: (p.z / d) * r, v: t < 3 ? 26 : 60 };
  }
  if (i === 2) {
    if (find.answers < 1) return { ...f, v: 14 };
    find.settled = Math.hypot(lamp.x - p.x, lamp.z - p.z) < 1;
    return { ...p, v: 22 };
  }
  // the way of the fall, scrap by scrap
  const way = [...FALL, p], u = Math.min(1, Math.max(0, (t - 0.9) / 4)) * (way.length - 1), n = Math.min(way.length - 2, Math.floor(u)), k = smooth(0.12, 0.88, u - n); // it rests a moment at each scrap
  if (u >= way.length - 1) find.settled = true;
  return { x: way[n]!.x + (way[n + 1]!.x - way[n]!.x) * k, z: way[n]!.z + (way[n + 1]!.z - way[n]!.z) * k, v: t < 0.9 ? 1e4 : 1e3 };
}
let first = false;
const from = { x: 0, z: 0 };
let near = false, still = 0;

export function updateFinds(dt: number): void {
  updateBurn(dt);
  /* --- does she know of the next one? --- */
  const n = nextPart();
  if (find.i >= 0 && out[find.i]) find.i = -1;
  if (find.i < 0 && n >= 0 && !G.benchLook && !S.carry && !B.carryMesh && L.parts.length + (carried >= 0 ? 1 : 0) >= n && !burning() && (L.bought >= PARTS[n]!.after || L.delivered >= PARTS[n]!.grains) && L.bought > 0) {
    // the next sense needs the one before; a part dug up early only leaves its place in the row
    Object.assign(find, { i: n, wait: true, waited: 0, t: 0, settled: false, ping: 1.2, call: 1.0, answers: 0, answerT: -1 });
    near = false;
    // her words, the lamp and the look to the place begin together: at a moment when he stands, or after a while all the same
    findHooks.say('find-' + n, LINE[n]![1], () => {
      if (find.i !== n) return;
      find.wait = false;
      snd.creak();
      if (n === 1) lookAtFind(3.8, 0, () => pool);
      if (n === 2) lookAtFind(3.8, 1.35, () => places[2]!);
      if (n === 3) lookAtFind(5.3, 0, () => (find.t < 0.9 ? FALL[0]! : pool), true);
    }, () => (find.i !== n || out[n] ? null : !G.benchLook && !OP.cineCam && !hand.down && !G.holdKind && !B.carryMesh && (n === 0 || still > 0.25 || find.waited > 12)));
  }
  still = pushing() ? 0 : still + dt;
  if (find.i >= 0) find.wait ? (find.waited += dt) : (find.t += dt);
  const on = find.wait ? -1 : find.i, p = on >= 0 ? places[on]! : null, bd = p ? Math.hypot(p.x - B.pos.x, p.z - B.pos.z) : 99;
  if (on === 1 && (find.ping -= dt) < 0) {
    find.ping = bd < 14 ? 0.7 : 2;
    snd.beep(bd < 14);
  }
  let brighten = 0, answer = 0;
  if (find.answers > 1) first = false;
  if (on === 2 && p) {
    // she calls through the window ring; the core's own little screen answers
    find.call -= dt;
    if (find.call <= 0) {
      find.call = 3;
      find.answerT = 0;
      snd.shipCall();
    }
    if (find.answerT >= 0) {
      const was = find.answerT;
      find.answerT += dt;
      brighten = Math.sin(Math.PI * Math.min(1, find.answerT / 0.9));
      const lag = find.answers < 1 || first ? 0.95 : 0.6; // the first time the picture has to get there
      answer = find.answerT > lag ? Math.sin(Math.PI * Math.min(1, (find.answerT - lag) / 0.9)) : 0;
      if (was < lag && find.answerT >= lag) {
        if (!find.answers) findHooks.now('answer', '……ほら、返事。');
        first = !find.answers;
        find.answers++;
        if (bd < 60) snd.coreAnswer();
      }
    }
  }
  rocket.pg.material.opacity = 0.55 + 0.45 * brighten;
  rocket.pg.scale.setScalar(1.6 + 1.5 * brighten);
  coreGlow.visible = answer > 0.01;
  if (p && coreGlow.visible) {
    coreGlow.position.set(p.x, heightAt(p.x, p.z) + 0.42, p.z);
    coreGlow.material.opacity = answer;
    coreGlow.scale.setScalar(0.9 + (glancing() ? 0.06 : 0.026) * camera.position.distanceTo(coreGlow.position));
  }
  /* --- the pool, the lamp --- */
  const w = wanted(dt), dx = w.x - lamp.x, dz = w.z - lamp.z, d = Math.hypot(dx, dz), step = Math.min(d, w.v * dt);
  if (on === 3 && find.t < 0.9) {
    // the light goes off here and comes on at the edge of the plain
    lamp.k = Math.max(0, lamp.k - dt / 0.35);
    if (lamp.k <= 0) (lamp.x = w.x), (lamp.z = w.z);
  } else {
    lamp.k = Math.min(1, lamp.k + dt / 0.4);
    if (d > 1e-3) (lamp.x += (dx / d) * step), (lamp.z += (dz / d) * step);
  }
  if (on >= 0) lamp.neck = Math.min(1, lamp.neck + dt / 0.8);
  const drift = L.t * (Math.PI * 2) / 6 * 0.5, px = lamp.x + 0.25 * Math.sin(drift), pz = lamp.z + 0.25 * Math.sin(drift * 0.7 + 1), r = Math.hypot(px, pz) || 1;
  const da = wrap(Math.atan2(pz, px) - lamp.a);
  if (Math.abs(da) > 0.5 && (lamp.creakT -= dt) < 0) (lamp.creakT = 2.5), snd.creak();
  else lamp.creakT = Math.max(-0.01, lamp.creakT - dt);
  lamp.a += Math.sign(da) * Math.min(Math.abs(da), (Math.PI / 0.8) * dt * Math.min(1, 0.15 + Math.abs(da)));
  railAt(lamp.a, lampAt);
  const flat = Math.hypot(px - lampAt.x, pz - lampAt.z);
  headM.position.copy(lampAt);
  look.set(px, heightAt(px, pz), pz);
  if (lamp.neck < 1) look.lerp(tmp.set(lampAt.x + (px - lampAt.x) * 0.55, lampAt.y - 6, lampAt.z + (pz - lampAt.z) * 0.55), 1 - lamp.neck);
  headM.quaternion.slerp(qw.setFromRotationMatrix(qm.lookAt(look, lampAt, UP)), Math.min(1, dt * 9)); // +z towards the pool
  const face = V3(0, 0, 1).applyQuaternion(headM.quaternion), toCam = tmp.copy(camera.position).sub(lampAt);
  lensGlow.position.copy(lampAt).addScaledVector(face, 0.35);
  const farCam = tier.name === 'phone' && camera.position.lengthSq() > 21 * 21 && !glancing(); // the phone's draws: from there the lit glass itself is enough
  lensGlow.visible = !farCam;
  railMesh.visible = !farCam;
  lensGlow.material.opacity = 0.65 * lamp.k * smooth(-0.1, 0.7, face.dot(toCam.normalize()));
  lens.visible = lamp.k > 0.3;
  combUniforms.uPool.value.set(px, pz, 3.2, lamp.k);
  // a flat ray draws the pool out, away from the ship
  combUniforms.uPoolDir.value.set((px - lampAt.x) / flat, (pz - lampAt.z) / flat, Math.min(2.2, Math.max(1, Math.hypot(flat, 7) / 9)), (L.t * 4 * Math.PI) / 180);
  /* --- the scrap it rests on shines; Bolt in it has a warm rim --- */
  scraps.forEach((q, i) => {
    const k = (i < 4 ? 2.3 : 3.4) * lamp.k * smooth(3.6, 1.6, Math.hypot(q.x - px, q.z - pz));
    heat.setX(i, heat.getX(i) + (k - heat.getX(i)) * Math.min(1, dt * 6));
  });
  heat.needsUpdate = true;
  const inPool = Math.hypot(B.pos.x - px, B.pos.z - pz) < 3 && r > 6 && !B.work;
  if (inPool && lamp.k > 0.5) {
    flash.position.set(B.pos.x - (px / r) * 1.7, B.pos.y + 2.5, B.pos.z - (pz / r) * 1.7);
    flash.intensity = Math.max(flash.intensity, 7);
    if (B.moveAmt > 0.3 && Math.random() < dt * 14) emit(sparks, B.pos.x + (Math.random() - 0.5), B.pos.y + 0.1 + Math.random() * 0.4, B.pos.z + (Math.random() - 0.5), 0, 0.2 + Math.random() * 0.4, 0, 0.7, 1.1, 0.85, 0.55);
  }
}
export function resetFinds(): void {
  out.fill(false);
  carried = -1;
  blastT = -1;
  ringShare = 1;
  resetIgnite();
  B.carryMesh = null;
  S.carry = false;
  hide();
  setRepairs([]);
  drawMounds();
  Object.assign(find, { i: -1, wait: false, waited: 0, t: 0, settled: false, answers: 0, answerT: -1 });
  Object.assign(lamp, { a: FOOT, ...footSpot(), k: 1, neck: 0, creakT: 0 });
  heat.array.fill(0);
}
/** For checks: put a part into his hands. */
export function grab(i: number): void {
  if (!out[i]) digPart(i, B.pos.x + Math.sin(B.face), B.pos.z + Math.cos(B.face));
}
export const partsLeft = (): number => out.filter((x) => !x).length;
export const isOut = (i: number): boolean => out[i]!;
