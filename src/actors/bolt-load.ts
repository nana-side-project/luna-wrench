// The tray that folds out of Bolt's pack once he has scooped up iron, the heap that grows in it, and the ten small lamps
// on its back that say how full it is. It only shows what fx/gather-feel.ts tells it. Three draw calls, no light, and no
// shadow of its own on a phone. The larger baskets of the workbench take the place of TRAY.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { IRON_FEEL as F } from '../config/tuning';
import { mulberry32 } from '../core/math';
import { getNode } from '../core/models';
import { col } from '../core/three-helpers';
import { reduced } from '../game/state';
import { tier } from '../render/quality';
import { B, bolt } from './bolt';

/** Width, height and depth, and where it sits on his body: `y` over its joint, `z` the back of his pack. */
const TRAY = { w: 0.56, h: 0.2, d: 0.3, y: 0.02, z: -0.6 };

/* ---------- what it is made of ---------- */
const CREAM = '#cfc4b0', ORANGE = '#d9682a', DARK = '#2b2a2c';
function box(w: number, h: number, d: number, hex: string, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), n = g.getAttribute('position').count, c = col(hex).multiplyScalar(0.8), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
/** Open at the top; z = 0 lies on his pack, and it folds flat against it. */
function trayGeometry(): THREE.BufferGeometry {
  const { w, h, d } = TRAY, t = 0.028;
  return mergeGeometries([
    box(w, h, t, CREAM, 0, h / 2, -d), box(w, h, t, DARK, 0, h / 2, 0), box(t, h, d, CREAM, -w / 2, h / 2, -d / 2), box(t, h, d, CREAM, w / 2, h / 2, -d / 2), box(w, t, d, DARK, 0, t / 2, -d / 2),
    box(w + 0.07, 0.045, 0.055, ORANGE, 0, h, -d), box(0.055, 0.045, d, ORANGE, -w / 2, h, -d / 2), box(0.055, 0.045, d, ORANGE, w / 2, h, -d / 2),
    box(w * 0.92, 0.15, 0.02, DARK, 0, 0.1, -d - 0.018), // behind the lamps
  ]);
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
const root = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.25 });
const tray = new THREE.Mesh(trayGeometry(), steel), heap = new THREE.Mesh(heapGeometry(), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.05, 0.042, 0.036), roughness: 0.62, metalness: 0.4, flatShading: true }));
const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 4), new THREE.MeshBasicMaterial(), F.lamps);
tray.name = 'Tray';
heap.name = 'Load';
lamps.name = 'LoadLamps';
tray.castShadow = tier.name !== 'phone'; // there it lies in his own shadow
tray.receiveShadow = true;
for (const m of [tray, heap, lamps]) m.frustumCulled = false;
const ON = new THREE.Color(1.75, 0.68, 0.13), OFF = new THREE.Color(0.05, 0.04, 0.035), lc = new THREE.Color();
for (let i = 0; i < F.lamps; i++) lamps.setColorAt(i, OFF);
root.add(tray, heap, lamps);
root.visible = false;
getNode(bolt.group, 'Bolt_Body').add(root);

/* ---------- how it moves ---------- */
/** What it shows: share 0..1 of what his back holds, whether he tips it over, whether it is out at all. */
export const load = { share: 0, tip: false, out: false };
const now = { open: 0, share: 0, tip: 0, kick: 0, sag: 0, t: 0 };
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
  Object.assign(now, { share: load.share, open: load.out && load.share > 0 ? 1 : 0, tip: 0, kick: 0, sag: load.share });
  pop.fill(0);
}
const m4 = new THREE.Matrix4();
/** Once a frame, after animateBolt(). `shown`: false in scenes that know no gear. */
export function stepLoad(dt: number, shown: boolean): void {
  const n = now;
  n.t += dt;
  n.open += Math.max(-dt / F.fold, Math.min(dt / F.unfold, (load.out ? 1 : 0) - n.open));
  n.share += (load.share - n.share) * (1 - Math.exp(-14 * dt));
  n.tip += ((load.tip ? 1 : 0) - n.tip) * (1 - Math.exp(-11 * dt));
  n.kick = Math.max(0, n.kick - dt * 3.4);
  n.sag += (n.share - n.sag) * (1 - Math.exp(-5 * dt));
  B.load = n.share;
  root.visible = shown && n.open > 0;
  if (!root.visible) return;
  const o = n.open, spring = o >= 1 ? 1 : 1 - (1 - o) ** 2 * Math.cos(o * 5), dip = Math.sin(n.kick * Math.PI) * n.kick;
  root.position.set(0, TRAY.y - 0.03 * dip - 0.02 * n.sag + 0.34 * n.tip, TRAY.z);
  // while he hands in it leans over his shoulder, and trembles so that the sand runs
  root.rotation.x = -0.05 * n.sag - 0.05 * dip + n.tip * (0.6 + (load.tip && !reduced() ? 0.035 * Math.sin(n.t * 34) : 0));
  root.scale.set(1, 1, Math.max(0.12, spring));
  const { w, h, d } = TRAY, s = n.share;
  heap.visible = s > 0.012;
  if (heap.visible) {
    heap.position.set(0, 0.04 + (h - 0.06) * Math.min(1, s / 0.55), -d / 2);
    heap.scale.set(w * 0.95, 0.05 + 0.2 * s, d * 0.95);
  }
  const lit = s * F.lamps, breath = s > 0.99 && !reduced() ? 0.86 + 0.14 * Math.sin(n.t * 1.9) : 1;
  for (let i = 0; i < F.lamps; i++) {
    pop[i] = Math.max(0, pop[i]! - dt * 2.6);
    const on = Math.max(0, Math.min(1, lit - i + 0.02)), r = 0.026 * (1 + 0.45 * pop[i]!);
    // seen from behind: the lower row first, from left to right
    lamps.setMatrixAt(i, m4.makeScale(r, r, r * 0.5).setPosition(((i % 5) - 2) * -0.088, i < 5 ? 0.067 : 0.133, -d - 0.03));
    lamps.setColorAt(i, lc.copy(OFF).lerp(ON, on >= 0.98 ? 1 : on * 0.12).multiplyScalar(breath * (1 + 0.9 * pop[i]!)));
  }
  lamps.instanceMatrix.needsUpdate = lamps.instanceColor!.needsUpdate = true;
}
