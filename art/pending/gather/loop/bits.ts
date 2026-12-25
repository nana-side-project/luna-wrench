// Grains in flight: dark bits that hop off the soil to the comb and on into the basket, or from the basket to the ship.
// One instanced mesh. A bit stands for more grains as the rates grow, so there are never more than MAX of them.
import * as THREE from 'three';
import { scene } from '../render/renderer';

const MAX = 240;
export const bitMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.055, 0.05, 0.05), roughness: 0.38, metalness: 0.75, emissive: new THREE.Color(0.075, 0.042, 0.02) });
const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), bitMat, MAX);
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
mesh.frustumCulled = false;
mesh.name = 'Bits';
mesh.count = 0;
// iron as it is, and grains that carry the ship's lamp light so that a stream shows against the dark
const PLAIN = new THREE.Color(1, 1, 1), WARM = new THREE.Color('#ffc98a').multiplyScalar(26);
mesh.setColorAt(0, PLAIN);
scene.add(mesh);

export type Goal = (out: THREE.Vector3) => void;
interface Bit { t: number; dur: number; x: number; y: number; z: number; hop: number; side: number; s: number; r: number; goal: Goal; via: Goal | null; warm: boolean }
const live: Bit[] = [];
export const bitCount = (): number => live.length;
export function clearBits(): void {
  live.length = 0;
  mesh.count = 0;
}
/** Send a bit from a place to a (moving) goal, by way of `via` if given. hop: how high it jumps first. */
export function sendBit(x: number, y: number, z: number, goal: Goal, dur: number, hop: number, size: number, via: Goal | null = null, warm = false): void {
  if (live.length >= MAX) return;
  live.push({ t: 0, dur, x, y, z, hop, side: Math.random() - 0.5, s: size * (0.7 + Math.random() * 0.6), r: Math.random() * 6, goal, via, warm });
}
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), sc = new THREE.Vector3();
export function updateBits(dt: number): void {
  let n = 0;
  for (let i = live.length - 1; i >= 0; i--) {
    const o = live[i]!;
    o.t += dt / o.dur;
    if (o.t >= 1) {
      live[i] = live[live.length - 1]!;
      live.pop();
    }
  }
  for (const o of live) {
    const t = o.t;
    o.goal(b);
    if (o.via) {
      // up from the soil to the comb, then a second, higher arc into the basket
      o.via(a);
      a.x += o.side * 0.5;
      a.z += o.side * 0.3;
      if (t < 0.45) {
        const k = t / 0.45, u = k * k * (0.4 + 0.6 * k);
        p.set(o.x + (a.x - o.x) * u, o.y + (a.y + 0.12 - o.y) * u + o.hop * Math.sin(Math.PI * k), o.z + (a.z - o.z) * u);
      } else {
        const k = (t - 0.45) / 0.55, u = k * k * (3 - 2 * k);
        p.copy(a).lerp(b, u);
        p.y += 0.12 * (1 - k) + 0.42 * Math.sin(Math.PI * k);
      }
    } else {
      const u = t * t * (3 - 2 * t);
      p.set(o.x + (b.x - o.x) * u + o.side * 0.6 * Math.sin(Math.PI * t), o.y + (b.y - o.y) * u + o.hop * Math.sin(Math.PI * t), o.z + (b.z - o.z) * u + o.side * 0.4 * Math.sin(Math.PI * t));
    }
    const s = o.s * Math.min(1, t * 8) * (t > 0.85 ? (1 - t) / 0.15 : 1);
    m.compose(p, q.setFromEuler(e.set(o.r + t * 5, o.r * 2 + t * 4, 0)), sc.set(s, s * 0.8, s));
    mesh.setColorAt(n, o.warm ? WARM : PLAIN);
    mesh.setMatrixAt(n++, m);
  }
  mesh.count = n;
  mesh.visible = n > 0;
  if (n) {
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, n * 16);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.clearUpdateRanges();
    mesh.instanceColor!.addUpdateRange(0, n * 3);
    mesh.instanceColor!.needsUpdate = true;
  }
}
