// Slow, exact light references over the terrain: horizon elevation along an azimuth, sun visibility at a time of
// day, Earth visibility from an eye height, and the view factor w of sunlit ground (docs/design/chapter2.md 3.3,
// 8.5, 9 #3/#14). The build-time bake (tools/bake-terrain.ts) runs these same functions over a cached height grid;
// the unit tests run them against heightAt itself and compare. Never called per frame. Pure: no DOM, no three.js.
import { EARTH_AZEL, sunAzEl } from './sun';

/** Ground height function, world (x, z) -> y. */
export type HeightFn = (x: number, z: number) => number;

const D2R = Math.PI / 180;

/** Highest ground anywhere in the world (m); lets a horizon ray stop once nothing further can rise above it. */
export const WORLD_H_MAX = 48;
/** How far a horizon ray looks (m). */
export const HORIZON_MAX_D = 700;
/** Eye heights (m): ground shading samples just above the surface; Bolt's eye (and Mira's camera) at 1.55. */
export const GROUND_LIFT = 0.05;
export const EYE_H = 1.55;

/**
 * Horizon elevation (deg) seen from (x, y0, z) along compass azimuth `az`: the highest angle of the ground along that
 * ray out to `maxD`. Steps grow with distance (0.25 m near, 1% of the distance far). -90 when nothing is seen.
 */
export function horizonEl(x: number, z: number, y0: number, az: number, h: HeightFn, maxD = HORIZON_MAX_D, hMax = WORLD_H_MAX): number {
  const dx = Math.sin(az * D2R), dz = -Math.cos(az * D2R);
  let best = -Infinity;
  for (let d = 0.25; d <= maxD; d += 0.25 + d * 0.01) {
    const t = (h(x + dx * d, z + dz * d) - y0) / d;
    if (t > best) best = t;
    if ((hMax - y0) / d <= best) break; // nothing further can rise higher
  }
  return best === -Infinity ? -90 : Math.atan(best) / D2R;
}

/** Sun visibility 0..1 for a horizon elevation and a sun elevation: smoothstep over +-1 deg (the sun's disc and a soft edge). */
export function sunVisOf(horizon: number, sunEl: number): number {
  const t = Math.min(1, Math.max(0, (sunEl - (horizon - 1)) / 2));
  return t * t * (3 - 2 * t);
}

/** Sun visibility on the ground at (x, z) at time of day tau (0 at night). */
export function sunVisRef(x: number, z: number, tau: number, h: HeightFn, lift = GROUND_LIFT): number {
  const s = sunAzEl(tau);
  if (s.el <= -1) return 0;
  return sunVisOf(horizonEl(x, z, h(x, z) + lift, s.az, h), s.el);
}

/** Is the Earth (az 15, el 10) above the horizon for an eye `eye` m above the ground at (x, z)? */
export function earthVisibleRef(x: number, z: number, h: HeightFn, eye = EYE_H): boolean {
  return horizonEl(x, z, h(x, z) + eye, EARTH_AZEL.az, h) < EARTH_AZEL.el;
}

/** Horizon elevations (deg) in `bins` equal azimuth steps starting at north, from `lift` m above the ground. */
export function horizonBins(x: number, z: number, h: HeightFn, bins = 16, lift = GROUND_LIFT, out: number[] = []): number[] {
  const y0 = h(x, z) + lift;
  for (let i = 0; i < bins; i++) out[i] = horizonEl(x, z, y0, (i * 360) / bins, h);
  return out;
}

/** Resolution of the view-factor integral. */
export interface ViewFactorOpts {
  /** azimuth steps (default 48) */
  nAz?: number;
  /** elevation bands from 0 to 90 deg (default 36, i.e. 2.5 deg) */
  nEl?: number;
  /** how far a ray looks (m, default 160) */
  maxD?: number;
  lift?: number;
}

/**
 * View factor w (0..1) of sunlit ground seen from just above (x, z): the cosine-weighted share of the sky hemisphere
 * whose rays end on ground that the sun lights (`lit(x, z)` 0..1 at the ray's end). 1 would be a sky made entirely of
 * sunlit ground; open ground sees none (rays go to the black sky). Drives the crater temperature (9 #14) and the
 * faint bounce fill. One march per azimuth serves every elevation band: a ray at elevation e first hits the ground
 * where the ground's angle from the eye first reaches e.
 */
export function viewFactorRef(x: number, z: number, h: HeightFn, lit: HeightFn, o: ViewFactorOpts = {}): number {
  const nAz = o.nAz ?? 48, nEl = o.nEl ?? 36, maxD = o.maxD ?? 160, y0 = h(x, z) + (o.lift ?? GROUND_LIFT);
  let w = 0;
  for (let a = 0; a < nAz; a++) {
    const az = ((a + 0.5) * 360) / nAz, dx = Math.sin(az * D2R), dz = -Math.cos(az * D2R);
    let k = 0, tanK = Math.tan(((k + 0.5) * 90 * D2R) / nEl);
    for (let d = 0.25; d <= maxD && k < nEl; d += 0.25 + d * 0.01) {
      const px = x + dx * d, pz = z + dz * d, t = (h(px, pz) - y0) / d;
      if (t < tanK) {
        if ((WORLD_H_MAX - y0) / d <= tanK) break;
        continue;
      }
      const l = lit(px, pz);
      while (k < nEl && t >= tanK) {
        const s0 = Math.sin((k * 90 * D2R) / nEl), s1 = Math.sin(((k + 1) * 90 * D2R) / nEl);
        w += l * (s1 * s1 - s0 * s0);
        k++;
        tanK = Math.tan(((k + 0.5) * 90 * D2R) / nEl);
      }
    }
  }
  return w / nAz;
}
