// Specks of iron in flight: out of the ground, by way of Bolt's hand, onto his back, and from his back into the ship.
// Seen only; a speck stands for more grains as the amounts grow. One instanced mesh, drawn only while some of them fly.
import * as THREE from 'three';
import { scene } from '../render/renderer';

/** Never more in the air. */
const MAX = 150;
export const ironMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.06, 0.052, 0.045), roughness: 0.4, metalness: 0.7, emissive: new THREE.Color(0.03, 0.02, 0.012), flatShading: true });
const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), ironMat, MAX);
mesh.name = 'Grains';
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
mesh.frustumCulled = false;
mesh.visible = false;
mesh.count = 0;
const PLAIN = new THREE.Color(1, 1, 1), WARM = new THREE.Color(16, 9.5, 5), tint = new THREE.Color();
mesh.setColorAt(0, PLAIN); // allocates the colours before the first compile
scene.add(mesh);

/** Writes a place (world) that may move while the speck is on its way. */
export type Goal = (out: THREE.Vector3) => void;
export interface Flight {
  from: THREE.Vector3;
  to: Goal;
  /** it is drawn along by this first (his hand) */
  via?: Goal;
  /** s it takes, and s until it sets off */
  secs: number;
  wait?: number;
  /** how high it swings over the straight way, and its size (m) */
  arc: number;
  size: number;
  /** 0..1: the light at its goal falls on it as it comes near */
  lit?: number;
}
interface Speck {
  f: Flight;
  t: number;
  x: number;
  y: number;
  z: number;
  side: number;
  size: number;
  turn: number;
}
const live: Speck[] = [];
export const grainCount = (): number => live.length;
export function clearGrains(): void {
  live.length = mesh.count = 0;
  mesh.visible = false;
}
/** False when the air is full: the amounts do not mind. */
export function fly(f: Flight): boolean {
  if (live.length >= MAX) return false;
  live.push({ f, t: -(f.wait ?? 0) / f.secs, x: f.from.x, y: f.from.y, z: f.from.z, side: Math.random() - 0.5, size: f.size * (0.65 + 0.7 * Math.random()), turn: Math.random() * 6 });
  return true;
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), s3 = new THREE.Vector3();
/** Up to here a speck is with his hand. */
const HAND = 0.36;
function where(o: Speck): void {
  const { f, t } = o;
  f.to(b);
  let k = t, x = o.x, y = o.y, z = o.z;
  if (f.via) {
    f.via(a);
    a.x += o.side * 0.16;
    a.z += (((o.turn * 7) % 1) - 0.5) * 0.16;
    if (t < HAND) {
      k = t / HAND;
      const u = k * k * (3 - 2 * k);
      p.set(x + (a.x - x) * u, y + (a.y - y) * u + 0.1 * Math.sin(Math.PI * k), z + (a.z - z) * u);
      return;
    }
    k = (t - HAND) / (1 - HAND);
    ({ x, y, z } = a);
  }
  const u = f.via ? k : k * k * (3 - 2 * k), up = Math.sin(Math.PI * k);
  p.set(x + (b.x - x) * u + o.side * 0.45 * up, y + (b.y - y) * u + f.arc * up, z + (b.z - z) * u + o.side * 0.3 * up);
}
/** Once a frame. */
export function stepGrains(dt: number): void {
  if (!live.length) return;
  for (let i = live.length - 1; i >= 0; i--) {
    const o = live[i]!;
    if ((o.t += dt / o.f.secs) < 1) continue;
    live[i] = live[live.length - 1]!;
    live.pop();
  }
  let n = 0;
  for (const o of live) {
    if (o.t < 0) continue;
    where(o);
    const s = o.size * Math.min(1, o.t * 9) * Math.min(1, (1 - o.t) * 9), near = (o.f.lit ?? 0) * Math.max(0, (o.t - 0.45) / 0.55) ** 2;
    mesh.setMatrixAt(n, m4.compose(p, q.setFromEuler(e.set(o.turn + o.t * 5, o.turn * 2 + o.t * 4, 0)), s3.set(s, s * 0.8, s)));
    mesh.setColorAt(n++, tint.copy(PLAIN).lerp(WARM, near));
  }
  mesh.count = n;
  mesh.visible = n > 0;
  mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
}
