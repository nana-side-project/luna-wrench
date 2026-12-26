// Where the ship takes the iron in: three round hatches low on the hull, one on each side between two legs. The one
// nearest to Bolt opens while he hands in and closes again. Two draw calls near by, one more while it is open.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { IRON_FEEL as F } from '../config/tuning';
import { smooth } from '../core/math';
import { V, col } from '../core/three-helpers';
import { camera } from '../render/renderer';
import { halo } from './halo';
import { rocket } from './rocket';

/** In the ship's own frame: azimuth (degrees, 0 = +z, midway between the feet) and height (m). */
const PLACES = [[34, 4.54], [166, 4.54], [270, 4.54]] as const;
const R = 0.27;
/** Farther from the camera than this they are a few pixels: not drawn. */
const SEEN = 45;

interface Port {
  at: THREE.Matrix4;
  /** the mouth, in the world */
  mouth: THREE.Vector3;
  open: number;
}
/** The hull's radius at the height of the hatches, and how much it narrows per metre up. */
const HULL = { r: 1.9, y: 4.4, taper: 0.093, off: 0.035 };
const ports: Port[] = PLACES.map(([deg, y]) => {
  const a = THREE.MathUtils.degToRad(deg), out = V(Math.sin(a), 0, Math.cos(a)), up = V(-out.x * HULL.taper, 1, -out.z * HULL.taper).normalize(), n = V(out.x, HULL.taper, out.z).normalize();
  const p = out.multiplyScalar(HULL.r - HULL.taper * (y - HULL.y) + HULL.off).setY(y);
  return { at: new THREE.Matrix4().makeBasis(up.clone().cross(n), up, n).setPosition(p), mouth: p.clone().addScaledVector(n, 0.02).applyMatrix4(rocket.inner.matrixWorld), open: 0 };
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
  const one = [paint(new THREE.TorusGeometry(R + 0.03, 0.032, 6, 24), '#4a4745'), paint(new THREE.CircleGeometry(R + 0.01, 24), '#120d0a', 0.5), paint(new THREE.RingGeometry(R * 0.5, R * 0.8, 20).translate(0, 0, 0.004), '#3a2a1e', 0.5)];
  for (let i = 0; i < 8; i++) one.push(paint(new THREE.CylinderGeometry(0.016, 0.018, 0.02, 6).rotateX(Math.PI / 2).translate(Math.cos((i * Math.PI) / 4 + 0.39) * (R + 0.082), Math.sin((i * Math.PI) / 4 + 0.39) * (R + 0.082), 0.012), '#8b8680'));
  const g = mergeGeometries(one);
  return new THREE.Mesh(mergeGeometries(ports.map((p) => g.clone().applyMatrix4(p.at))), metal);
})();
/** A slightly domed lid with a grip, hinged at its upper edge (origin). */
const lids = ((): THREE.InstancedMesh => {
  const g = mergeGeometries([
    paint(new THREE.SphereGeometry(1, 22, 4, 0, Math.PI * 2, 0, 0.5).rotateX(Math.PI / 2).scale(R / Math.sin(0.5), R / Math.sin(0.5), 0.35).translate(0, -R, -0.35 * Math.cos(0.5) + 0.02), '#cfc4b0'),
    paint(new THREE.CircleGeometry(R, 22).rotateY(Math.PI).translate(0, -R, 0.018), '#4a4745'),
    paint(new THREE.TorusGeometry(R - 0.02, 0.014, 4, 22).translate(0, -R, 0.024), '#d9682a'),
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
/** Warmth from within, only while it stands open. */
const glow = halo('#ff9a44', 1.15, 0);
glow.visible = false;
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
export function openIntake(x: number, z: number): THREE.Vector3 {
  want = last = nearestPort(x, z);
  return ports[want]!.mouth;
}
export function closeIntake(): void {
  want = -1;
}
/** Sand runs in just now: a little brighter. */
export const feedIntake = (): void => void (shine = 1);
/** She has it all: warmth shows once round the closing lid, and fades. k 0..1. */
export function warmIntake(k: number): void {
  warm.k = k;
  warm.t = 0;
}
const warm = { k: 0, t: 9 };
/** How far the last one used is open. */
export const intakeOpen = (): number => ports[last]!.open;
/** Once a frame. */
export function stepIntake(dt: number): void {
  const seen = camera.position.lengthSq() < SEEN * SEEN;
  frame.visible = lids.visible = seen;
  ports.forEach((p, i) => {
    const to = i === want ? 1 : 0;
    if (p.open === to) return;
    p.open = Math.max(0, Math.min(1, p.open + (to ? dt / F.open : -dt / F.shut)));
    setLid(i);
  });
  shine = Math.max(0, shine - dt * 4);
  const p = ports[last]!;
  warm.t += dt;
  const after = warm.k * smooth(0, 0.35, warm.t) * (1 - smooth(0.5, 1.9, warm.t));
  glow.visible = seen && (p.open > 0 || after > 0.004);
  if (!glow.visible) return;
  glow.material.opacity = Math.max(p.open * (0.2 + 0.2 * shine), after);
  glow.position.setFromMatrixPosition(p.at).addScaledVector(V(p.at.elements[8]!, p.at.elements[9]!, p.at.elements[10]!), 0.1);
}
