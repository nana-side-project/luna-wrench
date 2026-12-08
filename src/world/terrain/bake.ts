// Runtime side of the terrain light bake: loads the generated data (bake-data.ts, written by `npm run bake`) and
// samples it. The data module is imported lazily (its own chunk in the normal build, inlined in the single-file
// build, no fetch either way); the first sampler call starts the load, and chapter code can `await loadBake()` while
// an area loads. Until the data is in, the samplers answer "open ground": sun visible, Earth visible, w = 0.
// Outside every bake box they answer the same. No allocation per call.
import { CH2 } from '../../config/tuning';
import { HORIZON_BINS, HORIZON_Q, W_Q, WT_Q, type BakeBoxMeta, type BakeGrid, type BakeMeta, type PolarGrid } from './bake-compute';
import { sunVisOf } from './light';
import { sunAzEl } from './sun';

interface Loaded {
  meta: BakeMeta;
  bytes: Uint8Array;
}
const S: { data: Loaded | null; loading: Promise<void> | null } = { data: null, loading: null };

function decodeB64(s: string): Uint8Array {
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Load the baked data (once). Resolves when the samplers use it. */
export function loadBake(): Promise<void> {
  if (!S.loading)
    S.loading = import('./bake-data').then((m) => {
      S.data = { meta: m.BAKE_META as BakeMeta, bytes: decodeB64(m.BAKE_B64) };
    });
  return S.loading;
}

/** Install baked data directly (tools and tests that load bake-data.ts themselves). */
export function useBake(meta: BakeMeta, b64: string): void {
  S.data = { meta, bytes: decodeB64(b64) };
  S.loading = Promise.resolve();
}

/** True once the baked data is in. */
export const bakeReady = (): boolean => S.data !== null;

/** The loaded meta block (null before loading). */
export const bakeMeta = (): BakeMeta | null => S.data?.meta ?? null;

function data(): Loaded | null {
  if (!S.data && !S.loading) void loadBake();
  return S.data;
}

/** The box (in order) whose `layer` grid covers (x, z). */
function gridAt(d: Loaded, layer: 'horizon' | 'sunVis' | 'earth' | 'w', x: number, z: number): BakeGrid | null {
  const boxes: BakeBoxMeta[] = d.meta.boxes;
  for (let i = 0; i < boxes.length; i++) {
    const g = boxes[i].layers[layer];
    if (!g) continue;
    const fx = (x - g.x0) / g.step, fz = (z - g.z0) / g.step;
    if (fx >= 0 && fz >= 0 && fx <= g.nx - 1 && fz <= g.nz - 1) return g;
  }
  return null;
}

/** Bilinear sample of component k of a grid (raw stored units). */
function bilinear(bytes: Uint8Array, g: BakeGrid, x: number, z: number, k: number): number {
  const fx = (x - g.x0) / g.step, fz = (z - g.z0) / g.step;
  const i = Math.min(g.nx - 2, Math.floor(fx)), j = Math.min(g.nz - 2, Math.floor(fz));
  const tx = fx - i, tz = fz - j, s = g.stride, base = g.offset + k;
  const a = bytes[base + (j * g.nx + i) * s], b = bytes[base + (j * g.nx + i + 1) * s];
  const c = bytes[base + ((j + 1) * g.nx + i) * s], e = bytes[base + ((j + 1) * g.nx + i + 1) * s];
  const top = a + (b - a) * tx, bot = c + (e - c) * tx;
  return top + (bot - top) * tz;
}

/** Is (x, z) inside a baked box (any layer)? */
export function inBake(x: number, z: number): boolean {
  const d = data();
  if (!d) return false;
  for (const b of d.meta.boxes) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return true;
  return false;
}

/**
 * Baked horizon elevation (deg) at (x, z) toward compass azimuth `az`, interpolated between the 16 stored azimuths
 * and the 2 m vertices. NaN where no horizon is baked. Negative horizons are stored as 0.
 */
export function horizonAt(x: number, z: number, az: number): number {
  const d = data();
  const g = d && gridAt(d, 'horizon', x, z);
  if (!d || !g) return NaN;
  const f = ((((az % 360) + 360) % 360) / 360) * HORIZON_BINS;
  const k0 = Math.floor(f) % HORIZON_BINS, k1 = (k0 + 1) % HORIZON_BINS, t = f - Math.floor(f);
  return (bilinear(d.bytes, g, x, z, k0) * (1 - t) + bilinear(d.bytes, g, x, z, k1) * t) * HORIZON_Q;
}

/**
 * Sun visibility 0..1 on the ground at (x, z). At the baked time of day it reads the exact baked layer; at any other
 * time (the timelapse) it uses the baked horizon. 1 outside the boxes (chapter 1 keeps its own shadow zones).
 */
export function sunVisAt(x: number, z: number, tau: number = CH2.tau): number {
  const d = data();
  if (!d) return 1;
  if (Math.abs(tau - d.meta.tau) < 1e-6) {
    const g = gridAt(d, 'sunVis', x, z);
    if (g) return bilinear(d.bytes, g, x, z, 0) / 255;
  }
  const s = sunAzEl(tau);
  if (s.el <= -1) return 0;
  const hz = horizonAt(x, z, s.az);
  return hz === hz ? sunVisOf(hz, s.el) : 1;
}

/** Can Bolt (eye 1.55 m) see the Earth from (x, z)? True outside the boxes. */
export function earthVisible(x: number, z: number): boolean {
  const d = data();
  const g = d && gridAt(d, 'earth', x, z);
  if (!d || !g) return true;
  return bilinear(d.bytes, g, x, z, 0) >= 0.5;
}

/** View factor w (0..1) of sunlit ground seen from (x, z) at the baked time of day; 0 outside the boxes. */
export function viewFactor(x: number, z: number): number {
  const d = data();
  const g = d && gridAt(d, 'w', x, z);
  if (!d || !g) return 0;
  return bilinear(d.bytes, g, x, z, 0) * W_Q;
}

/**
 * The thermal view factor (0..0.102) at (x, z): the view factor made monotone outward from the crater's coldest point
 * (bake-compute.ts thermalEnvelope), read from the polar grid of the first box that has one whose ground box holds
 * (x, z). world/temperature.ts uses it; 0 elsewhere.
 */
export function thermalViewFactor(x: number, z: number): number {
  const d = data();
  if (!d) return 0;
  const boxes: BakeBoxMeta[] = d.meta.boxes;
  for (let b = 0; b < boxes.length; b++) {
    const bx = boxes[b], pg = bx.wT;
    if (pg && x >= bx.x0 && x <= bx.x1 && z >= bx.z0 && z <= bx.z1) return polar(d.bytes, pg, x, z) * WT_Q;
  }
  return 0;
}

/** Linear sample (distance and azimuth, raw stored units) of a polar grid. */
function polar(bytes: Uint8Array, pg: PolarGrid, x: number, z: number): number {
  const dx = x - pg.cx, dz = z - pg.cz;
  const fr = Math.min(pg.nr - 1, Math.sqrt(dx * dx + dz * dz) / pg.dr);
  let a = Math.atan2(dx, -dz) / (2 * Math.PI);
  if (a < 0) a += 1;
  const fk = a * pg.nth, k0 = Math.floor(fk) % pg.nth, k1 = (k0 + 1) % pg.nth, tk = fk - Math.floor(fk);
  const i0 = Math.min(pg.nr - 2, Math.floor(fr)), tr = fr - i0, o = pg.offset;
  const a0 = bytes[o + i0 * pg.nth + k0], a1 = bytes[o + i0 * pg.nth + k1];
  const b0 = bytes[o + (i0 + 1) * pg.nth + k0], b1 = bytes[o + (i0 + 1) * pg.nth + k1];
  const near = a0 + (a1 - a0) * tk, far = b0 + (b1 - b0) * tk;
  return near + (far - near) * tr;
}
