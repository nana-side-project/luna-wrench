// The debug world map (`__lw.map()`): a top-down PNG of the ground, north up, 2 px per metre by default: shaded heights; the sun's shade at
// the chapter's time (blue) and chapter 1's permanent shadows (violet); where he may walk in the evening of chapter 2 (green), colliders,
// what went through the valley before (world/valley-rows.ts), anchors; a 50 m grid labelled in W(x, n).
// Debug only (labels are English on purpose). Renders on demand, never per frame.
import { CH2, COMMS } from '../config/tuning';
import { ANCHORS, COLLIDERS } from '../areas/south';
import type { GP } from '../world/macro';
import { SHADOWZ } from '../world/layout';
import { heightAt } from '../world/terrain';
import { loadBake, sunVisAt } from '../world/terrain/bake';
import { valleyDist } from '../world/terrain/valley-walk';
import { rowPrints, rowWays } from '../world/valley-rows';
import { sunAzEl } from '../world/terrain/sun';

export type MapLayer = 'height' | 'shade' | 'permanent' | 'walk' | 'colliders' | 'tracks' | 'anchors' | 'grid';
export const MAP_LAYERS: readonly MapLayer[] = ['height', 'shade', 'permanent', 'walk', 'colliders', 'tracks', 'anchors', 'grid'];

export interface MapOpts {
  /** world box (x east, z south); the default covers the rocket, the relay hill, the valley and the crater */
  x0?: number;
  z0?: number;
  x1?: number;
  z1?: number;
  /** pixels per metre (default 2) */
  ppm?: number;
  /** time of day for the 'shade' layer (default the chapter's) */
  tau?: number;
  layers?: readonly MapLayer[];
}

const DEFAULT = { x0: -130, z0: -20, x1: 70, z1: 330, ppm: 2 };

/** Render the map onto a new canvas (waits for the baked light data). */
export async function renderMap(o: MapOpts = {}): Promise<HTMLCanvasElement> {
  await loadBake();
  const x0 = o.x0 ?? DEFAULT.x0, z0 = o.z0 ?? DEFAULT.z0, x1 = o.x1 ?? DEFAULT.x1, z1 = o.z1 ?? DEFAULT.z1, ppm = o.ppm ?? DEFAULT.ppm;
  const tau = o.tau ?? CH2.tau, on = new Set<MapLayer>(o.layers ?? MAP_LAYERS);
  const W = Math.round((x1 - x0) * ppm), H = Math.round((z1 - z0) * ppm);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return cv;
  const px = (x: number): number => (x - x0) * ppm, py = (z: number): number => (z - z0) * ppm;

  /* ---- ground: elevation ramp x hillshade, shade and permanent shadow tints ---- */
  const img = g.createImageData(W, H), d = img.data, m = 1 / ppm;
  const hs = new Float32Array((W + 1) * (H + 1));
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) hs[j * (W + 1) + i] = heightAt(x0 + i * m, z0 + j * m);
  const sun = sunAzEl(tau);
  // light from the north-west, 45 deg up (x east, z south): (-1, 1, -1) normalised
  const lx = -0.5, ly = Math.SQRT1_2, lz = -0.5;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * (W + 1) + i, h = hs[k], dx = (hs[k + 1] - h) * ppm, dz = (hs[k + W + 1] - h) * ppm;
      const n = 1 / Math.hypot(dx, 1, dz), lit = Math.max(0, (-dx * lx + ly - dz * lz) * n);
      const e = Math.min(1, Math.max(0, (h + 16) / 60));
      let r = 70 + 150 * e, gg = 66 + 140 * e, b = 60 + 120 * e;
      const s = on.has('height') ? 0.35 + 0.75 * lit : 1;
      r *= s;
      gg *= s;
      b *= s;
      const x = x0 + (i + 0.5) * m, z = z0 + (j + 0.5) * m;
      let tint = 0, tr = 0, tg = 0, tb = 0;
      if (on.has('permanent')) {
        const perm = SHADOWZ.some((q) => Math.hypot(x - q.x, z - q.z) < q.r * 0.75);
        if (perm) {
          tint = 0.5;
          tr = 90;
          tg = 40;
          tb = 150;
        }
      }
      if (!tint && on.has('shade') && sun.el > -1 && sunVisAt(x, z, tau) < 0.5) {
        tint = 0.45;
        tr = 20;
        tg = 40;
        tb = 110;
      }
      const o4 = (j * W + i) * 4;
      d[o4] = r + (tr - r) * tint;
      d[o4 + 1] = gg + (tg - gg) * tint;
      d[o4 + 2] = b + (tb - b) * tint;
      d[o4 + 3] = 255;
    }
  g.putImageData(img, 0, 0);

  /* ---- grid ---- */
  if (on.has('grid')) {
    g.strokeStyle = 'rgba(255,255,255,0.12)';
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.font = '9px monospace';
    g.lineWidth = 1;
    for (let x = Math.ceil(x0 / 50) * 50; x <= x1; x += 50) {
      g.beginPath();
      g.moveTo(px(x) + 0.5, 0);
      g.lineTo(px(x) + 0.5, H);
      g.stroke();
      g.fillText(`x${x}`, px(x) + 2, H - 4);
    }
    for (let z = Math.ceil(z0 / 50) * 50; z <= z1; z += 50) {
      g.beginPath();
      g.moveTo(0, py(z) + 0.5);
      g.lineTo(W, py(z) + 0.5);
      g.stroke();
      g.fillText(`n${-z}`, 2, py(z) - 2);
    }
  }

  /* ---- where he may walk ---- */
  if (on.has('walk')) {
    g.fillStyle = 'rgba(120,255,160,0.18)';
    for (let x = Math.ceil(x0); x < x1; x++) for (let z = Math.ceil(z0); z < z1; z++) if (Math.hypot(x, z) <= COMMS.rocket || valleyDist(x, z) >= 0) g.fillRect(px(x), py(z), ppm, ppm);
  }

  /* ---- colliders, tracks ---- */
  if (on.has('colliders'))
    for (const c of COLLIDERS) {
      g.strokeStyle = 'rgba(255,90,90,0.9)';
      g.lineWidth = 1;
      g.beginPath();
      if (c.kind === 'circle') g.arc(px(c.x), py(c.z), c.r * ppm, 0, Math.PI * 2);
      else {
        g.lineWidth = c.r * 2 * ppm;
        g.strokeStyle = 'rgba(255,90,90,0.35)';
        g.lineCap = 'round';
        g.moveTo(px(c.ax), py(c.az));
        g.lineTo(px(c.bx), py(c.bz));
      }
      g.stroke();
      g.lineCap = 'butt';
    }
  if (on.has('tracks')) {
    for (const row of ['out', 'back', 'rover3'] as const) {
      g.strokeStyle = g.fillStyle = row === 'rover3' ? 'rgba(200,160,255,0.9)' : row === 'out' ? 'rgba(255,255,255,0.9)' : 'rgba(255,170,120,0.9)';
      g.lineWidth = 1;
      for (const w of row === 'back' ? [] : rowWays(row)) {
        g.beginPath();
        w.forEach((p, i) => (i ? g.lineTo(px(p.x), py(p.z)) : g.moveTo(px(p.x), py(p.z))));
        g.stroke();
      }
      for (const p of rowPrints(row)) g.fillRect(px(p.x) - 0.5, py(p.z) - 0.5, 1, 1);
    }
  }

  /* ---- anchors ---- */
  if (on.has('anchors')) {
    g.font = '9px sans-serif';
    for (const [name, p] of Object.entries(ANCHORS) as [string, GP][]) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(px(p.x), py(p.z), 2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillText(name, px(p.x) + 3, py(p.z) - 2);
    }
    g.fillStyle = '#f44';
    g.beginPath();
    g.arc(px(0), py(0), 3, 0, Math.PI * 2);
    g.fill();
    g.fillText('rocket', px(0) + 4, py(0) - 3);
  }

  return cv;
}

/** The map as a PNG data URL. */
export async function mapDataURL(o: MapOpts = {}): Promise<string> {
  return (await renderMap(o)).toDataURL('image/png');
}
