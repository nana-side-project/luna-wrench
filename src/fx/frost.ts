// Frost glints: tiny blue sparkles that twinkle on the ground of every permanent shadow.
import * as THREE from 'three';
import { mulberry32 } from '../core/math';
import { dotTex } from '../core/three-helpers';
import { scene } from '../render/renderer';
import { SHADOWZ } from '../world/layout';
import { heightAt } from '../world/terrain';

export const frost = (() => {
  const list: [number, number, number, number][] = []; // x, y, z, phase
  const r = mulberry32(9);
  SHADOWZ.forEach((s) => {
    for (let i = 0; i < 110; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * s.r * 0.85, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
      list.push([x, heightAt(x, z) + 0.04, z, r() * 10]);
    }
  });
  const pos = new Float32Array(list.length * 3), c = new Float32Array(list.length * 3);
  list.forEach((p, i) => {
    pos.set([p[0], p[1], p[2]], i * 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.13, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(pts);
  return { list, c, g, pts };
})();

/** Per-frame twinkle (T is game time in seconds). */
export function updateFrost(T: number): void {
  for (let i = 0; i < frost.list.length; i++) {
    const s = frost.list[i][3], v = Math.max(0, Math.sin(T * 2.2 + s * 7)) ** 6;
    frost.c[i * 3] = 0.35 * v;
    frost.c[i * 3 + 1] = 0.7 * v;
    frost.c[i * 3 + 2] = 1.0 * v;
  }
  frost.g.attributes.color.needsUpdate = true;
}
