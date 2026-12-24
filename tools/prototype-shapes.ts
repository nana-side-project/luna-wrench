// The approved shapes of the rock landmarks: the prototype's own geometry. art/blender/game_landmarks.py remodels them
// (tools/ground-data.ts hands them over) and tests/unit/landscape.test.ts compares the result with them.
import * as THREE from 'three';
import { noise3 } from '../src/core/math';

export interface Shape {
  name: string;
  /** triangles, 9 numbers each, in the landmark's own frame (y up) */
  tris: number[];
}

function jitterGeo(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = 0.72 + noise3(x * 1.7 + seed, y * 1.7, z * 1.7) * 0.56;
    p.setXYZ(i, x * s, y * s * 0.82, z * s);
  }
  return g;
}

function flat(name: string, g: THREE.BufferGeometry, m: THREE.Matrix4): Shape {
  const t = (g.index ? g.toNonIndexed() : g).applyMatrix4(m);
  return { name, tris: Array.from(t.attributes.position.array as Float32Array, (v) => Math.round(v * 1e4) / 1e4) };
}

/** The prototype's rabbit rock, wall rock and ridge stones, exactly as approved (parts of one landmark share its frame). */
export function prototypeShapes(): Shape[] {
  const out: Shape[] = [], M = (): THREE.Matrix4 => new THREE.Matrix4();
  const ear = (seed: number, side: number, hgt: number): void => {
    const g = new THREE.CylinderGeometry(0.5, 1.75, hgt, 10, 14), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = (y + hgt / 2) / hgt, n = noise3(x * 0.9 + seed, y * 0.32, z * 0.9 + seed);
      p.setXYZ(i, x * (0.82 + n * 0.4) + side * t * t * 1.9, y, z * (0.5 + n * 0.22));
    }
    out.push(flat(side < 0 ? 'rabbit.earL' : 'rabbit.earR', g, M().makeTranslation(side * 3.7, hgt / 2 - 0.6, 0)));
  };
  ear(3, -1, 14.5);
  ear(9, 1, 13.2);
  out.push(flat('rabbit.mound', jitterGeo(21), M().makeTranslation(0, 0.2, 0).multiply(M().makeScale(7.5, 2.2, 4.8))));
  for (let k = -2; k <= 2; k++) {
    const r = 1.2 + (k % 2 ? 0.15 : 0);
    out.push(flat(`ridge.${k + 2}`, jitterGeo(40 + k), M().makeRotationY(k).multiply(M().makeScale(r, 0.8, r)).premultiply(M().makeTranslation(0, 0.3, 0))));
  }
  ([[-6.4, 7.6, 6.8], [-0.6, 9.2, 7.4], [5.6, 8.1, 6.6]] as const).forEach(([x, h, w], i) => {
    const g = new THREE.BoxGeometry(w, h, 3.2, 6, 10, 3), q = g.attributes.position;
    for (let k = 0; k < q.count; k++) {
      const px = q.getX(k), py = q.getY(k), pz = q.getZ(k), n = noise3(px * 0.45 + i * 7, py * 0.3, pz * 0.6), n2 = noise3(px * 1.3, py * 1.1 + i, pz * 1.3);
      q.setXYZ(k, px * (0.78 + n * 0.42) + (n2 - 0.5) * 0.5, py + (py > 0 ? (n - 0.3) * 2.2 : 0), pz * (0.5 + n * 1.0) + (n2 - 0.5) * 0.6);
    }
    out.push(flat(`wall.${i}`, g, M().makeTranslation(x, h / 2 - 0.8, (i - 1) * 0.6).multiply(M().makeRotationZ((i - 1) * 0.06))));
  });
  return out;
}
