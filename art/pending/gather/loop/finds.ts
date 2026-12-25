// How Mira finds the four lost parts. Nothing glows by itself: every repair gives the ship one sense back, and that sense finds
// the next one. She says why she knows; Bolt's own eyes then pick the place out (sight.ts). The parts and the scrap beside them
// lie there from the start.
import * as THREE from 'three';
import { smooth } from '../core/math';
import { V as V3 } from '../core/three-helpers';
import { B } from '../actors/bolt';
import { G, OP, S } from '../game/state';
import { pushing } from '../input/controls';
import { camera, scene } from '../render/renderer';
import { tier } from '../render/quality';
import { dust, emit } from '../fx/particles';
import { halo } from '../world/halo';
import { COLLIDERS } from '../world/props';
import { ignite, resetIgnite, rocket, setRepairs } from '../world/rocket';
import { heightAt } from '../world/terrain';
import * as snd from '../audio/sfx';
import { blast, ringLeft } from './field';
import { glancing, lookAtFind } from './glance';
import { buildAntenna, buildCore, buildIgniter, buildPump, partGlow } from './parts';
import { L, retarget } from './state';
import { N, PARTS, PART_ORDER, type PartKey } from './table';
import { clearRing, hand } from './throw';
import { gearMat, partMoundGeometry, scrapGeometry } from './tools';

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
const FALL = [{ x: 80, z: -14 }, { x: 73, z: -11.5 }, { x: 64.5, z: -7 }, { x: 55.5, z: -1 }]; // clear of the great rock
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
const scrapMesh = new THREE.InstancedMesh(scrapGeometry(), gearMat, scraps.length), partMounds = new THREE.InstancedMesh(partMoundGeometry(), gearMat, places.length);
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

/* ---------- what Mira is looking for ---------- */
/** i: the part she has found (-1 none), t: seconds since she said so; settled: the very place is known, not only the way. */
export const find = { i: -1, /** she has not said so yet */ wait: false, waited: 0, t: 0, settled: false, ping: 0, call: 0, answers: 0, answerT: -1 };
export const findHooks = { /** shown: when the words really appear. may: false to wait, null to drop them. add: a second sentence to the one that stands there. */
  say: (_id: string, _text: string, _shown?: () => void, _may?: () => boolean | null): void => {}, add: (_id: string, _text: string): void => {}, installed: (_k: PartKey): void => {} };
const LINE: readonly [string, string][] = [
  ['pump', '落ちるとき、あっちで何か外れたの。'],
  ['antenna', '小さな音がする。方角だけ、分かるの。'],
  ['nav', '呼んでみるね。'],
  ['igniter', '落ちた道が読めた。最後に外れたのが、これ。'],
];
/** The part she would find next, or -1. */
export const nextPart = (): number => PART_ORDER.findIndex((_k, i) => !out[i]);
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
  const say: Record<PartKey, string> = { pump: '電気が、もどった。', antenna: '鉄の声も聞こえる。遠くに、まるい所。', nav: 'かごに、うでを付けられるよ。通るだけで、わたせるの。', igniter: '点火、ためすね。……砂が、飛ぶよ。' };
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

/** The way of the fall as it is shown, scrap by scrap: t seconds after she said so. It rests a moment at each. */
function trail(t: number): { x: number; z: number } {
  const way = [...FALL, places[3]!], u = Math.min(1, Math.max(0, (t - 0.9) / 4)) * (way.length - 1), n = Math.min(way.length - 2, Math.floor(u)), k = smooth(0.12, 0.88, u - n);
  return { x: way[n]!.x + (way[n + 1]!.x - way[n]!.x) * k, z: way[n]!.z + (way[n + 1]!.z - way[n]!.z) * k };
}
/** Some way out along the bearing of the antenna: all that she can hear is where it comes from. */
const bearing = (): { x: number; z: number } => { const p = places[1]!, d = Math.hypot(p.x, p.z); return { x: (p.x / d) * 45, z: (p.z / d) * 45 }; };
let first = false;
let still = 0;

export function updateFinds(dt: number): void {
  updateBurn(dt);
  /* --- does she know of the next one? --- */
  const n = nextPart();
  if (find.i >= 0 && out[find.i]) find.i = -1;
  if (find.i < 0 && n >= 0 && !G.benchLook && !S.carry && !B.carryMesh && L.parts.length + (carried >= 0 ? 1 : 0) >= n && !burning() && (L.bought >= PARTS[n]!.after || L.delivered >= PARTS[n]!.grains) && L.bought > 0) {
    // the next sense needs the one before; a part dug up early only leaves its place in the row
    Object.assign(find, { i: n, wait: true, waited: 0, t: 0, settled: false, ping: 1.2, call: 1.6, answers: 0, answerT: -1 });
    // first why she remembers it now, by itself: beside the look to the place there is room for one short line
    if (n === 0) findHooks.say('holes', '穴が、ふさがってきたわ。', undefined, () => (find.i === 0 && !out[0] ? true : null));
    // her words and the look to the place begin together: at a moment when he stands, or after a while all the same
    findHooks.say('find-' + n, LINE[n]![1], () => {
      if (find.i !== n) return;
      find.wait = false;
      if (n === 0) lookAtFind(3.8, 0, () => places[0]!);
      if (n === 1) lookAtFind(3.8, 0, bearing);
      if (n === 2) lookAtFind(4.2, 1.95, () => places[2]!);
      if (n === 3) lookAtFind(6.2, 0, () => trail(find.t), true);
    }, () => (find.i !== n || out[n] ? null : !G.benchLook && !OP.cineCam && !hand.down && !G.holdKind && !B.carryMesh && (still > 0.25 || find.waited > 12)));
  }
  still = pushing() ? 0 : still + dt;
  if (find.i >= 0) find.wait ? (find.waited += dt) : (find.t += dt);
  const on = find.wait ? -1 : find.i, p = on >= 0 ? places[on]! : null, bd = p ? Math.hypot(p.x - B.pos.x, p.z - B.pos.z) : 99;
  if (on === 0 || (on === 1 && bd < 14) || (on === 2 && find.answers > 0) || (on === 3 && find.t > 4.9)) find.settled = true;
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
        if (!find.answers) findHooks.add('answer', '……ほら、返事。');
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
}
/** For checks: put a part into his hands. */
export function grab(i: number): void {
  if (!out[i]) digPart(i, B.pos.x + Math.sin(B.face), B.pos.z + Math.cos(B.face));
}
export const partsLeft = (): number => out.filter((x) => !x).length;
export const isOut = (i: number): boolean => out[i]!;
