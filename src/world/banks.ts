// Soil banked against rocks and ruins: the shape of one bank, how it lies on the ground, and where the banks of the
// rabbit rock and the wall rock are. Pure, so that tests/unit/landscape.test.ts can check that Bolt never wades in them.
import * as THREE from 'three';
import { noise2, noise3, rad } from '../core/math';
import { RABBIT, WALL_C } from './layout';
import { heightAt } from './terrain';

/** A bank at x, z with half-widths w (along its own x) and l, height h in the middle, turned by yaw. */
export interface Bank {
  x: number;
  z: number;
  w: number;
  h: number;
  l: number;
  yaw: number;
}

/** A low uneven dome with a hollow top edge dying out into the soil: radius 1, height 0.36. */
export const MOUND: { pos: number[]; idx: number[] } = (() => {
  const A = 14, R = [0, 0.38, 0.62, 0.82, 1], H = [0.33, 0.31, 0.2, 0.06, -0.12], pos: number[] = [], idx: number[] = [];
  for (let r = 0; r < R.length; r++)
    for (let a = 0; a < A; a++) {
      const an = (a / A) * Math.PI * 2, w = 1 + (noise3(Math.cos(an) * 1.9 + 5, Math.sin(an) * 1.9, 1) - 0.5) * 1.0;
      const y = H[r] * (r ? 0.75 + noise3(Math.cos(an) * 2 + 9, Math.sin(an) * 2, r) * 0.5 : 1); // one height in the middle, or its points stick out like straws
      pos.push(Math.cos(an) * R[r] * w, y, Math.sin(an) * R[r] * w);
      if (r) {
        const p = (r - 1) * A + a, b = (r - 1) * A + ((a + 1) % A);
        if (r > 1) idx.push(p, b, p + A); // the innermost ring is one point
        idx.push(b, b + A, p + A);
      }
    }
  return { pos, idx };
})();

const UP = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q = new THREE.Quaternion(), t = new THREE.Quaternion();
/** Lays a bank on the slope of the ground. */
export function bankMatrix(b: Bank, out = new THREE.Matrix4()): THREE.Matrix4 {
  const e = 0.6;
  n.set(heightAt(b.x - e, b.z) - heightAt(b.x + e, b.z), 2 * e, heightAt(b.x, b.z - e) - heightAt(b.x, b.z + e)).normalize();
  q.setFromUnitVectors(UP, n).multiply(t.setFromAxisAngle(UP, b.yaw));
  return out.compose(new THREE.Vector3(b.x, heightAt(b.x, b.z) - 0.02, b.z), q, new THREE.Vector3(b.w, b.h / 0.36, b.l));
}

/** A bank at x, z of the frame of a landmark that is turned by yaw (default: the 15 degrees of ED2). */
export function bankAt(p: { x: number; z: number }, x: number, z: number, w: number, h: number, l: number, yaw = -rad(15), turn = 0): Bank {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: p.x + x * c + z * s, z: p.z - x * s + z * c, w, h, l, yaw: yaw + turn };
}

/** The rabbit rock's round obstacles in its own frame: x along the ears (z = 0), radius, height if Bolt can jump over it. */
export const RABBIT_COLLIDERS = [{ x: -3.7, r: 2.0 }, { x: 3.7, r: 2.0 }, { x: 0, r: 3.4, h: 2.2 }] as const;
/** The same for the wall rock: one every 2.4 m along it. */
export const WALL_COLLIDERS = { from: -8.5, to: 8.6, step: 2.4, r: 1.9 } as const;

/** Banks against the plinth of the rabbit rock. They run out where Bolt can stand. */
export const RABBIT_BANKS: Bank[] = ([[1, -78], [1, -26], [1, 26], [1, 78], [0, 102], [0, 154], [0, 206], [0, 258], [2, 62], [2, 90], [2, 118], [2, 242], [2, 270], [2, 298]] as const).map(([k, deg], i) => {
  const { x, r } = RABBIT_COLLIDERS[k], a = rad(deg), d = r - 0.15;
  return bankAt(RABBIT, x + Math.cos(a) * d, Math.sin(a) * d, 1.2, 0.2 + 0.14 * noise2(i * 1.7, 3), 0.7, -rad(15), Math.PI / 2 - a);
});
/** Along both feet of the wall rock. */
export const WALL_BANKS: Bank[] = ([[-7.6, 1.4, 2.4, 0.5, 0.75], [-4.6, 1.4, 2.2, 0.4, 0.75], [-1.6, 1.4, 2.2, 0.55, 0.75], [1.6, 1.4, 2.3, 0.42, 0.75], [4.4, 1.4, 2, 0.5, 0.75], [7.4, 1.4, 2.2, 0.45, 0.75], [-6.6, -1.4, 2.6, 0.5, 0.75], [-3, -1.4, 2.2, 0.4, 0.75], [0.4, -1.4, 2.6, 0.5, 0.75], [3.6, -1.4, 2.2, 0.4, 0.75], [6.8, -1.4, 2.4, 0.5, 0.75]] as const)
  .map(([x, z, w, h, l]) => bankAt(WALL_C, x, z, w, h, l));
