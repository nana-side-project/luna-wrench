// The lines of the rake on the drawn ground: comb-lines.ts as a texture, sent only where it changed, and what the plain's
// shader makes of it. No mesh, no draw call. Before the landing there were none (uLanded, iron-map.ts).
import * as THREE from 'three';
import { COMB_CELL, COMB_LAT, COMB_SIDE, combClean, combDirty, combTexels } from '../comb-lines';
import { IRON_HALF } from '../iron';

/** m from one tooth to the next, as the furrows show it */
export const TOOTH_GAP = 0.21;
/** `src` only lends its pixels; `map` is what the shader reads. */
const src = new THREE.DataTexture(combTexels, COMB_SIDE, COMB_SIDE, THREE.RGFormat), map = new THREE.DataTexture(combTexels, COMB_SIDE, COMB_SIDE, THREE.RGFormat);
map.magFilter = map.minFilter = THREE.LinearFilter;
map.generateMipmaps = false;
map.needsUpdate = true;
export const combUniforms = { uComb: { value: map } };

const part = new THREE.Box2(), at = new THREE.Vector2();
let wait = 0;
/** Once a frame: what is newly combed goes to the ground, a few times a second. */
export function showLines(r: THREE.WebGLRenderer, rdt: number): void {
  const d = combDirty;
  wait -= rdt;
  if (wait > 0 || d.x1 <= d.x0) return;
  wait = 0.05;
  if (d.x1 - d.x0 >= COMB_SIDE && d.z1 - d.z0 >= COMB_SIDE) map.needsUpdate = true;
  else {
    part.min.set(d.x0, d.z0);
    part.max.set(d.x1, d.z1);
    r.copyTextureToTexture(src, map, part, at.copy(part.min));
  }
  combClean();
}

export const COMB_PARS = '\nuniform sampler2D uComb;';
const PHASE = ((2 * COMB_LAT * 255) / 254 / TOOTH_GAP) * 2 * Math.PI, SPAN = (2 * COMB_CELL * 254) / 255 / (2 * COMB_LAT);
/**
 * After the soil's detail (dF, dM, dn, dA), knowing the rock faces (mW), and before the dark sand (IRON_FRAGMENT). kC: how fully combed; kLow: 1 in the
 * bottom of a furrow, where the deeper iron still shows, 0 on its back.
 */
export const COMB_FRAGMENT = `
  float kC = 0., kLow = .5;
  float kPx = length(fwidth(vW.xz)), kNear = 1. - smoothstep(.9, 1.6, kPx); // so far off that a band is no wider than a pixel it is left out
  if (kNear > 0. && max(abs(vW.x), abs(vW.z)) < ${(IRON_HALF - 1).toFixed(1)}) {
    vec2 kUv = vW.xz / ${(2 * IRON_HALF).toFixed(1)} + .5, kT = texture2D(uComb, kUv).rg;
    if (kT.r > .004) {
      vec2 kE = vec2(${(1 / COMB_SIDE).toFixed(8)}, 0.);
      vec2 k0 = texture2D(uComb, kUv + kE.xy).rg, k1 = texture2D(uComb, kUv - kE.xy).rg, k2 = texture2D(uComb, kUv + kE.yx).rg, k3 = texture2D(uComb, kUv - kE.yx).rg;
      // averaged, and frayed by the soil's own grain: no edge of a pull is a ruled line
      kC = smoothstep(.12, .72, (kT.r * 2. + k0.r + k1.r + k2.r + k3.r) / 6. + (dF.z - .5) * .34 + (dM.z - .5) * .22) * uLanded * uTouched * kNear * (1. - mW); // none up a rock face
      // the furrows run across the slope of the place beside the rake's middle; where two pulls meet that slope is broken, and there are none
      vec2 kG = vec2(k0.g - k1.g, k2.g - k3.g), kB = vec2(k0.g + k1.g, k2.g + k3.g) - 2. * kT.g;
      float kL = length(kG) / ${SPAN.toFixed(5)}, kOne = smoothstep(.40, .85, kL) * (1. - smoothstep(1.3, 1.9, kL)) * (1. - smoothstep(.18, .5, (abs(kB.x) + abs(kB.y)) / ${SPAN.toFixed(5)}));
      float kP = (kT.g - .502) * ${PHASE.toFixed(3)} + (dF.x - .5) * .9 + (dM.x - .5) * .8; // their walls crumble a little
      float kFine = smoothstep(.030, .073, kPx); // gone before they get finer than the screen can draw
      float kA = kC * kC * kOne * (1. - kFine);
      kLow = .5 - .5 * cos(kP) * kOne * (1. - kFine);
      dn = dn * (1. - .62 * kC) + (kG / max(length(kG), 1e-4)) * sin(kP) * kA * .32 * mix(.45, 1., smoothstep(2.5, 11., far)) * (.55 + .9 * dF.z);
      // turned-over soil is a little darker near by; from afar, where the furrows blend, a combed band is paler than what lies round it
      float kPale = kFine * kOne * smoothstep(.027, .073, kPx);
      dA = mix(dA, mix(1., dA, .5) * mix(.92, 1.22, kPale) * (1. + .10 * cos(kP) * kA * smoothstep(1., 8., far)), kC);
    }
  }`;
