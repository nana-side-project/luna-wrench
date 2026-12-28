// The dark sand on the drawn ground: iron.ts sampled into one small texture, and what the plain's shader makes of it.
// R: laid bare by the landing, G: from the old meteorites. No mesh, no draw call. The colour is a warm black that only
// ever takes light away: in the shade it stays dark, unlike the frost of the cold places.
import * as THREE from 'three';
import { tier } from '../../render/quality';
import { IRON_HALF, ironLanding, ironOld, mayBeIron } from '../iron';
import { DUG_SIDE, STAIN, dug, dugBytes } from '../iron-dug';
import { uTracks } from './track-map';

const TEXEL = 0.25, SIZE = (2 * IRON_HALF) / TEXEL, BLOCK = 8 / TEXEL;

/** The two shares of iron, 0..255, row by row from -x, -z. */
function ironTexels(): Uint8Array<ArrayBuffer> {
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
/** 0: as she fell, before he had dug or raked anything. */
const uTouched = { value: 1 };
/** What he has dug away: one byte for each half metre (world/iron-dug.ts), smoothed between them by the hardware. */
const dugTex = new THREE.DataTexture(new Uint8Array(DUG_SIDE * DUG_SIDE), DUG_SIDE, DUG_SIDE, THREE.RedFormat);
dugTex.magFilter = THREE.LinearFilter;
dugTex.minFilter = THREE.LinearMipmapLinearFilter;
dugTex.generateMipmaps = true;
dugTex.needsUpdate = true;
let shown = 0;
/** Once a frame: the ground shows what has been dug. True when it changed. */
export function showDug(): boolean {
  if (shown === dug.version) return false;
  shown = dug.version;
  dugBytes(dugTex.image.data as Uint8Array);
  dugTex.needsUpdate = true;
  return true;
}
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
  return { uIron, uLanded, uTouched, uDug: { value: dugTex } };
}

/** Things that stand by the ship only since she came down: whoever builds one (the workbench) puts it here once. */
export const sinceLanding: THREE.Object3D[] = [];
/** How far she has come down, for the movies that show it: 0 the plain without her streaks and scars and with nothing dug, 1 as in the game. touched: 0 without what he has dug and raked since. */
export function showLanded(k: number, touched = 1): void {
  uLanded.value = k;
  uTouched.value = touched;
}
export const landedNow = (): readonly number[] => [uLanded.value, uTouched.value];
/** Take a picture of the plain as it was before the ship came down: no streaks, no tracks, no scars and nothing dug, only the old patches. */
export function beforeLanding<T>(take: () => T): T {
  const seen = sinceLanding.filter((o) => o.visible), was = [uLanded.value, uTracks.value] as const;
  uLanded.value = uTracks.value = 0;
  for (const o of seen) o.visible = false;
  try {
    return take();
  } finally {
    [uLanded.value, uTracks.value] = was;
    for (const o of seen) o.visible = true;
  }
}

export const IRON_PARS = '\nuniform sampler2D uIron, uDug; uniform float uLanded, uTouched; float iSpark = 0.;';
/** After the soil's detail (dF, dM: fine and middle grain, dA: albedo factor) and the rake's lines (kC, kLow: comb-map.ts), before the colour is put together. */
export const IRON_FRAGMENT = `
  if (max(abs(vW.x), abs(vW.z)) < ${(IRON_HALF - 1).toFixed(1)}) {
    vec2 iUv = vW.xz / ${(2 * IRON_HALF).toFixed(1)} + .5, iT = texture2D(uIron, iUv).rg;
    float iR = max(iT.x * uLanded, iT.y);
    if (iR > .004) {
      // near by the edge is frayed by the soil's own grain; far away the share of iron under a pixel is all that is left
      float iPx = length(fwidth(vW.xz)) * ${(1 / TEXEL).toFixed(1)}, iFar = smoothstep(1.2, 5., iPx);
      float iron = mix(smoothstep(.22, .78, iR + ((dF.z - .5) * .34 + (dM.z - .5) * .22) * step(.02, iR)), iR, iFar);
      // where he has dug, the dark layer is gone bit by bit and the pale soil under it lies open, in a shallow, turned-over hollow
      // the counts lie in squares of half a metre: the soil's own grain breaks their edges
      float iDug = texture2D(uDug, iUv + (dM.xy - .5) * ${(1.3 / DUG_SIDE).toFixed(6)}).r * uLanded * uTouched;
      if (iDug > .004) {
        float iOpen = clamp(iDug * 1.12 + ((dF.z - .5) * .5 + (dM.z - .5) * .5) * (1. - iFar) * smoothstep(0., .3, iDug), 0., 1.);
        iron *= 1. - ${(1 - STAIN).toFixed(2)} * iOpen;
        vec2 iE = vec2(${(0.8 / DUG_SIDE).toFixed(6)}, 0.);
        dn += uLanded * .42 * smoothstep(0., .3, iDug) * vec2(texture2D(uDug, iUv + iE.xy).r - texture2D(uDug, iUv - iE.xy).r, texture2D(uDug, iUv + iE.yx).r - texture2D(uDug, iUv - iE.yx).r);
        dA *= 1. - .16 * iOpen * (1. - iFar) * dM.z;
      }
      // the rake has taken the dark away; in its furrows what lies deeper still shows
      iron *= mix(1., mix(.10, .46 * (1. - iDug), kLow), kC);
      soil = mix(soil, vec3(dot(soil, vec3(.3, .55, .15))) * vec3(1.14, 1., .84), .97 * iron);
      dA *= 1. - .83 * iron * (.93 + .14 * dM.z);
      // a few flat grains throw the sun back, only close by and only where it shines (see iSpark below)
      vec2 iS = floor(vW.xz / .05), iQ = fract(vW.xz / .05) - .5;
      float iH = fract(sin(dot(iS, vec2(41.31, 289.17))) * 15731.743);
      vec3 iN = normalize(vec3(sin(iH * 50.), 2.2, cos(iH * 50.)));
      iSpark = iron * step(.965, iH) * smoothstep(.45, .15, length(iQ)) * smoothstep(9., 4., far) * smoothstep(.80, .97, dot(normalize(cameraPosition - vW), iN));
    }
  }`;
/** After the lights: what a spark grain returns of the sun that reaches it. */
export const IRON_SPARK = 'reflectedLight.directSpecular += reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.004)) * .22 * iSpark;';
