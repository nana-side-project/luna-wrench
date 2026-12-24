// Data the landscape art scripts need from the game: heightAt and albedo sampled on grids, and the approved shapes of
// the rock landmarks (the prototype's own geometry), so that the remodelled ones keep place, size and silhouette.
// Run by art/blender/game_ground.py and game_landmarks.py through tools/ground-data.mjs.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { albedo, heightAt } from '../src/world/terrain';
import { prototypeShapes } from './prototype-shapes';

/** World half-size (m) and resolution of the macro maps: MACRO in src/world/terrain/material.ts uses the same half-size. */
export const MACRO_HALF = 160, MACRO_N = 1024;
/** Square grid under the rim landscape: x, z = -RIM_HALF + i * RIM_STEP. */
export const RIM_HALF = 640, RIM_STEP = 1.25;

/** Write the grids (little-endian float32) and shapes.json into dir. */
export function main(dir: string, what = 'all'): void {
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
