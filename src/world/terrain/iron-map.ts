// The dark sand on the drawn ground: iron.ts sampled into one small texture, and what the plain's shader makes of it.
// R: laid bare by the landing, G: from the old meteorites. No mesh, no draw call. The colour is a warm black that only
// ever takes light away: in the shade it stays dark, unlike the frost of the cold places.
import * as THREE from 'three';
import { tier } from '../../render/quality';
import { IRON_HALF, ironLanding, ironOld, mayBeIron } from '../iron';

const TEXEL = 0.25, SIZE = (2 * IRON_HALF) / TEXEL, BLOCK = 8 / TEXEL;

/** The two shares of iron, 0..255, row by row from -x, -z. */
export function ironTexels(): Uint8Array<ArrayBuffer> {
  const d = new Uint8Array(SIZE * SIZE * 2);
  for (let bj = 0; bj < SIZE; bj += BLOCK)
    for (let bi = 0; bi < SIZE; bi += BLOCK) {
      if (!mayBeIron((bi + 0.5) * TEXEL - IRON_HALF, (bj + 0.5) * TEXEL - IRON_HALF)) continue;
      for (let j = bj; j < bj + BLOCK; j++)
        for (let i = bi; i < bi + BLOCK; i++) {
          const x = (i + 0.5) * TEXEL - IRON_HALF, z = (j + 0.5) * TEXEL - IRON_HALF, k = (j * SIZE + i) * 2;
          d[k] = 255 * ironLanding(x, z);
          d[k + 1] = 255 * ironOld(x, z);
        }
    }
  return d;
}

const uLanded = { value: 1 };
let uIron: { value: THREE.DataTexture } | null = null;
/** For the ground's shader; made at the first call. */
export function ironUniforms(): Record<string, THREE.IUniform> {
  if (!uIron) {
    const t = new THREE.DataTexture(ironTexels(), SIZE, SIZE, THREE.RGFormat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter; // far away the thin streaks blend instead of flickering
    t.generateMipmaps = true;
    t.anisotropy = tier.anisotropy;
    t.needsUpdate = true;
    uIron = { value: t };
  }
  return { uIron, uLanded };
}

/** Take a picture of the plain as it was before the ship came down: no streaks and no scars, only the old patches. */
export function beforeLanding<T>(take: () => T): T {
  uLanded.value = 0;
  try {
    return take();
  } finally {
    uLanded.value = 1;
  }
}

export const IRON_PARS = '\nuniform sampler2D uIron; uniform float uLanded; float iSpark = 0.;';
/** After the soil's detail (dF, dM: fine and middle grain, dA: albedo factor) and before the colour is put together. */
export const IRON_FRAGMENT = `
  if (max(abs(vW.x), abs(vW.z)) < ${(IRON_HALF - 1).toFixed(1)}) {
    vec2 iT = texture2D(uIron, vW.xz / ${(2 * IRON_HALF).toFixed(1)} + .5).rg;
    float iR = max(iT.x * uLanded, iT.y);
    if (iR > .004) {
      // near by the edge is frayed by the soil's own grain; far away the share of iron under a pixel is all that is left
      float iPx = length(fwidth(vW.xz)) * ${(1 / TEXEL).toFixed(1)}, iFar = smoothstep(1.2, 5., iPx);
      float iron = mix(smoothstep(.22, .78, iR + ((dF.z - .5) * .34 + (dM.z - .5) * .22) * step(.02, iR)), iR, iFar);
      soil = mix(soil, vec3(dot(soil, vec3(.3, .55, .15))) * vec3(1.14, 1., .84), .9 * iron);
      dA *= 1. - .80 * iron * (.93 + .14 * dM.z);
      // a few flat grains throw the sun back, only close by and only where it shines (see iSpark below)
      vec2 iS = floor(vW.xz / .05), iQ = fract(vW.xz / .05) - .5;
      float iH = fract(sin(dot(iS, vec2(41.31, 289.17))) * 15731.743);
      vec3 iN = normalize(vec3(sin(iH * 50.), 2.2, cos(iH * 50.)));
      iSpark = iron * step(.965, iH) * smoothstep(.45, .15, length(iQ)) * smoothstep(9., 4., far) * smoothstep(.80, .97, dot(normalize(cameraPosition - vW), iN));
    }
  }`;
/** After the lights: what a spark grain returns of the sun that reaches it. */
export const IRON_SPARK = 'reflectedLight.directSpecular += reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.004)) * .22 * iSpark;';
