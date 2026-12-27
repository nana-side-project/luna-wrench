// The tracks the ship's feet have drawn into the soil on her way (world/landing-way.ts), for the plain's shader: a small picture of how
// deep the soil is pressed or how high it is thrown up, and when. No mesh, no draw call; the ground's height is not changed.
import * as THREE from 'three';
import { DOWN } from '../../config/landing';
import { STOP, footAt, hopAt } from '../landing-way';

/** The strip of the plain it covers (world x and z), and its texel (m). */
const X0 = -30, X1 = 6, Z0 = -4.5, Z1 = 4.5, TEXEL = 0.075;
const W = Math.round((X1 - X0) / TEXEL), H = Math.round((Z1 - Z0) / TEXEL);
/** R: 128 is the soil as it was, less is pressed, more is thrown up. G: when, 1..255 over the slide. */
function trackTexels(): Uint8Array<ArrayBuffer> {
  const up = new Float32Array(W * H), when = new Uint8Array(W * H), R = 1.05, n = Math.ceil(R / TEXEL), STEP = 0.004;
  for (const i of [0, 1, 2] as const) {
    let px = 1e9, pz = 1e9;
    for (let t = 0; t <= STOP; t += STEP) {
      const [x, z] = footAt(i, t);
      if (Math.hypot(x - px, z - pz) < TEXEL * 0.7) continue;
      px = x;
      pz = z;
      const press = Math.max(0, 1 - hopAt(t) / 0.05) * (0.8 + 0.2 * Math.sin(x * 2.1 + i * 2)), w = 1 + 0.16 * Math.sin(x * 1.3 + i) + 0.1 * Math.sin(x * 4.7 + i * 5);
      if (press <= 0) continue;
      const ci = (x - X0) / TEXEL, cj = (z - Z0) / TEXEL, late = Math.max(1, Math.min(255, Math.round((t / STOP) * 254) + 1));
      for (let j = Math.max(0, Math.floor(cj) - n); j <= Math.min(H - 1, cj + n); j++)
        for (let k = Math.max(0, Math.floor(ci) - n); k <= Math.min(W - 1, ci + n); k++) {
          const d = (Math.hypot(k + 0.5 - ci, j + 0.5 - cj) * TEXEL) / w;
          if (d > R) continue;
          // a flat bed as wide as her foot, and a soft bank beside it
          const bed = 1 - Math.min(1, Math.max(0, (d - 0.24) / 0.2)), bank = Math.exp(-(((d - 0.56) / 0.15) ** 2)), at = j * W + k;
          if (!when[at]) when[at] = late;
          up[at] = bed > 0.02 ? Math.min(up[at]!, 0) - Math.max(0, bed * press + Math.min(up[at]!, 0)) : up[at]! < 0 ? up[at]! : Math.max(up[at]!, bank * press * 0.62);
        }
    }
  }
  const d = new Uint8Array(W * H * 2);
  for (let i = 0; i < W * H; i++) {
    d[i * 2] = 128 + Math.round(120 * Math.max(-1, Math.min(1, up[i]!)));
    d[i * 2 + 1] = when[i]!;
  }
  return d;
}

/** Up to which moment of the slide the tracks are drawn, in seconds; 0: none. */
export const uTracks = { value: 1 };
export const showTracks = (t: number): void => void (uTracks.value = Math.max(0, Math.min(1, t / STOP)));
let uTrack: { value: THREE.DataTexture } | null = null;
export function trackUniforms(): Record<string, THREE.IUniform> {
  if (!uTrack) {
    const t = new THREE.DataTexture(trackTexels(), W, H, THREE.RGFormat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    uTrack = { value: t };
  }
  return { uTrack, uTracks };
}
export const TRACK_PARS = '\nuniform sampler2D uTrack; uniform float uTracks;';
const f = (x: number): string => x.toFixed(6);
/** After the soil's detail and the rake's lines (kC): slopes and colour of the tracks. Where he has raked they are gone. */
export const TRACK_FRAGMENT = `
  if (vW.x > ${f(X0 + 0.2)} && vW.x < ${f(X1 - 0.2)} && abs(vW.z) < ${f(Z1 - 0.2)} && uTracks > 0.) {
    vec2 tUv = (vW.xz - vec2(${f(X0)}, ${f(Z0)})) / vec2(${f(X1 - X0)}, ${f(Z1 - Z0)}) + (dM.xy - .5) * .004, tE = vec2(${f(1 / W)}, ${f(1 / H)});
    vec2 tT = texture2D(uTrack, tUv).rg;
    float tK = (1. - .85 * kC) * (uTracks > .999 ? 1. : smoothstep(0., .02, uTracks - tT.y));
    if (tT.y > .001 && tK > 0.) {
      vec2 tS = vec2(texture2D(uTrack, tUv + vec2(tE.x, 0.)).r - texture2D(uTrack, tUv - vec2(tE.x, 0.)).r, texture2D(uTrack, tUv + vec2(0., tE.y)).r - texture2D(uTrack, tUv - vec2(0., tE.y)).r);
      float tH = (tT.x - .502) * 2.;
      dn -= tK * tS * 4.2;
      // pressed soil is darker and smoother, thrown-up soil lighter and coarse
      dA *= 1. + tK * (tH < 0. ? .42 * tH : .42 * tH * (.6 + dF.z));
    }
  }`;
