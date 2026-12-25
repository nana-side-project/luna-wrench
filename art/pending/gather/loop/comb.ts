// The comb he pulls: grains hop off the soil into the basket as he walks, and now and then it knocks against a buried lump.
import * as THREE from 'three';
import { V as V3 } from '../core/three-helpers';
import { smooth } from '../core/math';
import { B } from '../actors/bolt';
import { S } from '../game/state';
import { dust, emit } from '../fx/particles';
import { wipePrints } from '../fx/ground-marks';
import { scene } from '../render/renderer';
import { heightAt } from '../world/terrain';
import * as snd from '../audio/sfx';
import { bitMat, sendBit, type Goal } from './bits';
import { combUniforms } from './combtex';
import { darkAt, know, stroke, swept } from './field';
import { bodyNode, breatheOut, lampPop, seen, toBasket } from './gear';
import { L, V, cap, full } from './state';
import { N } from './table';
import { combGeometry, combTop, gearMat, lumpGeometry, rodGeometry } from './tools';

export const comb = { x: 0, z: 0, hx: 0, hz: 1, up: 1, rate: 0, streak: 0, quiet: 0, dens: 1, spring: 1, lumpT: 0, darkT: 0, thinT: 0 };
export const combHooks = {
  /** The basket has just become full. */
  filled: (): void => {},
  /** The comb met a lump. */
  lump: (): void => {},
  /** The spring arm will see to a full basket: nothing to warn of. */
  selfThrow: (): boolean => false,
};
const combMesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), gearMat), rod = new THREE.Mesh(rodGeometry(), gearMat), combG = new THREE.Group();
combMesh.castShadow = combMesh.receiveShadow = true;
combMesh.frustumCulled = rod.frustumCulled = false;
combG.add(combMesh);
combG.visible = rod.visible = false;
scene.add(combG, rod);
let barOnly = Infinity;
combMesh.onBeforeShadow = () => combMesh.geometry.setDrawRange(0, barOnly);
combMesh.onAfterShadow = () => combMesh.geometry.setDrawRange(0, Infinity);
let budget = 0, stretch = 1, heave = 0, dropT = 0, edge = 0;
const tmp = V3(0, 0, 0), tmp2 = V3(0, 0, 0), q = new THREE.Quaternion();
const toComb: Goal = (o) => o.set(comb.x, combG.position.y + 0.16, comb.z);

/** The comb as his levels make it. `snap`: it unfolds. */
export function fitComb(snap: boolean): void {
  if (!L.lv.width) return;
  const old = Math.max(0.3, [0.3, 0.8, 1.3, 2.1, 3.4, 5.4][seen.width]!);
  const { g, bar } = combGeometry(L.lv.width, V('teeth'), L.lv.pull);
  combMesh.geometry.dispose();
  combMesh.geometry = g;
  barOnly = L.lv.width >= 4 ? bar : Infinity;
  stretch = snap ? Math.min(0.72, old / V('width')) : 1;
  comb.spring = snap ? 0 : 1;
}
/** The teeth work from the moment of paying: old lines turn dark again where deeper grains are left. */
export function setTeeth(): void {
  know.teeth = V('teeth');
}
export function placeComb(): void {
  comb.hx = Math.sin(B.face);
  comb.hz = Math.cos(B.face);
  comb.x = B.pos.x - comb.hx * 1.15;
  comb.z = B.pos.z - comb.hz * 1.15;
}
export function updateComb(dt: number, busy: boolean): void {
  const w = V('width'), pull = V('pull'), len = L.lv.width >= 4 ? 1.45 : L.lv.width === 3 ? 1.3 : 1.15, dx = B.pos.x - comb.x, dz = B.pos.z - comb.z, d = Math.hypot(dx, dz);
  let got = 0;
  if (d > 6) placeComb();
  // on the soil, or lifted: in the air, basket full, by choice, at the bench, while it empties
  const down = w > 0 && !busy && B.ground && !full() && !L.lifted && Math.hypot(comb.x, comb.z) > N.noComb;
  comb.up += ((down ? 0 : 1) - comb.up) * Math.min(1, dt * (down ? 16 : 9));
  combUniforms.uTeeth.value += (know.teeth - combUniforms.uTeeth.value) * Math.min(1, dt * 2);
  if (d > len) {
    const nx = dx / d, nz = dz / d, x1 = B.pos.x - nx * len, z1 = B.pos.z - nz * len, L0 = Math.hypot(x1 - comb.x, z1 - comb.z);
    if (down && comb.up < 0.45 && L0 > 1e-3) {
      stroke(comb.x, comb.z, comb.hx, comb.hz, x1, z1, nx, nz, w, pull, cap() - L.bag);
      got = swept.got;
      wipePrints(comb.x, comb.z, -nz, nx, w / 2, Math.max(0.25, L0));
      const dn = swept.got / Math.max(0.02, swept.area);
      comb.dens += (dn - comb.dens) * Math.min(1, dt * 0.6);
      if (swept.dark > swept.area * 0.4) comb.darkT += dt;
    }
    comb.x = x1;
    comb.z = z1;
    comb.hx = nx;
    comb.hz = nz;
  }
  if (got > 0) take(got);
  const moving = B.moveAmt > 0.25;
  comb.rate += (got / Math.max(dt, 1e-3) - comb.rate) * Math.min(1, dt * 8);
  comb.quiet = got > 0 ? 0 : comb.quiet + dt;
  comb.streak = comb.quiet > 0.6 ? 0 : comb.streak + dt;
  if (comb.up < 0.4 && moving) {
    L.combT += dt;
    comb.lumpT += dt;
    comb.thinT = comb.dens < 0.35 ? comb.thinT + dt : 0;
  }
  // grains hop off the soil: a run of them on dark iron soil, hardly one a second on the pale
  const rich = Math.min(1, comb.rate / 9);
  budget = Math.min(8, budget + dt * Math.min(60, comb.rate * (0.8 + 2 * rich)));
  if (got > 0)
    while (budget >= 1 && swept.n) {
      budget--;
      const i = Math.floor(Math.random() * swept.n), x = swept.x[i]!, z = swept.z[i]!, big = Math.max(0, 1 - (L.lv.width - 1) * 0.4);
      // the first, narrow tools lift few grains: they are drawn larger and hop higher, so each one is seen; what the magnets draw slides in low
      if (swept.side[i]) sendBit(x, heightAt(x, z) + 0.03, z, toBasket, 0.75 + Math.random() * 0.14, 0.05, 0.034 + 0.01 * rich, toComb);
      else sendBit(x, heightAt(x, z) + 0.03, z, toBasket, 0.62 + 0.16 * big + Math.random() * 0.14, 0.14 + 0.16 * big + Math.random() * 0.3, 0.026 + 0.017 * rich + 0.016 * big + 0.01 * Math.min(2, Math.log10(1 + comb.rate)) * (1 - big), toComb);
    }
  if (got > 0 && Math.random() < dt * 5 * w) {
    const s = (Math.random() - 0.5) * w;
    emit(dust, comb.x - comb.hz * s, combG.position.y + 0.05, comb.z + comb.hx * s, B.vel.x * 0.12, 0.25 + Math.random() * 0.3, B.vel.z * 0.12, 0.9 + Math.random() * 0.5, 0.6, 0.57, 0.53);
  }
  if (comb.lumpT > N.lumpEvery && comb.up < 0.3 && moving && !S.carry && Math.hypot(comb.x, comb.z) > 9 && Math.hypot(comb.x - N.bench[0], comb.z - N.bench[1]) > 4) { // beside the bench it would take over the button
    comb.lumpT = 0;
    findLump();
  }
  // full: the comb rides high and grains keep dropping off the basket while he walks
  const over = full() && w > 0;
  heave += ((over ? 1 : 0) - heave) * Math.min(1, dt * 5);
  if (over && moving && !combHooks.selfThrow() && (dropT -= dt) < 0) {
    dropT = 0.4;
    toBasket(tmp);
    const g = V3(tmp.x + (Math.random() - 0.5) * 0.7, 0, tmp.z + (Math.random() - 0.5) * 0.7);
    g.y = heightAt(g.x, g.z);
    sendBit(tmp.x, tmp.y, tmp.z, (o) => o.copy(g), 0.8, 0.3, 0.05);
  }
  filings(dt);
  snd.sandLevel(comb.quiet < 0.14 && rich > 0.12 ? comb.rate : 0, comb.streak, dt);
  /* --- what is seen --- */
  combG.visible = rod.visible = seen.width > 0 && B.lie < 0.1;
  if (!combG.visible) return;
  comb.spring = Math.min(1, comb.spring + dt / 0.38);
  const u = comb.spring, open = 1 + (stretch - 1) * (1 - u) ** 3 + 0.12 * Math.sin(u * Math.PI) * (1 - u);
  const lx = -comb.hz, lz = comb.hx, h = w * 0.42, y0 = heightAt(comb.x, comb.z), yl = heightAt(comb.x + lx * h, comb.z + lz * h), yr = heightAt(comb.x - lx * h, comb.z - lz * h);
  const shake = got > 0 ? Math.sin(L.t * 47) * 0.006 : 0;
  combG.position.set(comb.x, Math.max(y0, (yl + yr) / 2) + (0.36 + 0.34 * heave) * comb.up + shake, comb.z);
  combG.rotation.set(0, Math.atan2(comb.hx, comb.hz), 0);
  combG.rotateZ(Math.atan2(yr - yl, 2 * h) * (1 - comb.up * 0.5)); // +x is Bolt's left
  combG.rotateX((-0.5 - 0.45 * heave) * comb.up);
  combG.rotateZ(0.16 * heave * comb.up * Math.min(1, 1.6 / w));
  combMesh.scale.set(open, 1, 1);
  tmp.set(0, combTop(seen.width, seen.teeth + 1), 0.02).applyEuler(combG.rotation).add(combG.position);
  tmp2.set(0, 0.16, -0.4).applyQuaternion(bodyNode.getWorldQuaternion(q)).add(bodyNode.getWorldPosition(rod.position));
  rod.position.copy(tmp);
  rod.scale.set(1, 1, tmp.distanceTo(tmp2));
  rod.lookAt(tmp2);
}
/** Grains come into the basket. */
export function take(n: number): void {
  const C = cap(), before = Math.floor((L.bag / C) * 10 + 1e-6);
  L.bag += n;
  L.raw += n;
  const now = Math.min(10, Math.floor((L.bag / C) * 10 + 1e-6));
  if (now > before) {
    // a basket that fills in a few seconds would play a run of notes without end: then only its middle is heard
    const quick = C / Math.max(1, comb.rate) < 8;
    if (!quick) snd.lampNote(now);
    else if (now >= 5 && before < 5) snd.lampNote(5, 0.55);
    lampPop[now - 1] = 1;
  }
  if (full() && before < 10) {
    breatheOut();
    combHooks.filled();
    if (combHooks.selfThrow()) return;
    snd.fullNote();
    toBasket(tmp);
    const p = tmp.clone();
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * 6.28, r = 0.5 + Math.random() * 0.5, g = V3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r);
      g.y = heightAt(g.x, g.z);
      sendBit(p.x, p.y, p.z, (o) => o.copy(g), 0.9 + Math.random() * 0.4, 0.35, 0.035);
    }
  }
}

/* ---------- iron filings: they stand up before him, lean to his hand and fall back ---------- */
const met = { wasDark: true, t: 0 };
let fil = 0;
function filings(dt: number): void {
  // until the first dig in black soil; after that only on the first step onto a new streak
  const x = B.pos.x + Math.sin(B.face) * 1.2, z = B.pos.z + Math.cos(B.face) * 1.2, dark = darkAt(x, z);
  if (dark && !met.wasDark) met.t = 1.6;
  if (dark !== met.wasDark) edge += dt;
  if (edge > 0.5 || dark) (met.wasDark = dark), (edge = 0);
  met.t -= dt;
  if (L.darkDigs && met.t < 0) return;
  fil = Math.min(3, fil + dt * 15);
  while (fil >= 1) {
    fil--;
    const a = B.face + (Math.random() - 0.5) * 2.2, d = 0.8 + Math.random() * 1.7, px = B.pos.x + Math.sin(a) * d, pz = B.pos.z + Math.cos(a) * d;
    if (!darkAt(px, pz)) continue;
    const gx = px + (B.pos.x - px) * 0.05, gz = pz + (B.pos.z - pz) * 0.05, y = heightAt(px, pz);
    sendBit(px, y - 0.01, pz, (o) => o.set(gx, y - 0.02, gz), 1.35 + Math.random() * 0.4, 0.05 + Math.random() * 0.05, 0.026);
  }
}

/* ---------- lumps: the comb knocks against something ---------- */
const MOUNDS = 12;
export const mounds: THREE.Vector3[] = [];
const moundMesh = new THREE.InstancedMesh(lumpGeometry(), gearMat, MOUNDS), m4 = new THREE.Matrix4();
moundMesh.frustumCulled = false;
moundMesh.castShadow = moundMesh.receiveShadow = true;
moundMesh.name = 'Lumps';
scene.add(moundMesh);
export function drawMounds(t = 0): void {
  mounds.forEach((p, i) => {
    // it trembles a little while he is near
    const near = smooth(6, 4, Math.hypot(p.x - B.pos.x, p.z - B.pos.z));
    moundMesh.setMatrixAt(i, m4.makeRotationY(p.x * 7).setPosition(p.x, p.y + 0.01 * near * Math.sin(t * 9 + p.z), p.z));
  });
  moundMesh.count = mounds.length;
  moundMesh.visible = mounds.length > 0;
  moundMesh.instanceMatrix.needsUpdate = true;
}
drawMounds();
export function addLump(x: number, z: number): void {
  if (mounds.length >= MOUNDS) mounds.shift();
  mounds.push(V3(x, heightAt(x, z), z));
}
function findLump(): void {
  addLump(comb.x, comb.z);
  const y = heightAt(comb.x, comb.z);
  snd.kotsun();
  B.stumble = 0.55; // he leans back
  B.vel.multiplyScalar(0.35);
  for (let i = 0; i < 12; i++) emit(dust, comb.x, y + 0.1, comb.z, (Math.random() - 0.5) * 1.6, 0.4 + Math.random(), (Math.random() - 0.5) * 1.6, 1.2, 0.7, 0.66, 0.6);
  combHooks.lump();
}
/** The nearest buried lump the comb has marked. */
export function lumpAt(x: number, z: number, r: number): { x: number; z: number } | null {
  const o = mounds.find((k) => Math.hypot(k.x - x, k.z - z) < r);
  return o ? { x: o.x, z: o.z } : null;
}
export function resetComb(): void {
  Object.assign(comb, { up: 1, rate: 0, streak: 0, quiet: 9, dens: 1, spring: 1, lumpT: 0, darkT: 0, thinT: 0 });
  mounds.length = 0;
  heave = 0;
  met.wasDark = true;
  setTeeth();
  combUniforms.uTeeth.value = know.teeth;
  combMesh.visible = true;
  bitMat.emissive.setRGB(0.1, 0.055, 0.028);
}
