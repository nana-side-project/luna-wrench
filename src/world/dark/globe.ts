// What the white globe sees round itself: for each direction and distance, how steeply up light still passes over everything that stands
// between (rock and snow apart from the clear ice). The shaders read shadows from this table (shade.ts: globeAt); no shadow map.
// Also the frost that light has lifted: a small map of the whole crater he draws on without knowing it.
import * as THREE from 'three';
import { BLADES, DOWN, ORIGIN, PLAN, ROCKS, groundAt, inSnow, outside, type Point } from './plan';

const N = 160, M = 40, FAR = 64, data = new Uint16Array(N * M * 2), half = THREE.DataUtils.toHalfFloat, BACK = 6;
export const horizon = new THREE.DataTexture(data, N, M, THREE.RGFormat, THREE.HalfFloatType);
horizon.wrapS = THREE.RepeatWrapping;
horizon.magFilter = horizon.minFilter = THREE.LinearFilter;
const seen = { u: 1e9, v: 1e9, h: 0 };
/** Worked out anew only when the globe has moved by `least` m: it is the dearest sum of a frame in which he carries it. */
export function lookRound(g: Point, least = 0.04): void {
  if (Math.hypot(g.u - seen.u, g.v - seen.v, g.h - seen.h) < least) return;
  Object.assign(seen, g);
  const steps = 88;
  for (let i = 0; i < N; i++) {
    // the table's direction is that of the shader: atan(east, south), 0..1 round
    const a = (i + 0.5) / N * 2 * Math.PI, du = Math.sin(a), dv = -Math.cos(a);
    // where this ray meets a blade
    const ice: [number, number][] = [];
    for (const b of BLADES) {
      const ex = b.b.u - b.a.u, ey = b.b.v - b.a.v, det = du * -ey + dv * ex;
      if (Math.abs(det) < 1e-6) continue;
      const px = b.a.u - g.u, py = b.a.v - g.v, t = (px * -ey + py * ex) / det, k = (du * py - dv * px) / det;
      if (t > 0.3 && k > 0 && k < 1) ice.push([t, (b.top - g.h) / t]);
    }
    let rock = -9, clear = -9, m = 0;
    for (let s = 1; s <= steps && m < M; s++) {
      const r = FAR * (s / steps) ** 1.6, u = g.u + du * r, v = g.v + dv * r;
      // the high wall is drawn as much as BACK further out, in ledges (ground.ts): it throws no shadow on itself, or the edge of the light runs up it in even teeth
      const q = outside(PLAN.floor, u, v) > 0 ? Math.max(0, r - BACK) : r;
      let h = groundAt(g.u + du * q, g.v + dv * q) - 0.3;
      if (h < DOWN + PLAN.flower.snow && inSnow(u, v)) h = DOWN + PLAN.flower.snow;
      for (const k of ROCKS) if (Math.hypot(u - k.u, v - k.v) < k.r) h = Math.max(h, k.top);
      rock = Math.max(rock, (h - g.h) / r);
      for (const [t, e] of ice) if (t < r) clear = Math.max(clear, e);
      while (m < M && FAR * ((m + 0.5) / M) ** 1.6 <= r) {
        const o = (m++ * N + i) * 2;
        data[o] = half(rock);
        data[o + 1] = half(clear);
      }
    }
  }
  horizon.needsUpdate = true;
}

/* ---------- the frost he has lifted ---------- */
const SIZE = 128, frost = new Uint8Array(SIZE * SIZE), exact = new Float32Array(SIZE * SIZE);
export const trace = new THREE.DataTexture(frost, SIZE, SIZE, THREE.RedFormat, THREE.UnsignedByteType);
trace.magFilter = trace.minFilter = THREE.LinearFilter;
/** Its middle in the world, and m of one side (shade: vec2((x - x0) / side, (z - z0) / side)). */
export const TRACE = { x0: ORIGIN.x - 64, z0: ORIGIN.z - 64, side: 128 } as const;
let wait = 0, dirty = false;
/** Light rests on the ground at (x, z), r m wide, for `amount` (1: all of it gone). */
export function lift(x: number, z: number, r: number, amount: number): void {
  const cx = x - TRACE.x0, cy = z - TRACE.z0;
  for (let j = Math.max(0, Math.floor(cy - r - 1)); j <= Math.min(SIZE - 1, cy + r + 1); j++)
    for (let i = Math.max(0, Math.floor(cx - r - 1)); i <= Math.min(SIZE - 1, cx + r + 1); i++) {
      const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy), k = Math.max(0, 1 - Math.max(0, d - r * 0.4) / (r * 0.6 + 0.6)), n = j * SIZE + i;
      if (!k || exact[n]! >= 1) continue;
      exact[n] = Math.min(1, exact[n]! + amount * k);
      frost[n] = Math.round(exact[n]! * 255);
      dirty = true;
    }
}
export function sendTrace(rdt: number): void {
  if ((wait -= rdt) > 0 || !dirty) return;
  wait = 0.1;
  dirty = false;
  trace.needsUpdate = true;
}
export function freshFrost(): void {
  exact.fill(0);
  frost.fill(0);
  trace.needsUpdate = true;
}
