// Grains of iron that stand up round Bolt's boots and lie down again: the magnets in his palms, with which he picks up
// screws, pull at them as he passes. One instanced mesh, drawn only while some of them stand, and never beside the ship,
// where the picture is full. Seen only: nothing to pick up.
import * as THREE from 'three';
import { FILINGS as F } from '../config/tuning';
import { smooth } from '../core/math';
import { scene } from '../render/renderer';
import { FILING_LIFE, risen } from './beats';
import { ironNow } from '../world/iron-dug';
import { heightAt } from '../world/terrain';

/** A tuft of filings on a magnet: short straight needles all round, like a sea urchin (not like a blade of grass). 1 m high, scaled down. */
function tuft(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), tip = new THREE.Vector3();
  for (let i = 0; i < 13; i++) {
    // evenly over a half ball, all as long
    const up = 1 - (i / 13) * 0.85, t = i * 2.4, out = Math.sqrt(1 - up * up), x = Math.cos(t) * out * 0.25, z = Math.sin(t) * out * 0.25;
    tip.set(Math.cos(t) * out, up, Math.sin(t) * out);
    for (let k = 0; k < 3; k++) {
      const p = t + (k / 3) * Math.PI * 2, q = p + (Math.PI * 2) / 3;
      a.set(x + Math.cos(p) * 0.075, 0, z + Math.sin(p) * 0.075);
      b.set(x + Math.cos(q) * 0.075, 0, z + Math.sin(q) * 0.075);
      n.set(Math.cos((p + q) / 2), 0.15, Math.sin((p + q) / 2)).normalize();
      for (const v of [b, a, tip]) {
        pos.push(v.x, v.y, v.z);
        nor.push(n.x, n.y, n.z);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
const mesh = new THREE.InstancedMesh(tuft(), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.14, 0.16, 0.2), roughness: 0.4, metalness: 0.6 }), F.max);
mesh.name = 'Filings';
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
mesh.frustumCulled = false;
mesh.receiveShadow = true;
mesh.visible = false;
mesh.count = 0;
scene.add(mesh);

interface Grain { t: number; x: number; y: number; z: number; size: number; turn: number; lean: THREE.Vector3 }
const live: Grain[] = [];
/** Standing or on their way (for the tests). */
export const filingCount = (): number => live.length;

/**
 * A boot came down at (x, z), Bolt stands at (bx, bz): some of the iron round it stirs. How many grains did. far: also what
 * lies a few steps off, beside pale sand he walks on (as long as he has not dug any: the ground itself points to it).
 */
export function stirIron(x: number, z: number, bx: number, bz: number, far = false): number {
  const clear = far ? F.clearFar : F.clear, reach = far ? F.far : F.ring[1];
  if (x * x + z * z < clear * clear || (!far && ironNow(x, z) < 0.5)) return 0;
  let n = 0;
  for (let i = 0; i < F.perStep && live.length < F.max; i++) {
    const a = Math.random() * Math.PI * 2, r = F.ring[0] + (reach - F.ring[0]) * Math.random(), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (ironNow(px, pz) < 0.6) continue;
    const d = Math.hypot(bx - px, bz - pz) || 1;
    // the axis they fall and rise about: they lean towards him as they stand
    live.push({ t: -0.16 * Math.random(), x: px, y: heightAt(px, pz), z: pz, size: F.size * (0.6 + 0.6 * Math.random()), turn: Math.random() * 6.28, lean: new THREE.Vector3((bz - pz) / d, 0, -(bx - px) / d) });
    n++;
  }
  return n;
}
export function clearFilings(): void {
  live.length = 0;
  mesh.visible = false;
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qt = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** Once a frame. */
export function stepFilings(dt: number): void {
  if (!live.length) return;
  for (let i = live.length - 1; i >= 0; i--) if ((live[i]!.t += dt) > FILING_LIFE) live.splice(i, 1);
  live.forEach((g, i) => {
    const k = risen(g.t);
    q.setFromAxisAngle(g.lean, 1.45 - 1.25 * k).multiply(qt.setFromAxisAngle(UP, g.turn));
    mesh.setMatrixAt(i, m4.compose(p.set(g.x, g.y - 0.01, g.z), q, s.setScalar(g.size * smooth(0, 0.4, k))));
  });
  mesh.count = live.length;
  mesh.visible = live.length > 0;
  mesh.instanceMatrix.needsUpdate = true;
}
