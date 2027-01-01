// The tray that folds out of Bolt's pack once he has scooped up iron, the heap that grows in it, and the ten small lamps
// on its back that say how full it is. It only shows what fx/gather-feel.ts tells it. Three draw calls, no light, and no
// shadow of its own on a phone. With the first basket of the workbench it stays out for good, and grows with every level;
// then a part he has dug up lies strapped on its rim (game/carry.ts), and the heap under it stays low.
import * as THREE from 'three';
import { IRON_FEEL as F } from '../config/tuning';
import { mulberry32 } from '../core/math';
import { HUE, bar, box, hardwareMat, merge, rod } from '../core/hardware';
import { getNode } from '../core/models';
import { S, reduced } from '../game/state';
import { strapped } from '../game/carry';
import { tier } from '../render/quality';
import { B, backSeat, bolt } from './bolt';

/** Where it sits on his body: `y` over its joint, `z` the back of his pack. */
const AT = { y: 0.02, z: -0.6 };
/** Width, height and depth by the level of his basket (0: the tray he folds out). */
const SIZES = [[0.56, 0.2, 0.3], [0.62, 0.34, 0.3], [0.7, 0.46, 0.35], [0.77, 0.58, 0.4], [0.82, 0.7, 0.44]] as const;
/** The one he has. */
const TRAY = { level: 0, w: 0.56, h: 0.2, d: 0.3, part: 0 };
/**
 * How each part lies on the rim, by puzzle: turned (rad) flat, its middle so high over the rim and so far behind it (z), and
 * what the two bands go round: width between them, height over the rim, depth. The whole leans back, so that his head stays free.
 */
const LIES = [
  null,
  { turn: [0, 0, Math.PI / 2], up: 0.2, z: -0.06, w: 0.3, h: 0.44, d: 0.5 }, // the pump, on its side
  { turn: [0, 0, 0], up: 0.16, z: -0.06, w: 0.34, h: 0.3, d: 0.6 }, // the antenna, its dish up
  { turn: [-Math.PI / 2, 0, 0], up: 0.2, z: -0.06, w: 0.36, h: 0.42, d: 0.48 }, // the core, its screen up
  { turn: [0, 0, Math.PI / 2], up: 0.2, z: -0.06, w: 0.3, h: 0.4, d: 0.44 }, // the igniter, lying
] as const;
const LEAN = 0.42;
/** Lamps on its back: two rows of five; radius, and the height of their middle. */
const lampR = (T = TRAY): number => 0.026 + 0.004 * T.level;
const lampY = (T = TRAY): number => (T.level ? T.h - 0.03 - 3.6 * lampR(T) : 0.1);

/* ---------- what it is made of ---------- */
const { cream, orange, dark, steel: bare } = HUE;
/** How wide it is at height y, 1 at the rim: the baskets are narrower at the foot. */
const taper = (y: number, T = TRAY): number => (T.level ? 0.8 + 0.2 * Math.max(0, Math.min(1, y / T.h)) : 1);
/** Open at the top; z = 0 lies on his pack, and the first one folds flat against it. The first five parts are its walls and floor: outer, inner, his right, his left, floor. */
function trayParts(T = TRAY): THREE.BufferGeometry[] {
  const { level, w, h, d } = T, t = 0.028, back = -d - 0.018, r = lampR(T);
  const g = [
    box(w, h, t, cream, 0, h / 2, -d), box(w, h, t, dark, 0, h / 2, 0), box(t, h, d, cream, -w / 2, h / 2, -d / 2), box(t, h, d, cream, w / 2, h / 2, -d / 2), box(w, t, d, dark, 0, t / 2, -d / 2),
    box(w + 0.07, 0.045, 0.055, orange, 0, h, -d), box(0.055, 0.045, d, orange, -w / 2, h, -d / 2), box(0.055, 0.045, d, orange, w / 2, h, -d / 2),
    box(w * 0.92, level ? r * 6.4 : 0.15, 0.02, dark, 0, lampY(T), back), // behind the lamps
  ];
  if (!level) return g;
  const lies = LIES[T.part];
  if (lies) {
    const { w: bw, h: bh, d: bd, z } = lies, band: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) for (const [sy, sz, y, zz] of [[0.014, bd * 0.72, bh, 0], [bh, 0.014, bh / 2, bd / 2], [bh, 0.014, bh / 2, -bd / 2]] as const) band.push(box(0.045, sy, sz, orange, (s * bw) / 2, y, zz, sy > 0.1 ? Math.sign(zz) * -0.14 : 0));
    for (const b of band) g.push(b.rotateX(-LEAN).translate(0, h, -d / 2 + z));
  }
  // the baskets: orange at the foot like his pack, ribbed under the lamps, narrower downwards; a rail over the rim
  const foot = h * (0.2 + 0.03 * level), ribs = 2 + level, top = lampY(T) - r * 3.6;
  g.push(box(w + 0.014, foot, t + 0.014, orange, 0, foot / 2, -d), box(t + 0.014, foot, d + 0.02, orange, -w / 2, foot / 2, -d / 2), box(t + 0.014, foot, d + 0.02, orange, w / 2, foot / 2, -d / 2), box(w + 0.03, 0.022, 0.05, dark, 0, foot, -d));
  for (let i = 0; i < ribs; i++) g.push(box(0.03, Math.max(0.03, top - foot), 0.025, cream, ((i + 0.5) / ribs - 0.5) * w * 0.9, (top + foot) / 2, back));
  g.push(rod(0.02, w * 0.5, bare, 0, h + 0.06, -d - 0.01, 0, Math.PI / 2, 6, 1), box(0.03, 0.06, 0.03, bare, -w * 0.25, h + 0.03, -d - 0.01), box(0.03, 0.06, 0.03, bare, w * 0.25, h + 0.03, -d - 0.01));
  if (level > 1) for (const s of [-1, 1]) g.push(box(0.05, h, 0.05, dark, (s * w) / 2, h / 2, -d)); // corner posts
  if (level > 2) for (const s of [-1, 1]) g.push(rod(0.05, 0.24, HUE.copper, s * (w / 2 + 0.055), h * 0.55, -d * 0.5, 0, 0, 8, 1), box(0.03, 0.04, 0.12, bare, s * (w / 2 + 0.04), h * 0.68, -d * 0.5), box(0.03, 0.04, 0.12, bare, s * (w / 2 + 0.04), h * 0.42, -d * 0.5)); // flasks at its sides
  if (level > 3) g.push(bar(w + 0.1, 0.035, d + 0.09, HUE.amber, 0, h * 0.5, -d / 2)); // a band of brass
  for (const q of g) {
    const p = q.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const k = taper(p.getY(i), T);
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
  }
  return g;
}
const trayGeometry = (): THREE.BufferGeometry => merge(trayParts());
/** The parts of the first basket by themselves: he folds them up at the workbench. */
export function basketParts(): THREE.BufferGeometry[] {
  const [w, h, d] = SIZES[1];
  return trayParts({ level: 1, w, h, d, part: 0 });
}
const SEG = 24;
/** A heap of coarse sand: a flat dome, 1 m wide and high, with lumps. */
function heapGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.5, SEG, 9, 0, Math.PI * 2, 0, Math.PI / 2), p = g.getAttribute('position'), r = mulberry32(17), bump = Array.from({ length: (SEG + 1) * 10 }, () => 0.9 + 0.2 * r());
  for (let i = 0; i < p.count; i++) {
    const ring = Math.floor(i / (SEG + 1)), k = ring === 0 ? 0.97 : bump[ring * (SEG + 1) + ((i % (SEG + 1)) % SEG)]!;
    // squarer than a ball, so that it reaches into the corners
    const x = p.getX(i) * 2, z = p.getZ(i) * 2, sq = 1 + 0.32 * Math.abs(x * z);
    p.setXYZ(i, (x * sq) / 2, p.getY(i) * 2 * k, (z * sq) / 2);
  }
  return g;
}
const root = new THREE.Group(), tray = new THREE.Mesh(trayGeometry(), hardwareMat()), heap = new THREE.Mesh(heapGeometry(), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.05, 0.042, 0.036), roughness: 0.62, metalness: 0.4, flatShading: true }));
const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 4), new THREE.MeshBasicMaterial(), F.lamps);
tray.name = 'Tray';
heap.name = 'Load';
lamps.name = 'LoadLamps';
tray.castShadow = tier.name !== 'phone'; // there it lies in his own shadow
tray.receiveShadow = true;
for (const m of [tray, heap, lamps]) m.frustumCulled = false;
const ON = new THREE.Color(1.75, 0.68, 0.13), OFF = new THREE.Color(0.05, 0.04, 0.035), lc = new THREE.Color();
for (let i = 0; i < F.lamps; i++) lamps.setColorAt(i, OFF);
root.add(tray, heap, lamps, backSeat);
root.visible = false;
const body = getNode(bolt.group, 'Bolt_Body');
body.add(root);
/** Where it will sit (world), whether it is out or not. */
export function basketSeat(p: THREE.Vector3, q: THREE.Quaternion): void {
  body.localToWorld(p.set(0, AT.y, AT.z));
  body.getWorldQuaternion(q);
}

/* ---------- how it moves ---------- */
/** What it shows: share 0..1 of what his back holds, whether he tips it over, whether it is out at all. */
export const load = { share: 0, tip: false, out: false };
/** The tray is folded in although there is sand: something larger is about to take its place. */
export const tuck = { on: false };
const now = { open: 0, share: 0, tip: 0, kick: 0, sag: 0, t: 0, pop: 0, grow: 1, was: [1, 1, 1] };
/** The basket of a level takes the place of the one before. snap: it jumps on, and springs up from the size of the one before; whole: it is open already. */
export function setBasket(level: number, snap: boolean, whole = false): void {
  if (snap) now.pop = 1;
  if (whole) Object.assign(now, { open: 1, share: 0 }); // the sand runs into it
  if (level === TRAY.level) return;
  const [w, h, d] = SIZES[Math.min(level, SIZES.length - 1)]!;
  if (snap && TRAY.level) Object.assign(now, { pop: 0, grow: 0, was: [TRAY.w / w, TRAY.h / h, TRAY.d / d] });
  Object.assign(TRAY, { level, w, h, d });
  lash(TRAY.part);
}
/** Part n lies on the rim, or none (0): the bands go round it. */
function lash(n: number): void {
  TRAY.part = n;
  tray.geometry.dispose();
  tray.geometry = trayGeometry();
}
/** The seat of part n on the rim. It is there before the part is: he aims for it. */
function setSeat(n: number): void {
  const lies = LIES[n], { h, d } = TRAY;
  if (!lies) return;
  const { turn, up, z } = lies;
  backSeat.quaternion.setFromEuler(new THREE.Euler(-LEAN, 0, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)));
  backSeat.position.set(0, h + up * Math.cos(LEAN), -d / 2 + z - up * Math.sin(LEAN));
}
/** The middle of its back (world). */
export const basketSpot = (o: THREE.Vector3): THREE.Vector3 => root.localToWorld(o.set(0, TRAY.h * 0.6, -TRAY.d));
/** It is on his back: always from the first basket on, the tray only while there is sand. */
const isOut = (): boolean => (load.out && !tuck.on) || TRAY.level > 0;
const pop = new Float32Array(F.lamps);
/** Sand has landed in it: it gives a little, and the lamp it reached flashes up. */
export function landed(lamp = -1, k = 1): void {
  now.kick = Math.max(now.kick, k);
  if (lamp >= 0 && lamp < F.lamps) pop[lamp] = 1;
}
/** 0..1: how far he has tipped it. */
export const tipped = (): number => now.tip;
export const trayOpen = (): number => now.open;
/** Over the middle of the tray (world). */
export const overTray = (o: THREE.Vector3): THREE.Vector3 => root.localToWorld(o.set(0, TRAY.h + 0.05, -TRAY.d / 2));
/** At once as it is, without movement (a save, a restart). */
export function snapLoad(): void {
  Object.assign(now, { share: load.share, open: TRAY.level || (load.out && load.share > 0) ? 1 : 0, tip: 0, kick: 0, sag: load.share, pop: 0, grow: 1 });
  pop.fill(0);
}
const m4 = new THREE.Matrix4(), gs = new THREE.Vector3();
/** The puzzle and the basket the seat was last set for. */
let seatFor = -1;
/** Once a frame, after animateBolt(). `shown`: false in scenes that know no gear. */
export function stepLoad(dt: number, shown: boolean): void {
  const n = now;
  n.t += dt;
  n.open += Math.max(-dt / F.fold, Math.min(dt / F.unfold, (isOut() ? 1 : 0) - n.open));
  n.share += (load.share - n.share) * (1 - Math.exp(-14 * dt));
  n.tip += ((load.tip ? 1 : 0) - n.tip) * (1 - Math.exp(-11 * dt));
  n.kick = Math.max(0, n.kick - dt * 3.4);
  n.pop = Math.max(0, n.pop - dt / 0.22);
  n.sag += (n.share - n.sag) * (1 - Math.exp(-5 * dt));
  B.load = n.share;
  root.visible = shown && n.open > 0;
  const part = strapped() ? S.p : 0;
  if (part !== TRAY.part) lash(part);
  if (seatFor !== S.p + 10 * TRAY.level) setSeat(S.p), (seatFor = S.p + 10 * TRAY.level);
  if (!root.visible) return;
  const o = n.open, spring = o >= 1 ? 1 : 1 - (1 - o) ** 2 * Math.cos(o * 5), dip = Math.sin(n.kick * Math.PI) * n.kick;
  root.position.set(0, AT.y - 0.03 * dip - 0.02 * n.sag + 0.34 * n.tip, AT.z);
  // while he hands in it leans over his shoulder, and trembles so that the sand runs
  root.rotation.x = -0.05 * n.sag - 0.05 * dip + n.tip * (0.6 + (load.tip && !reduced() ? 0.035 * Math.sin(n.t * 34) : 0));
  root.scale.set(1, 1, Math.max(0.12, spring)).multiplyScalar(1 + 0.14 * n.pop);
  if (n.grow < 1) {
    // a further level: out of the size it had, a little too far, and back
    n.grow = Math.min(1, n.grow + dt / 0.42);
    const k = 1 - (1 - n.grow) ** 2 * Math.cos(n.grow * 5);
    root.scale.multiply(gs.set(n.was[0]! + (1 - n.was[0]!) * k, n.was[1]! + (1 - n.was[1]!) * k, n.was[2]! + (1 - n.was[2]!) * k));
  }
  const { w, h, d } = TRAY, s = n.share, high = part ? Math.min(0.5, s) : s; // under a part the sand stays below the rim; the lamps say how much it is
  heap.visible = s > 0.012;
  if (heap.visible) {
    const y = 0.04 + (h - 0.06) * Math.min(1, high / 0.55), k = 0.95 * taper(y);
    heap.position.set(0, y, (-d / 2) * k);
    heap.scale.set(w * k, 0.05 + (0.2 + 0.02 * TRAY.level) * high * (part ? 0.5 : 1), d * k);
  }
  const lit = s * F.lamps, r0 = lampR(), y0 = lampY(), breath = s > 0.99 && !reduced() ? 0.86 + 0.14 * Math.sin(n.t * 1.9) : 1;
  for (let i = 0; i < F.lamps; i++) {
    pop[i] = Math.max(0, pop[i]! - dt * 2.6);
    const on = Math.max(0, Math.min(1, lit - i + 0.02)), r = r0 * (1 + 0.45 * pop[i]!);
    // seen from behind: the lower row first, from left to right
    const y = y0 + (i < 5 ? -1.27 : 1.27) * r0, k = taper(y);
    lamps.setMatrixAt(i, m4.makeScale(r, r, r * 0.5).setPosition(((i % 5) - 2) * -(w * 0.157) * k, y, -d * k - 0.03));
    lamps.setColorAt(i, lc.copy(OFF).lerp(ON, on >= 0.98 ? 1 : on * 0.12).multiplyScalar(breath * (1 + 0.9 * pop[i]!)));
  }
  lamps.instanceMatrix.needsUpdate = lamps.instanceColor!.needsUpdate = true;
}
