// The terrain light bake, as pure computation (tools/bake-terrain.ts writes the result; tests re-run pieces of it).
// For each authored bake box (areas/*.ts `bake`) it samples, from a cached height grid:
//   horizon : 16 horizon elevations per vertex (azimuths 0, 22.5, ... deg), Uint8 in 0.25 deg steps, 2 m grid
//   sunVis  : sun visibility on the ground at the chapter's tau, Uint8 0..255, 1 m grid
//   earth   : Earth above the horizon from Bolt's eye (1.55 m), Uint8 0/1, 1 m grid
//   w       : view factor of sunlit ground (light.ts viewFactorRef), Uint8 in 0.001 steps, 1 m grid
//   wT      : the thermal view factor (w made monotone outward from the crater's pit), Uint8 in 0.0004 steps, on a
//             polar grid round the pit (72 azimuths x 0.5 m rings out to 64 m)
// plus a hash of heightAt sampled every 8 m in the boxes, so a unit test notices when the terrain changed and the
// bake is stale. Pure: no DOM, no three.js, no file access.
import { EYE_H, GROUND_LIFT, WORLD_H_MAX, horizonEl, sunVisOf, viewFactorRef, type HeightFn } from './light';
import { EARTH_AZEL, sunAzEl } from './sun';

export const BAKE_VERSION = 1;
export const HORIZON_BINS = 16;
/** degrees per stored horizon unit (Uint8: 0 .. 63.75 deg) */
export const HORIZON_Q = 0.25;
/** view factor per stored unit (Uint8: 0 .. 0.255) */
export const W_Q = 0.001;
/** thermal view factor per stored unit (Uint8: 0 .. 0.102; anything above reads past the -205 clamp anyway) */
export const WT_Q = 0.0004;

export type BakeLayer = 'horizon' | 'sunVis' | 'earth' | 'w' | 'wT';
/** Grid spacing (m) per layer. The horizon uses 2 m (not the 1 m of chapter2.md 8.5) to keep the data small. */
export const LAYER_STEP: Record<Exclude<BakeLayer, 'wT'>, number> = { horizon: 2, sunVis: 1, earth: 1, w: 1 };
const LAYER_STRIDE: Record<Exclude<BakeLayer, 'wT'>, number> = { horizon: HORIZON_BINS, sunVis: 1, earth: 1, w: 1 };
/** The thermal layer's polar grid: azimuth steps, ring spacing (m) and rings (0 .. 64 m). */
export const WT_POLAR = { nth: 72, dr: 0.5, nr: 129 } as const;
/** Arc length (m) of the angular smoothing of the thermal layer (each side). */
export const WT_ARC = 1.5;

/** An authored bake box (world x and z ranges) and the layers it needs. */
export interface BakeBoxSpec {
  id: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  layers: readonly BakeLayer[];
  /** for 'wT': the coldest point (the pit) the thermal view factor must fall toward */
  sink?: { x: number; z: number };
}

/**
 * A polar grid round (cx, cz): sample (k, i) is at compass azimuth k 360/nth deg, distance i dr m; one byte each,
 * index offset + i nth + k. Beyond the last ring the last ring's value holds.
 */
export interface PolarGrid {
  cx: number;
  cz: number;
  nth: number;
  dr: number;
  nr: number;
  offset: number;
}

/** Where one layer of one box sits in the byte blob. Vertex (i, j) is at world (x0 + i step, z0 + j step). */
export interface BakeGrid {
  step: number;
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  offset: number;
  stride: number;
}
export interface BakeBoxMeta {
  id: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  layers: Partial<Record<Exclude<BakeLayer, 'wT'>, BakeGrid>>;
  /** the thermal view factor, when the box bakes 'wT' */
  wT?: PolarGrid;
}
export interface BakeMeta {
  version: number;
  tau: number;
  sunAz: number;
  sunEl: number;
  heightHash: string;
  bytes: number;
  boxes: BakeBoxMeta[];
}

/** Step (m) of the height samples in heightHash. */
export const HASH_STEP = 1;

/**
 * A hash of everything the bake depends on (FNV-1a): `inputs` (the authored feature specs of every area, as JSON: the
 * horizons reach HORIZON_MAX_D beyond the boxes, so a change anywhere in the world counts, not only inside them), the
 * bake version and tau, and heightAt (to the millimetre) every HASH_STEP m inside the boxes (the chapter-1 ground
 * there, which no spec holds).
 */
export function heightHash(boxes: readonly BakeBoxSpec[], h: HeightFn, inputs: unknown = null, tau = 0): string {
  let hash = 0x811c9dc5;
  const mix = (v: number): void => {
    for (let k = 0; k < 4; k++) {
      hash ^= v & 0xff;
      hash = Math.imul(hash, 0x01000193) >>> 0;
      v >>= 8;
    }
  };
  const text = JSON.stringify([BAKE_VERSION, tau, boxes, inputs]);
  for (let i = 0; i < text.length; i++) mix(text.charCodeAt(i));
  for (const b of boxes)
    for (let z = b.z0; z <= b.z1 + 1e-9; z += HASH_STEP)
      for (let x = b.x0; x <= b.x1 + 1e-9; x += HASH_STEP) {
        h(x, z); // the crater's ground answers from a float table that fills as it is asked: only the second answer is the lasting one
        mix(Math.round(h(x, z) * 1000) | 0);
      }
  return hash.toString(16).padStart(8, '0');
}

/** A cached height grid: bilinear over [x0, x1] x [z0, z1] at `step` m; outside it falls back to `h`. */
export function gridHeights(h: HeightFn, x0: number, z0: number, x1: number, z1: number, step: number): HeightFn {
  const nx = Math.round((x1 - x0) / step) + 1, nz = Math.round((z1 - z0) / step) + 1;
  const g = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) g[j * nx + i] = h(x0 + i * step, z0 + j * step);
  const inv = 1 / step;
  return (x, z) => {
    const fx = (x - x0) * inv, fz = (z - z0) * inv;
    const i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return h(x, z);
    const tx = fx - i, tz = fz - j, k = j * nx + i;
    const a = g[k] + (g[k + 1] - g[k]) * tx, b = g[k + nx] + (g[k + nx + 1] - g[k + nx]) * tx;
    return a + (b - a) * tz;
  };
}

const gridOf = (b: BakeBoxSpec, layer: Exclude<BakeLayer, 'wT'>, offset: number): BakeGrid => {
  const step = LAYER_STEP[layer];
  return { step, x0: b.x0, z0: b.z0, nx: Math.floor((b.x1 - b.x0) / step + 1e-9) + 1, nz: Math.floor((b.z1 - b.z0) / step + 1e-9) + 1, offset, stride: LAYER_STRIDE[layer] };
};

/** Quantised horizon elevations at one point (0.25 deg units, clamped to 0..255). */
export function horizonQ(x: number, z: number, h: HeightFn, out: Uint8Array, at: number): void {
  const y0 = h(x, z) + GROUND_LIFT;
  for (let i = 0; i < HORIZON_BINS; i++) {
    const e = horizonEl(x, z, y0, (i * 360) / HORIZON_BINS, h);
    out[at + i] = Math.max(0, Math.min(255, Math.round(e / HORIZON_Q)));
  }
}

/** Quantised sun visibility (0..255) on the ground at (x, z) for a sun at (az, el). */
export function sunVisQ(x: number, z: number, h: HeightFn, az: number, el: number): number {
  if (el <= -1) return 0;
  return Math.round(255 * sunVisOf(horizonEl(x, z, h(x, z) + GROUND_LIFT, az, h), el));
}

/** 1 when the Earth is above the horizon for Bolt's eye at (x, z). */
export function earthQ(x: number, z: number, h: HeightFn): number {
  return horizonEl(x, z, h(x, z) + EYE_H, EARTH_AZEL.az, h) < EARTH_AZEL.el ? 1 : 0;
}

/** View-factor resolution used by the bake. */
export const W_OPTS = { nAz: 96, nEl: 72, maxD: 160, lift: 0.05 } as const;

/** Quantised view factor at (x, z), given the sunlit-ground function. */
export function wQ(x: number, z: number, h: HeightFn, lit: HeightFn): number {
  return quantW(viewFactorRef(x, z, h, lit, W_OPTS));
}
const quantW = (w: number): number => Math.max(0, Math.min(255, Math.round(w / W_Q)));

/**
 * Bake every box. `h` should be exact heightAt; a cached grid (0.5 m) around the boxes speeds up the ray marches.
 * Returns the meta block (with the height hash) and the byte blob.
 */
export function bakeAll(
  boxes: readonly BakeBoxSpec[],
  tau: number,
  h: HeightFn,
  log: (s: string) => void = () => {},
  inputs: unknown = null,
): { meta: BakeMeta; bytes: Uint8Array } {
  const sun = sunAzEl(tau);
  const metas: BakeBoxMeta[] = [];
  let offset = 0;
  for (const b of boxes) {
    const m: BakeBoxMeta = { id: b.id, x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1, layers: {} };
    for (const l of b.layers) {
      if (l === 'wT') {
        if (!b.sink || !b.layers.includes('w')) throw new Error(`bake ${b.id}: 'wT' needs the 'w' layer and a sink`);
        m.wT = { cx: b.sink.x, cz: b.sink.z, ...WT_POLAR, offset };
        offset += WT_POLAR.nth * WT_POLAR.nr;
        continue;
      }
      const g = gridOf(b, l, offset);
      m.layers[l] = g;
      offset += g.nx * g.nz * g.stride;
    }
    metas.push(m);
  }
  const bytes = new Uint8Array(offset);
  for (let bi = 0; bi < boxes.length; bi++) {
    const b = boxes[bi], m = metas[bi];
    const t0 = Date.now();
    // heights: a 0.5 m grid over the box plus a margin that covers the rays that matter
    const M = 200;
    const hg = gridHeights(h, b.x0 - M, b.z0 - M, b.x1 + M, b.z1 + M, 0.5);
    // the sunlit ground the view factor sees, cached on a 1 m grid over the box plus 40 m
    const LM = 40;
    const lit = gridHeights((x, z) => sunVisQ(x, z, hg, sun.az, sun.el) / 255, b.x0 - LM, b.z0 - LM, b.x1 + LM, b.z1 + LM, 1);
    let wRaw: Float32Array | null = null;
    for (const l of b.layers) {
      if (l === 'wT') continue;
      const g = m.layers[l] as BakeGrid;
      if (l === 'w') wRaw = new Float32Array(g.nx * g.nz);
      for (let j = 0; j < g.nz; j++)
      for (let i = 0; i < g.nx; i++) {
        const x = g.x0 + i * g.step, z = g.z0 + j * g.step, at = g.offset + (j * g.nx + i) * g.stride;
        if (l === 'horizon') horizonQ(x, z, hg, bytes, at);
        else if (l === 'sunVis') bytes[at] = sunVisQ(x, z, hg, sun.az, sun.el);
        else if (l === 'earth') bytes[at] = earthQ(x, z, hg);
        else if (l === 'w' && wRaw) {
          const w = viewFactorRef(x, z, hg, lit, W_OPTS);
          wRaw[j * g.nx + i] = w;
          bytes[at] = quantW(w);
        }
      }
      if (l === 'w' && W_BLUR > 0) blurLayer(bytes, g, W_BLUR);
    }
    if (m.wT && wRaw && m.layers.w) thermalEnvelope(wRaw, m.layers.w, bytes, m.wT);
    log(`bake ${b.id}: ${b.layers.join(', ')} in ${Date.now() - t0} ms`);
  }
  return {
    meta: { version: BAKE_VERSION, tau, sunAz: sun.az, sunEl: sun.el, heightHash: heightHash(boxes, h, inputs, tau), bytes: offset, boxes: metas },
    bytes,
  };
}

/** Box-blur radius (grid cells) for the view factor: w is smooth by nature; this removes the ray-sampling noise. */
export const W_BLUR = 0;

/** In-place box blur of a one-component grid (edges use the cells that exist). */
export function blurLayer(bytes: Uint8Array, g: BakeGrid, r: number): void {
  const src = new Float32Array(g.nx * g.nz);
  for (let k = 0; k < src.length; k++) src[k] = bytes[g.offset + k];
  for (let j = 0; j < g.nz; j++)
    for (let i = 0; i < g.nx; i++) {
      let sum = 0, n = 0;
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          const a = i + di, b = j + dj;
          if (a < 0 || b < 0 || a >= g.nx || b >= g.nz) continue;
          sum += src[b * g.nx + a];
          n++;
        }
      bytes[g.offset + j * g.nx + i] = Math.round(sum / n);
    }
}

/**
 * The thermal view factor: the view factor made monotone outward from the sink (the pit), on a polar grid round it.
 * Along each azimuth every sample takes the largest raw w met between the sink and it; the rings are then smoothed
 * along the arc (WT_ARC m each side, which removes the ray-sampling noise between neighbouring azimuths) and the
 * running maximum is taken again. Interpolating such a grid linearly in distance and azimuth keeps wT
 * non-decreasing along every straight line away from the pit, so with T = base + wK wT + dK d the ground gets
 * strictly colder toward the pit and "walk toward the cold" (10 test 6) cannot stall in a dip of the raw view factor
 * (the dips come from small floor relief and from ray sampling). `raw` is the float w of grid `gw`.
 */
export function thermalEnvelope(raw: Float32Array, gw: BakeGrid, bytes: Uint8Array, pg: PolarGrid): void {
  const sample = (x: number, z: number): number => {
    const fx = Math.min(gw.nx - 1, Math.max(0, (x - gw.x0) / gw.step)), fz = Math.min(gw.nz - 1, Math.max(0, (z - gw.z0) / gw.step));
    const i = Math.min(gw.nx - 2, Math.floor(fx)), j = Math.min(gw.nz - 2, Math.floor(fz)), tx = fx - i, tz = fz - j, k = j * gw.nx + i;
    const a = raw[k] + (raw[k + 1] - raw[k]) * tx, b = raw[k + gw.nx] + (raw[k + gw.nx + 1] - raw[k + gw.nx]) * tx;
    return a + (b - a) * tz;
  };
  const { nth, nr, dr } = pg, v = new Float32Array(nth * nr), tmp = new Float32Array(nth);
  const runMax = (): void => {
    for (let k = 0; k < nth; k++) for (let i = 1; i < nr; i++) v[i * nth + k] = Math.max(v[i * nth + k], v[(i - 1) * nth + k]);
  };
  for (let k = 0; k < nth; k++) {
    const a = (k * 2 * Math.PI) / nth, dx = Math.sin(a), dz = -Math.cos(a);
    for (let i = 0; i < nr; i++) {
      // the largest raw w on this ring step (4 sub-samples), so thin bright features are not skipped
      let m = 0;
      for (let q = 0; q < 4; q++) {
        const r = Math.max(0, (i - q / 4) * dr);
        m = Math.max(m, sample(pg.cx + dx * r, pg.cz + dz * r));
      }
      v[i * nth + k] = m;
    }
  }
  runMax();
  for (let i = 1; i < nr; i++) {
    // triangular smoothing along the ring, WT_ARC m each side (the whole ring near the centre)
    const half = Math.min(nth / 2, Math.max(1, (WT_ARC / (i * dr)) * (nth / (2 * Math.PI))));
    const n = Math.floor(half);
    for (let k = 0; k < nth; k++) {
      let sum = 0, wsum = 0;
      for (let j = -n; j <= n; j++) {
        const wgt = 1 - Math.abs(j) / (half + 1);
        sum += wgt * v[i * nth + (((k + j) % nth) + nth) % nth];
        wsum += wgt;
      }
      tmp[k] = sum / wsum;
    }
    for (let k = 0; k < nth; k++) v[i * nth + k] = tmp[k];
  }
  runMax();
  for (let k = 0; k < v.length; k++) bytes[pg.offset + k] = Math.max(0, Math.min(255, Math.round(v[k] / WT_Q)));
}

/** WORLD_H_MAX re-exported for the bake tool's sanity check. */
export { WORLD_H_MAX };
