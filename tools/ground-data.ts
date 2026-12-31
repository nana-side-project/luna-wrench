// Data the landscape art scripts need from the game: heightAt and albedo sampled on grids, and the approved shapes of
// the rock landmarks (the prototype's own geometry), so that the remodelled ones keep place, size and silhouette.
// Run by art/blender/game_ground.py and game_landmarks.py through tools/ground-data.mjs.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CH2 } from '../src/config/tuning';
import { albedo, heightAt, heightDrawn } from '../src/world/terrain';
import { drawnHeight } from '../src/world/terrain/mesh-clip';
import { SOUTH_MAP, openSouth } from '../src/world/terrain/region';
import { sunAzEl } from '../src/world/terrain/sun';
import { prototypeShapes } from './prototype-shapes';

/** World half-size (m) and resolution of the macro maps: MACRO in src/world/terrain/material.ts uses the same half-size. */
export const MACRO_HALF = 160, MACRO_N = 1024;
/** Square grid under the rim landscape: x, z = -RIM_HALF + i * RIM_STEP. */
export const RIM_HALF = 640, RIM_STEP = 1.25;

/** The square of the valley's own maps (SOUTH_MAP in src/world/terrain/region.ts), SOUTH_N texels wide; and the wider grid that throws its shadows. */
export const SOUTH_N = 1024, SUN_STEP = 0.3125, SUN_NX = 1200, SUN_NZ = 768;

/** Write the grids (little-endian float32) and shapes.json into dir. */
export function main(dir: string, what = 'all'): void {
  if (what === 'all' || what === 'south') {
    // as macro.bin below, and what the evening sun has to pass: heights from 215 m west of the maps to their eastern edge. Of the ground as
    // it is drawn: with the light and the slopes of the sharper one lie patches with hard edges on the smoothed walls
    openSouth(true);
    const drawn = drawnHeight(heightDrawn);
    const N = SOUTH_N, c = SOUTH_MAP.size / N, e = c / 2, south = new Float32Array(N * N * 6), sun = new Float32Array(SUN_NX * SUN_NZ * 2);
    for (let j = 0, k = 0; j < N; j++)
      for (let i = 0; i < N; i++, k += 6) {
        const x = SOUTH_MAP.x + (i + 0.5) * c, z = SOUTH_MAP.z + (j + 0.5) * c;
        south.set([drawn(x, z), (drawn(x + e, z) - drawn(x - e, z)) / (2 * e), (drawn(x, z + e) - drawn(x, z - e)) / (2 * e), ...albedo(x, z)], k);
      }
    writeFileSync(join(dir, 'south.bin'), south);
    // twice: as it is drawn, for the shade close by, and as it is, for the long shade of the cliffs, which the game knows too (bake-data.ts)
    [drawn, heightAt].forEach((h, q) => {
      for (let j = 0; j < SUN_NZ; j++) for (let i = 0; i < SUN_NX; i++) sun[(q * SUN_NZ + j) * SUN_NX + i] = h(SOUTH_MAP.x - 215 + i * SUN_STEP, SOUTH_MAP.z + j * SUN_STEP);
    });
    openSouth(false);
    writeFileSync(join(dir, 'south-sun.bin'), sun);
    const s = sunAzEl(CH2.tau);
    writeFileSync(join(dir, 'south.json'), JSON.stringify({ size: SOUTH_MAP.size, az: s.az, el: s.el, step: SUN_STEP, nx: SUN_NX, nz: SUN_NZ, west: 215 }));
    if (what === 'south') return;
  }
  if (what !== 'shapes') {
    // macro: per texel height, dh/dx, dh/dz, albedo r g b; row 0 = north (z = -MACRO_HALF)
    const N = MACRO_N, c = (2 * MACRO_HALF) / N, macro = new Float32Array(N * N * 6), e = c / 2;
    for (let j = 0, k = 0; j < N; j++)
      for (let i = 0; i < N; i++, k += 6) {
        const x = (i + 0.5) * c - MACRO_HALF, z = (j + 0.5) * c - MACRO_HALF;
        macro[k] = heightAt(x, z);
        macro[k + 1] = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
        macro[k + 2] = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
        macro.set(albedo(x, z), k + 3);
      }
    writeFileSync(join(dir, 'macro.bin'), macro);
    // rim: per grid point height, albedo (green)
    const R = Math.round((2 * RIM_HALF) / RIM_STEP) + 1, rim = new Float32Array(R * R * 2);
    for (let j = 0, k = 0; j < R; j++)
      for (let i = 0; i < R; i++) {
        const x = i * RIM_STEP - RIM_HALF, z = j * RIM_STEP - RIM_HALF;
        rim[k++] = heightAt(x, z);
        rim[k++] = albedo(x, z)[1];
      }
    writeFileSync(join(dir, 'rim.bin'), rim);
  }
  writeFileSync(join(dir, 'shapes.json'), JSON.stringify(prototypeShapes()));
}
