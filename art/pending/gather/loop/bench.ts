// The workbench: first a heap of torn hull, then a place to work at. Bolt walks up to it, the picture turns to him, and what is
// chosen in the menu he hammers together: ba, ba, ba-ba-batt, click, hands on his hips.
import * as THREE from 'three';
import { angLerp, smooth } from '../core/math';
import { V as V3, canvasTex } from '../core/three-helpers';
import { B, bolt } from '../actors/bolt';
import { cam } from '../camera/state';
import { G, OP, reduced } from '../game/state';
import { FLASH, camera, flash, scene } from '../render/renderer';
import { tier } from '../render/quality';
import { dust, emit, sparks } from '../fx/particles';
import { COLLIDERS } from '../world/props';
import { halo } from '../world/halo';
import { heightAt } from '../world/terrain';
import * as snd from '../audio/sfx';
import { sendBit } from './bits';
import { fitComb, setTeeth } from './comb';
import { seen, spot, wear } from './gear';
import { portFrom } from './ship';
import { mayBurn } from './finds';
import { L, buyLine, canBuy, isMax, price, ready } from './state';
import { KEYS, LINES, N, type LineKey } from './table';
import { BENCH_TOP, FLAMES, PILE_FLAME, benchGeometry, gearMat, merge, pileGeometry, tokenGeometry, tokensGeometry } from './tools';

const [BX, BZ] = N.bench, R0 = Math.hypot(BX, BZ), OX = BX / R0, OZ = BZ / R0, FACE = Math.atan2(OX, OZ), WORK = 1.55;
export const benchAt = V3(BX, heightAt(BX, BZ), BZ);
export const benchDist = (): number => Math.hypot(B.pos.x - BX, B.pos.z - BZ);
COLLIDERS.push({ x: BX, z: BZ, r: 0.9 });
/** open: the menu is up. */
export const bench = { open: false, first: false, lit: 0, unusedT: 0 };
export const benchHooks = { opened: (): void => {}, closed: (): void => {}, fitted: (_k: LineKey): void => {}, stood: (): void => {} };

/* ---------- the object ---------- */
const grp = new THREE.Group();
grp.position.copy(benchAt);
grp.rotation.y = FACE;
scene.add(grp);
/** The bench's own paint: it thins out, dot by dot, when it stands between the viewer and Bolt. */
const uFade = { value: 1 }, benchMat = gearMat.clone();
benchMat.onBeforeCompile = (sh) => {
  sh.uniforms.uFade = uFade;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFade;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    if (uFade < .99) {
      vec2 fP = floor(mod(gl_FragCoord.xy, 4.)), fA = mod(fP, 2.), fB = floor(fP / 2.);
      if ((4. * mod(2. * fA.x + 3. * fA.y, 4.) + mod(2. * fB.x + 3. * fB.y, 4.) + .5) / 16. > uFade) discard;
    }`);
};
const pileMesh = new THREE.Mesh(pileGeometry(), benchMat), table = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), benchMat), piece = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), gearMat.clone());
table.name = 'Bench';
for (const m of [pileMesh, table]) m.receiveShadow = true;
pileMesh.castShadow = table.castShadow = true;
piece.frustumCulled = false;
piece.visible = false;
grp.add(pileMesh, table);
scene.add(piece);
let steps: number[] = [];
const flames = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 8, 6).scale(1, 1.25, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 2.0, 0.75) }), 3), fk = [0, 0, 0], m4 = new THREE.Matrix4(), sc = V3(1, 1, 1), q0 = new THREE.Quaternion(), p0 = V3(0, 0, 0);
flames.frustumCulled = false;
grp.add(flames);
/** A steady haze round the flames, never smaller than a few pixels: this is what is seen from afar. */
const haze = halo('#ffae55', 1, 0);
haze.renderOrder = 5;
grp.add(haze);
/** The lantern's light on the bench: a warm patch on the ground, drawn, not a lamp of its own. */
const patch = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2, 8, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 8; i++) r.addColorStop(i / 8, `rgba(255,255,255,${(0.5 * (1 - i / 8) ** 2).toFixed(3)})`);
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
}), color: new THREE.Color(1, 0.62, 0.28), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
{
  const p = patch.geometry.getAttribute('position'), c = Math.cos(FACE), s = Math.sin(FACE);
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(BX + p.getX(i) * c + p.getZ(i) * s, BZ - p.getX(i) * s + p.getZ(i) * c) - benchAt.y + 0.03);
  patch.position.set(-0.5, 0, 0);
}
grp.add(patch);
let bare: THREE.BufferGeometry | null = null;
function dress(): void {
  table.visible = L.benchUp;
  pileMesh.visible = !L.benchUp;
  if (!L.benchUp) return;
  const g = benchGeometry(Math.max(0, L.parts.length - 1));
  bare = g.g;
  steps = g.steps;
  hang();
}
/** Bench and tokens as one mesh. */
function hang(): void {
  if (!L.benchUp || !bare) return;
  const g = tokensGeometry(KEYS.map((k) => seen[k]), KEYS.map((k) => LINES[k].cost.length));
  table.geometry.dispose();
  table.geometry = g ? merge([bare.clone(), g]) : bare.clone();
}
export const refreshBench = dress;
/** 1 solid .. 0.2 thinned out. */
export const benchFade = (): number => uFade.value;

/* ---------- open and close ---------- */
const kept = { yaw: 0, fp: false }, shot = { pos: V3(0, 0, 0), look: V3(0, 0, 0), exact: true, fov: 42 };
let walk = 1, a0 = 0, r0 = 0, homeFace = 0;
/** Where the picture is taken from: turned so far from straight outside, so far off, so far outside the bench's middle. */
export const SIDE = { a: 1.0, d: 7.2, o: 1.7 };
let left = 0.37, leftW = 0;
/** The panel's left edge as a share of the window. */
function panelLeft(): number {
  if (leftW !== innerWidth) {
    const e = document.getElementById('bench')!;
    leftW = innerWidth;
    left = (innerWidth - e.offsetWidth - parseFloat(getComputedStyle(e).right || '12')) / innerWidth;
  }
  return left;
}
/** Bench and Bolt in the left part of the picture, the ship behind them, the menu on the right. */
function setShot(): void {
  const s = Math.sin(SIDE.a), c = Math.cos(SIDE.a), dx = OX * c - OZ * s, dz = OX * s + OZ * c, d = SIDE.d + (innerWidth < 780 ? 0.5 : 0), asp = camera.aspect, x = BX + OX * SIDE.o + dx * d, z = BZ + OZ * SIDE.o + dz * d;
  shot.pos.set(x, Math.max(benchAt.y, heightAt(x, z)) + 2.05, z);
  // the bench is to stand in the middle of the free left part: turn the view to the right of it
  const free = bench.open ? Math.max(0.3, Math.min(0.46, panelLeft())) : 1, th = Math.atan((1 - free) * Math.tan((shot.fov * Math.PI) / 360) * asp), hx = -dx, hz = -dz;
  const rx = hx * Math.cos(th) - hz * Math.sin(th), rz = hx * Math.sin(th) + hz * Math.cos(th);
  shot.look.set(x + rx * d, benchAt.y + 1.35, z + rz * d);
}
const ease = (): void => {
  if (reduced()) return;
  OP.ease = { t: 0, dur: N.camEase, pos: camera.position.clone(), q: camera.quaternion.clone() };
};
export function openBench(): void {
  if (bench.open || !L.benchUp) return;
  bench.open = true;
  L.used = true;
  L.opens++;
  if (OP.cineCam !== shot) (kept.yaw = cam.yaw), (kept.fp = cam.fp);
  ease();
  cam.fp = false;
  setShot();
  OP.cineCam = shot;
  G.benchLook = true;
  B.vel.set(0, 0, 0);
  if (benchDist() > WORK + 0.1) walk = 0;
  a0 = Math.atan2(B.pos.z - BZ, B.pos.x - BX);
  r0 = benchDist();
  homeFace = B.face;
  snd.menuTick();
  benchHooks.opened();
}
/** A build that is paid for is finished in a moment, never lost. */
export function closeBench(): void {
  if (!bench.open) return;
  bench.open = false;
  rush();
  ease();
  OP.cineCam = null;
  OP.snap = true;
  cam.fp = kept.fp;
  cam.yaw = kept.yaw;
  G.benchLook = false;
  B.proud = false;
  B.face = homeFace;
  benchHooks.closed();
}

/* ---------- building ---------- */
interface Job { k: LineKey | 'bench'; t: number; len: number; hits: readonly number[]; fit: number; end: number; n: number; done: boolean }
const LONG = [0.2, 0.42, 0.6, 0.75, 0.87, 0.97, 1.05, 1.12, 1.18] as const, SHORT = [0.12, 0.28, 0.41, 0.51, 0.59] as const;
/** Every line has its own stuff and its own beat, all of the same length: wood, spring wire, light metal, iron. */
const STUFF: Record<LineKey, snd.Stuff> = { width: 'iron', basket: 'wood', throw: 'spring', legs: 'spring', teeth: 'light', pull: 'iron', aim: 'light', auto: 'spring' };
const BEAT: Record<snd.Stuff, readonly number[]> = {
  iron: LONG,
  wood: [0.2, 0.34, 0.6, 0.74, 0.9, 0.98, 1.06, 1.12, 1.18],
  spring: [0.2, 0.46, 0.56, 0.66, 0.88, 0.96, 1.04, 1.11, 1.18],
  light: [0.18, 0.31, 0.44, 0.57, 0.8, 0.88, 0.96, 1.07, 1.18],
};
const queue: Job[] = [];
let pose = 0, poses = 0;
/** After the snap he turns his back a moment, so that the new piece is seen; `shine`: how bright it still is. */
const SHOW = 0.45;
let shine = 0, shown: LineKey = 'width';
export const building = (): LineKey | null => (queue[0] && queue[0].k !== 'bench' && !queue[0].done ? queue[0].k : null);
export const buildShare = (): number => (queue[0] ? Math.min(1, queue[0].t / queue[0].fit) : 0);
export const waiting = (): LineKey[] => queue.filter((j, i) => i > 0 && j.k !== 'bench').map((j) => j.k as LineKey);
export const working = (): boolean => queue.length > 0 || pose > 0;
function add(k: Job['k']): void {
  const next = queue.length > 0 || pose > 0, hits = reduced() ? LONG.slice(0, 3) : k === 'bench' ? LONG : next ? SHORT : BEAT[STUFF[k]];
  pose = 0;
  B.proud = false;
  queue.push({ k, t: 0, len: 0, hits, fit: k === 'bench' ? 1.25 : next ? 0.86 : 1.3, end: k === 'bench' ? N.pileBuild : (next ? 0.86 : 1.3) + SHOW, n: 0, done: false });
}
export function buildBench(): void {
  if (L.benchUp || queue.length) return;
  L.benchUp = true;
  dress();
  table.geometry.setDrawRange(0, 0);
  pileMesh.visible = true;
  add('bench');
  a0 = Math.atan2(B.pos.z - BZ, B.pos.x - BX);
  r0 = benchDist();
  walk = 0;
  G.benchLook = true;
  kept.yaw = cam.yaw;
  kept.fp = cam.fp;
  ease();
  cam.fp = false;
  setShot();
  OP.cineCam = shot;
  snd.softPour();
}
/** Pay and set to work. */
export function buildLine(k: LineKey): boolean {
  if (!canBuy(k)) return false;
  const free = !price(k);
  if (!buyLine(k)) return false;
  if (k === 'teeth') setTeeth();
  add(k);
  if (!free) {
    snd.softPour();
    const from = portFrom(B.pos.x, B.pos.z, V3(0, 0, 0));
    for (let i = 0; i < 14; i++) sendBit(from.x, from.y, from.z, plate, 0.45 + i * 0.028, 1.1 + Math.random() * 0.6, 0.05);
  }
  return true;
}
/** Along the bench: towards the camera, so that the piece is seen beside him. */
const PLATE = 0.42;
const plate = (o: THREE.Vector3): THREE.Vector3 => grp.localToWorld(o.set(PLATE, BENCH_TOP + 0.06, 0.2));
function fit(j: Job): void {
  if (j.done) return;
  j.done = true;
  piece.visible = false;
  if (j.k === 'bench') {
    pileMesh.visible = false;
    table.geometry.setDrawRange(0, Infinity);
    hang();
    snd.snapOn();
    for (let i = 0; i < 22; i++) emit(dust, BX + (Math.random() - 0.5) * 2, benchAt.y + 0.1, BZ + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.6, 0.3 + Math.random() * 0.7, (Math.random() - 0.5) * 1.6, 1.3, 0.72, 0.68, 0.62);
    return;
  }
  wear(j.k, true);
  if (j.k === 'width' || j.k === 'teeth' || j.k === 'pull') fitComb(true);
  hang();
  snd.snapOn();
  shown = j.k;
  shine = isMax(j.k) && seen[j.k] === L.lv[j.k] ? 1.6 : 1;
  if (shine > 1) {
    // at its highest: one deep bell, and a glint that hangs over the piece
    snd.maxBell();
    spot(j.k, goal);
    for (let i = 0; i < 12; i++) emit(sparks, goal.x + (Math.random() - 0.5) * 0.7, goal.y + Math.random() * 0.6, goal.z + (Math.random() - 0.5) * 0.7, 0, 0.12 + Math.random() * 0.2, 0, 1.1 + Math.random() * 0.5, 1.5, 1.15, 0.6);
  }
  benchHooks.fitted(j.k);
}
/** Finish all that lies on the bench now. */
export function rush(): void {
  if (queue[0]?.k === 'bench') return;
  for (const j of queue) fit(j);
  queue.length = 0;
  B.work = null;
}
const tip = V3(0, 0, 0), goal = V3(0, 0, 0);
function step(j: Job, dt: number): void {
  j.t += dt;
  // the wrench: up quickly, down on the beat
  const next = j.hits[j.n], prev = j.n ? j.hits[j.n - 1]! : 0;
  if (j.done) return void (B.work = null);
  B.work = next == null ? Math.max(0, 1 - (j.t - prev) * 5) : j.t < prev + (next - prev) * 0.45 ? 1 - smooth(0, 0.45, (j.t - prev) / (next - prev)) : smooth(0.55, 1, (j.t - prev) / (next - prev));
  if (next != null && j.t >= next) {
    j.n++;
    snd.benchTap(j.n + (9 - j.hits.length), j.k === 'bench' ? 'iron' : STUFF[j.k]);
    if (j.k === 'bench') {
      const a = (j.n / j.hits.length) * 6.28;
      tip.set(BX + Math.cos(a) * 0.7, benchAt.y + 0.5 + Math.random() * 0.7, BZ + Math.sin(a) * 0.5);
      table.geometry.setDrawRange(0, steps[Math.min(steps.length - 1, Math.round((steps.length * j.n) / j.hits.length) - 1)] ?? 0);
      const pg = pileMesh.geometry.getAttribute('position').count;
      pileMesh.geometry.setDrawRange(0, Math.floor((pg * (1 - j.n / j.hits.length)) / 3) * 3);
      for (let i = 0; i < 5; i++) emit(dust, tip.x, benchAt.y + 0.1, tip.z, (Math.random() - 0.5) * 1.3, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 1.3, 1, 0.7, 0.66, 0.6);
    } else plate(tip).y += 0.08;
    for (let i = 0; i < 5; i++) emit(sparks, tip.x, tip.y, tip.z, (Math.random() - 0.5) * 2.6, 0.7 + Math.random() * 1.5, (Math.random() - 0.5) * 2.6, 0.45 + Math.random() * 0.5, 1.6, 0.95, 0.4);
    flash.position.copy(tip).y += 0.25;
    flash.intensity = FLASH.strike * 0.35;
  }
  if (j.k !== 'bench' && !j.done) {
    // it takes shape in three steps, then hops over to him
    const k = j.n / j.hits.length, hop = Math.max(0, (j.t - (j.fit - 0.2)) / 0.2), s = (k < 0.33 ? 0.55 : k < 0.75 ? 0.8 : 1) * 2.5;
    if (!piece.visible) {
      piece.geometry.dispose();
      piece.geometry = tokenGeometry(KEYS.indexOf(j.k));
      piece.visible = true;
    }
    plate(piece.position).y += 0.1;
    const beat = Math.max(0, 1 - (j.t - prev) * 9) * (j.n ? 1 : 0);
    (piece.material as THREE.MeshStandardMaterial).emissive.setRGB(0.5 * beat + 0.08 * (1 - k), 0.2 * beat + 0.03 * (1 - k), 0.05 * beat);
    piece.scale.set(s * (1 + 0.12 * beat), s * (k < 0.33 ? 0.45 : k < 0.75 ? 0.75 : 1) * (1 - 0.2 * beat), s);
    piece.rotation.set(-0.9 * (1 - hop), FACE + 0.3 * j.n * (1 - hop), 0);
    if (hop > 0 && !reduced()) {
      spot(j.k, goal);
      piece.position.lerp(goal, hop);
      piece.position.y += 0.9 * Math.sin(Math.PI * hop);
    }
  }
  if (j.t >= j.fit) fit(j);
}

/* ---------- per frame ---------- */
const chimed = new Set<string>();
let bellT = 0;
export function updateBench(dt: number): void {
  bellT -= dt;
  /* --- the lantern: a flame for each line that can be bought --- */
  const can = L.benchUp ? ready() : [], n = L.benchUp ? Math.min(3, can.length) || (mayBurn() ? 1 : 0) : L.bank >= 12 - 1e-3 || L.gift ? 1 : 0;
  bench.lit = n;
  for (const k of can) {
    const id = k + L.lv[k];
    if (chimed.has(id)) continue;
    chimed.add(id);
    if (bellT < 0 && !bench.open && price(k) > 0) {
      bellT = 30;
      snd.readyBell();
    }
  }
  let sum = 0;
  for (let i = 0; i < 3; i++) {
    fk[i] = Math.max(0, Math.min(1, fk[i]! + (i < n ? dt : -dt) / 0.8));
    sum += fk[i]!;
    const [x, y, z] = L.benchUp ? FLAMES[i]! : PILE_FLAME, far = Math.max(1, camera.position.distanceTo(benchAt) / 22); // still a light from forty metres off
    flames.setMatrixAt(i, m4.compose(p0.set(x, y, z), q0, sc.setScalar(fk[i]! * (L.benchUp || !i ? far : 0))));
  }
  {
    const [x, y, z] = L.benchUp ? FLAMES[0]! : PILE_FLAME, d = camera.position.distanceTo(p0.set(x, y - 0.05, z).applyMatrix4(grp.matrixWorld));
    haze.position.set(x, y - 0.05, z);
    haze.scale.setScalar(0.9 + 0.055 * d);
    haze.material.opacity = Math.min(1, sum) * (0.6 + 0.13 * sum) * smooth(3, 9, d);
    haze.visible = haze.material.opacity > 0.01;
  }
  flames.visible = sum > 0.01;
  flames.instanceMatrix.needsUpdate = true;
  (patch.material as THREE.MeshBasicMaterial).opacity = Math.min(0.55, sum * 0.3) * (L.benchUp ? 1 : 0.6);
  patch.visible = sum > 0.01 && camera.position.distanceTo(benchAt) < 30;
  /* --- he walks round to his place on the outer side --- */
  if (G.benchLook && walk < 1) {
    walk = Math.min(1, walk + dt / 0.5);
    const k = smooth(0, 1, walk), a1 = Math.atan2(OZ, OX), da = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)), a = a0 + da * k, r = r0 + (WORK - r0) * k, px = B.pos.x, pz = B.pos.z;
    B.pos.set(BX + Math.cos(a) * r, 0, BZ + Math.sin(a) * r);
    B.pos.y = heightAt(B.pos.x, B.pos.z);
    B.vel.set((B.pos.x - px) / Math.max(dt, 1e-3), 0, (B.pos.z - pz) / Math.max(dt, 1e-3)).clampLength(0, 6);
    if (walk >= 1) B.vel.set(0, 0, 0);
    homeFace = B.face = angLerp(B.face, FACE + Math.PI, k);
  }
  /* --- the work --- */
  const j = queue[0];
  if (j && walk > 0.7) {
    step(j, dt * (queue.length > 1 ? 1.35 : 1)); // with more waiting he hurries
    // more to do: no time to be proud yet
    if (j.t >= (queue.length > 1 ? j.fit + 0.06 : j.end)) {
      queue.shift();
      if (!queue.length) {
        B.work = null;
        pose = j.k === 'bench' ? 0.35 : 0.5;
        B.pose = j.k === 'bench' ? 0 : poses++ % 2;
        snd.proudNotes();
      }
      if (j.k === 'bench') {
        homeFace = B.face;
        benchHooks.stood();
      }
    }
  }
  if (pose > 0) {
    pose -= dt;
    B.proud = pose > 0 && !queue.length;
  }
  if (G.benchLook && walk >= 1) {
    // showing a piece: his back to the viewer, and the side it is on
    const cam0 = Math.atan2(shot.pos.x - B.pos.x, shot.pos.z - B.pos.z), show = !!queue[0]?.done && queue[0].k !== 'bench' && queue.length === 1;
    const want = B.proud ? cam0 : show ? cam0 + Math.PI + (shown === 'throw' ? -0.85 : -0.45) : FACE + Math.PI;
    B.face = angLerp(B.face, want, Math.min(1, dt * (B.proud ? 10 : show ? 12 : 8)));
    homeFace = B.face;
  }
  if (OP.cineCam === shot) setShot();
  if (shine > 0) {
    // the new piece is lit for a moment
    shine -= dt / 0.5;
    if (shine > 0) {
      spot(shown, goal);
      flash.position.copy(goal).lerp(camera.position, 0.16);
      flash.position.y += 0.4;
      flash.intensity = Math.max(flash.intensity, FLASH.strike * 0.3 * Math.min(1, shine * 1.6));
    }
  }
  /* --- it must not hide him: between the viewer and Bolt it thins out --- */
  {
    const cx = camera.position.x, cz = camera.position.z, lx = B.pos.x - cx, lz = B.pos.z - cz, k = Math.max(0, Math.min(1, ((BX - cx) * lx + (BZ - cz) * lz) / (lx * lx + lz * lz || 1))), y = camera.position.y + (B.pos.y + 0.7 - camera.position.y) * k;
    const hides = !G.benchLook && k > 0.02 && k < 0.99 && Math.hypot(cx + lx * k - BX, cz + lz * k - BZ) < 1.35 && y < benchAt.y + 2.4;
    uFade.value = Math.max(0.2, Math.min(1, uFade.value + ((hides ? -dt : dt) / 0.2) * 0.75));
  }
  if (tier.name === 'phone') pileMesh.castShadow = !L.benchUp;
}
export function resetBench(): void {
  queue.length = 0;
  pose = shine = 0;
  walk = 1;
  piece.visible = false;
  B.work = null;
  B.proud = false;
  G.benchLook = false;
  if (bench.open) {
    bench.open = false;
    benchHooks.closed();
  }
  OP.ease = null;
  OP.cineCam = null;
  chimed.clear();
  bellT = 0;
  fk.fill(0);
  pileMesh.geometry.setDrawRange(0, Infinity);
  dress();
}
export { LINES, bolt };
