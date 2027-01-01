// Where the ship takes the iron in: three round hatches low on the hull, one on each side between two legs. The one
// nearest to Bolt opens while he hands in and closes again. Beside each a sight glass, in which the dark sand rises with all
// he has ever brought. Two draw calls near by, one more while a hatch is open.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { IRON_FEEL as F } from '../config/tuning';
import { smooth } from '../core/math';
import { V, col } from '../core/three-helpers';
import { camera } from '../render/renderer';
import { rocket } from './rocket';

/** In the ship's own frame: azimuth (degrees, 0 = +z, midway between the feet) and height (m). */
const PLACES = [[34, 4.54], [148, 4.54], [270, 4.54]] as const;
const R = 0.27;
/** The sight glass: width and height (m), and how far beside the hatch (degrees). */
const GLASS = { w: 0.12, h: 0.56, aside: 17 };
/** Farther from the camera than this they are a few pixels: not drawn. */
const SEEN = 45;

interface Port {
  at: THREE.Matrix4;
  /** the mouth, in the world, and which way it faces (level, unit) */
  mouth: THREE.Vector3;
  out: THREE.Vector3;
  open: number;
}
/** The hull's radius at the height of the hatches, and how much it narrows per metre up. */
const HULL = { r: 1.9, y: 4.4, taper: 0.093, off: 0.035 };
/** Flat on the hull at azimuth deg and height y: x to the right, y up, z out of it. */
function onHull(deg: number, y: number): THREE.Matrix4 {
  const a = THREE.MathUtils.degToRad(deg), out = V(Math.sin(a), 0, Math.cos(a)), up = V(-out.x * HULL.taper, 1, -out.z * HULL.taper).normalize(), n = V(out.x, HULL.taper, out.z).normalize();
  return new THREE.Matrix4().makeBasis(up.clone().cross(n), up, n).setPosition(out.multiplyScalar(HULL.r - HULL.taper * (y - HULL.y) + HULL.off).setY(y));
}
const ports: Port[] = PLACES.map(([deg, y]) => {
  const at = onHull(deg, y);
  return { at, mouth: V(0, 0, 0.02).applyMatrix4(at).applyMatrix4(rocket.inner.matrixWorld), out: V(0, 0, 1).transformDirection(at).transformDirection(rocket.inner.matrixWorld).setY(0).normalize(), open: 0 };
});

function paint(g: THREE.BufferGeometry, hex: string, k = 0.8): THREE.BufferGeometry {
  const n = g.getAttribute('position').count, c = col(hex).multiplyScalar(k), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.35 });
/** The rim with its bolts and, behind it, the dark throat. */
const frame = ((): THREE.Mesh => {
  const one = [paint(new THREE.TorusGeometry(R + 0.03, 0.032, 5, 20), '#4a4745'), paint(new THREE.CircleGeometry(R + 0.01, 24), '#120d0a', 0.5), paint(new THREE.RingGeometry(R * 0.5, R * 0.8, 20).translate(0, 0, 0.004), '#3a2a1e', 0.5)];
  for (let i = 0; i < 8; i++) one.push(paint(new THREE.CylinderGeometry(0.016, 0.018, 0.02, 5).rotateX(Math.PI / 2).translate(Math.cos((i * Math.PI) / 4 + 0.39) * (R + 0.082), Math.sin((i * Math.PI) / 4 + 0.39) * (R + 0.082), 0.012), '#8b8680'));
  const g = mergeGeometries(one), all = ports.map((p) => g.clone().applyMatrix4(p.at));
  // the sight glasses; the steps of sand come last, the lowest first, so that the draw range says how high it stands
  const { w, h, aside } = GLASS, n = F.gauge, by = PLACES.map(([deg, y]) => onHull(deg + aside, y));
  const pane = (pw: number, ph: number, y: number, z: number, hex: string, k?: number): THREE.BufferGeometry[] => by.map((m) => paint(new THREE.PlaneGeometry(pw, ph).translate(0, y, z), hex, k).applyMatrix4(m));
  all.push(...pane(w + 0.07, h + 0.07, 0, 0, '#3a3836'), ...pane(w, h, 0, 0.006, '#d8d2c2', 0.75));
  const base = all.reduce((a, q) => a + q.getAttribute('position').count, 0);
  for (let i = 0; i < n; i++) all.push(...pane(w, h / n, ((i + 0.5) / n - 0.5) * h, 0.012, '#1a1410', 0.6));
  const m = new THREE.Mesh(mergeGeometries(all), metal);
  m.userData.sand = { base, step: 6 * by.length };
  m.geometry.setDrawRange(0, base);
  return m;
})();
/** How high the sand stands in the glasses for k 0..1 of what fills them: they narrow downwards, so that the first loads are seen. */
export function gaugeIntake(k: number): void {
  const { base, step } = frame.userData.sand as { base: number; step: number };
  frame.geometry.setDrawRange(0, base + step * (k > 0 ? Math.max(1, Math.min(F.gauge, Math.round(Math.sqrt(k) * F.gauge))) : 0));
}
/** A slightly domed lid with a grip, hinged at its upper edge (origin). */
const lids = ((): THREE.InstancedMesh => {
  const g = mergeGeometries([
    paint(new THREE.SphereGeometry(1, 20, 3, 0, Math.PI * 2, 0, 0.5).rotateX(Math.PI / 2).scale(R / Math.sin(0.5), R / Math.sin(0.5), 0.35).translate(0, -R, -0.35 * Math.cos(0.5) + 0.02), '#cfc4b0'),
    paint(new THREE.CircleGeometry(R, 22).rotateY(Math.PI).translate(0, -R, 0.018), '#4a4745'),
    paint(new THREE.TorusGeometry(R - 0.02, 0.014, 3, 20).translate(0, -R, 0.024), '#d9682a'),
    paint(new THREE.BoxGeometry(0.16, 0.03, 0.035).translate(0, -R * 1.45, 0.07), '#3a3836'),
    paint(new THREE.BoxGeometry(0.2, 0.05, 0.05).translate(0, 0.015, 0.02), '#3a3836'),
  ]);
  const m = new THREE.InstancedMesh(g, metal, ports.length);
  m.frustumCulled = false;
  return m;
})();
frame.name = 'Intakes';
lids.name = 'IntakeLids';
frame.receiveShadow = lids.receiveShadow = true;
/** Warmth from within, only while it stands open: the throat itself, nothing over the paint. */
const glow = ((): THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial> => {
  const g = new THREE.CircleGeometry(R * 0.96, 24), n = g.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(i ? [0.42, 0.06, 0.004] : [1.9, 0.5, 0.05], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false }));
})();
glow.name = 'IntakeGlow';
glow.visible = false;
glow.matrixAutoUpdate = false;
rocket.inner.add(frame, lids, glow);
const hinge = new THREE.Matrix4(), turn = new THREE.Matrix4();
function setLid(i: number): void {
  const p = ports[i]!;
  lids.setMatrixAt(i, turn.copy(p.at).multiply(hinge.makeTranslation(0, R, 0.02)).multiply(hinge.makeRotationX(-1.95 * p.open)));
  lids.instanceMatrix.needsUpdate = true;
}
ports.forEach((_, i) => setLid(i));

let want = -1, last = 0, shine = 0;
function nearestPort(x: number, z: number): number {
  let best = 0, d = Infinity;
  ports.forEach((p, i) => {
    const e = Math.hypot(p.mouth.x - x, p.mouth.z - z);
    if (e < d) (d = e), (best = i);
  });
  return best;
}
/** The mouth (world) that serves someone at (x, z): do not change it. */
export const intakeFrom = (x: number, z: number): THREE.Vector3 => ports[nearestPort(x, z)]!.mouth;
/** The same with the way it faces (level): for whoever throws something in. Do not change them. */
export function hatchFrom(x: number, z: number): { at: THREE.Vector3; out: THREE.Vector3 } {
  const p = ports[nearestPort(x, z)]!;
  return { at: p.mouth, out: p.out };
}
/** Held towards it in his hand, iron stirs the magnet behind the lid: it lifts by itself and its throat lights up. k 0..1: how brightly (0: no more). */
export function hailIntake(x: number, z: number, k: number): void {
  hail.k = k;
  if (k > 0) hail.i = nearestPort(x, z);
}
const hail = { i: -1, k: 0, light: 0 };
export function openIntake(x: number, z: number): THREE.Vector3 {
  want = last = nearestPort(x, z);
  return ports[want]!.mouth;
}
export function closeIntake(): void {
  want = -1;
}
/** Sand runs in just now: a little brighter. */
export const feedIntake = (): void => void (shine = 1);
/** She has it all: the open throat grows warm once, and fades as the lid closes. k 0..1. */
export function warmIntake(k: number): void {
  warm.k = k;
  warm.t = 0;
}
const warm = { k: 0, t: 9 };
/** The azimuth of the last one used, in the ship's own frame: there the plates come out. */
export const hatchAz = (): number => PLACES[last]![0];
/** How far the last one used is open. */
export const intakeOpen = (): number => ports[last]!.open;
/** Once a frame. */
export function stepIntake(dt: number): void {
  const seen = camera.position.lengthSq() < SEEN * SEEN;
  frame.visible = lids.visible = seen;
  ports.forEach((p, i) => {
    const to = i === want || (hail.k > 0 && i === hail.i) ? 1 : 0;
    if (p.open === to) return;
    p.open = Math.max(0, Math.min(1, p.open + (to ? dt / F.open : -dt / F.shut)));
    setLid(i);
  });
  shine = Math.max(0, shine - dt * 4);
  if (want < 0 && hail.k > 0) last = hail.i;
  hail.light += (hail.k - hail.light) * Math.min(1, dt * 12);
  const p = ports[last]!;
  warm.t += dt;
  const after = warm.k * smooth(0, 0.25, warm.t) * (1 - smooth(0.7, 1.3, warm.t));
  glow.visible = seen && p.open > 0;
  if (!glow.visible) return;
  glow.material.opacity = Math.max(p.open * (0.2 + 0.2 * shine), after, last === hail.i ? p.open * hail.light : 0);
  glow.matrix.copy(p.at).multiply(hinge.makeTranslation(0, 0, 0.012));
}
