// A boot print seen from near by, as a small picture of light and shadow: its relief, and what the low sun makes of it. Pure; drawn by
// deep-print.ts.
import { clamp01, lerp, noise2, smooth } from '../core/math';

/** The patch round a print (m), its texels, and the sole in it: half its width and length, how round its corners, how deep it is. */
export const PATCH = { w: 0.5, l: 0.68, nx: 224, nz: 304 } as const, SOLE = { w: 0.125, l: 0.2, round: 0.07, deep: 0.03, bars: 6, bar: 0.02 } as const;

/** m beside the edge of the sole: < 0 in it. x: to his left, z: towards the toe. */
function edge(x: number, z: number): number {
  const wob = (noise2(x * 34 + 7, z * 34 + 3) - 0.5) * 0.014 + (noise2(x * 110, z * 110 + 9) - 0.5) * 0.006;
  const qx = Math.abs(x) - SOLE.w + SOLE.round, qz = Math.abs(z) - SOLE.l + SOLE.round;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(0, Math.max(qx, qz)) - SOLE.round + wob;
}
/** The height of the dust there (m), 0: as it lies all round. */
export function pressed(x: number, z: number): number {
  const d = edge(x, z), sole = smooth(0.006, -0.008, d), crumb = noise2(x * 60 + 31, z * 60);
  const u = ((z + SOLE.l) / (2 * SOLE.l)) * SOLE.bars, off = Math.abs(u - Math.floor(u) - 0.5) + (noise2(x * 45, z * 45 + 60) - 0.5) * 0.09;
  const bar = smooth(0.29, 0.19, off) * smooth(-0.012, -0.03, d) * (0.8 + 0.2 * crumb);
  const rim = Math.exp(-(((d - 0.018) / 0.014) ** 2)) * (0.004 + 0.008 * crumb), dust = (noise2(x * 130, z * 130 + 20) - 0.5) * 0.0016;
  return sole * (bar * SOLE.bar - SOLE.deep) + rim + dust;
}
/** The light on it, for the sun at `sun` in its own frame (x: his left, y: up, z: the toe): r: of the sun, 128 as on the flat dust; g: of the sky; a. */
export function printLight(sun: { x: number; y: number; z: number }): Uint8Array<ArrayBuffer> {
  const { nx, nz, w, l } = PATCH, h = new Float32Array(nx * nz), out = new Uint8Array(nx * nz * 4), e = w / nx, top = 0.014;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = pressed((i + 0.5) * e - w / 2, ((j + 0.5) / nz - 0.5) * l);
  const at = (i: number, j: number): number => h[Math.min(nz - 1, Math.max(0, Math.round(j))) * nx + Math.min(nx - 1, Math.max(0, Math.round(i)))]!;
  const up = Math.max(0.05, sun.y), flat = Math.max(1e-3, Math.hypot(sun.x, sun.z)), rise = up / flat;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const y = h[j * nx + i]!, k = (j * nx + i) * 4, gx = (at(i + 1, j) - at(i - 1, j)) / (2 * e), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * e);
      const face = Math.max(0, (up - gx * sun.x - gz * sun.z) / Math.hypot(gx, 1, gz)) / up;
      let open = 1;
      for (let s = 1.5; y + s * e * rise < top; s += 1) open = Math.min(open, (y + s * e * rise - at(i + (sun.x / flat) * s, j + (sun.z / flat) * s)) / 0.0018 + 0.6);
      const x = (i + 0.5) * e - w / 2, z = ((j + 0.5) / nz - 0.5) * l, d = edge(x, z);
      out[k] = Math.min(255, 128 * Math.min(face, 1.9) * clamp01(open));
      out[k + 1] = 255 * lerp(1, 0.62, clamp01(-y / SOLE.deep));
      out[k + 3] = 255 * smooth(0.085, 0.03, d);
    }
  return out;
}
