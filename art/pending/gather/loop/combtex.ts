// The comb marks on the GPU: the texture of field.ts, uploaded only where it changed, and what the ground's shader makes of it.
import * as THREE from 'three';
import { CELL, LAT, SIZE, SPAN, cleanRect, dirty, tex } from './field';

/** `src` only lends its pixels; `map` is what the shader reads. */
const src = new THREE.DataTexture(tex, SIZE, SIZE), map = new THREE.DataTexture(tex, SIZE, SIZE);
map.magFilter = map.minFilter = THREE.LinearFilter;
map.generateMipmaps = false;
map.needsUpdate = true;
/** uPool: middle (x, z), radius, strength of Mira's light on the ground; uPoolDir: away from the ship (x, z), stretch, turn. */
export const combUniforms = { uComb: { value: map }, uTeeth: { value: 1 }, uPool: { value: new THREE.Vector4(0, 0, 3.2, 0) }, uPoolDir: { value: new THREE.Vector4(1, 0, 1, 0) } };

const region = new THREE.Box2(), at = new THREE.Vector2();
export const upload = { texels: 0, last: 0, count: 0 };
let wait = 0;
/** Send the changed rectangle, at most every 50 ms. */
export function uploadComb(r: THREE.WebGLRenderer, dt: number): void {
  wait -= dt;
  if (wait > 0 || dirty.x1 <= dirty.x0) return;
  wait = 0.05;
  region.min.set(dirty.x0, dirty.y0);
  region.max.set(dirty.x1, dirty.y1);
  at.copy(region.min);
  r.copyTextureToTexture(src, map, region, at);
  upload.last = (dirty.x1 - dirty.x0) * (dirty.y1 - dirty.y0);
  upload.texels += upload.last;
  upload.count++;
  cleanRect();
}

export const COMB_PARS = `
uniform sampler2D uComb; uniform float uTeeth; uniform vec4 uPool, uPoolDir;`;
/** After the soil's detail (dn: slopes, dA: albedo factor) and before both are used. */
export const COMB_FRAGMENT = `
  vec4 kT = vec4(0.);
  float kC = 0., kDark = 0.;
  if (max(abs(vW.x), abs(vW.z)) < ${(SPAN / 2 - 1).toFixed(1)}) {
    vec2 kUv = vW.xz / ${SPAN.toFixed(1)} + .5;
    kT = texture2D(uComb, kUv);
    vec2 kE = vec2(${(1 / SIZE).toFixed(8)}, 0.);
    vec4 kE0 = texture2D(uComb, kUv + kE.xy), kE1 = texture2D(uComb, kUv - kE.xy), kE2 = texture2D(uComb, kUv + kE.yx), kE3 = texture2D(uComb, kUv - kE.yx);
    // averaged and frayed by the soil's own grain, so that no edge of a pull is a ruled line
    float kFray = (dF.z - .5) * .34 + (dM.z - .5) * .22;
    kC = smoothstep(.12, .72, (kT.a * 2. + kE0.a + kE1.a + kE2.a + kE3.a) / 6. + kFray * step(.02, kT.a));
    // soil dark with iron, ragged at its edge; the comb takes the dark away
    kDark = smoothstep(.22, .78, kT.b + kFray * step(.02, kT.b)) * (1. - kC);
    dA *= 1. - .82 * kDark * (.93 + .14 * dM.z);
    soil = mix(soil, vec3(dot(soil, vec3(.3, .5, .2))) * vec3(.66, .90, 1.42), .85 * kDark); // iron is blue-black, a shadow on pale soil stays warm grey
    if (kC > .01) {
      // furrows: the sideways place under the comb gives the wave, its gradient the direction across
      vec4 kN = vec4(kE0.g, kE1.g, kE2.g, kE3.g);
      vec2 kG = kN.xz - kN.yw, kB = kN.xz + kN.yw - 2. * kT.g; // kB: how far the four sides disagree, that is, whether two pulls meet here
      float kL = length(kG), kSpan = ${((2 * CELL) / (2 * LAT)).toFixed(5)};
      float kOk = smoothstep(.40, .85, kL / kSpan) * (1. - smoothstep(1.3, 1.9, kL / kSpan)) * (1. - smoothstep(.18, .5, (abs(kB.x) + abs(kB.y)) / kSpan)); // 1 inside one pull, 0 where two meet
      float kLay = 4. * kT.r / max(kT.a, .3), kD = smoothstep(1.2, 4., kLay);
      float kP = (kT.g - .5) * ${((2 * LAT * 2 * Math.PI) / 0.21).toFixed(3)} + (dF.x - .5) * .9 + (dM.x - .5) * .8; // the walls crumble a little
      float kFar = smoothstep(.9, 2.2, fwidth((kT.g - .5) * ${((2 * LAT * 2 * Math.PI) / 0.21).toFixed(3)})), kA = kC * kC * kOk * (1. - kFar); // gone before the lines get finer than the screen can draw, however flat the view
      dn *= 1. - .62 * kC;
      dn += (kG / max(kL, 1e-4)) * sin(kP) * kA * mix(.30, .42, kD) * mix(.42, 1., smoothstep(2.5, 11., far)) * (.55 + .9 * dF.z);
      float kPale = kFar * kOk * smoothstep(.8, 2.2, length(fwidth(vW.xz)) * 29.9); // only by distance, never where two pulls meet near by
      float kFlat = mix(mix(.90, .84, kD), mix(1.3, 1.42, kD), kPale); // far off, where the furrows blend, a combed band is paler
      dA = mix(dA, mix(1., dA, .5) * kFlat * (1. + .10 * cos(kP) * kA * smoothstep(1., 8., far)), kC);
      // a longer tooth reaches deeper grains: the valleys of the old lines turn dark again
      float kMore = smoothstep(.25, .6, uTeeth - kLay) * smoothstep(.7, 1., kT.a) * kC;
      dA *= 1. - kMore * mix(.18, .5 * smoothstep(.35, -.5, cos(kP)), kOk * (1. - kFar));
    }
  }
  // Mira's light: a round pool, six dark spokes from the lamp's cage, a dark rim. There is no air: no beam above it.
  float kLamp = 0.;
  if (uPool.w > .003) {
    vec2 pD = vW.xz - uPool.xy, pE = vec2(dot(pD, uPoolDir.xy) / uPoolDir.z, dot(pD, vec2(-uPoolDir.y, uPoolDir.x))) / uPool.z;
    float pR = length(pE);
    if (pR < 1.35) {
      float pW = .012 + fwidth(pR), pA = mod(atan(pE.y, pE.x) + uPoolDir.w, 1.0471976) - .5235988, pS = (1. - smoothstep(.040, .040 + pW * 2., pR * abs(sin(pA)))) * smoothstep(.10, .16, pR);
      float pIn = 1. - smoothstep(.90 - pW, .90 + pW, pR), pRim = (1. - pIn) * (1. - smoothstep(1.06 - pW, 1.06 + pW, pR));
      kLamp = pIn * (1. - pS) * uPool.w;
      dA *= mix(1., mix(mix(.66, 1., smoothstep(1.1, 1.35, pR)), 1., pIn) * mix(1., .24, pRim) * mix(1., .26, pS * pIn), uPool.w);
      dA = mix(dA, max(dA, .55), kLamp); // even iron soil answers to it
    }
  }`;
/** Dry iron glitter, and what the lamp adds. */
export const COMB_GLINT = `
  totalEmissiveRadiance += diffuseColor.rgb * vec3(.021, .020, .019) * (1. - kDark); // light thrown back by the lit plain: shadows on pale soil are less black than iron sand
  float kIron = kDark * smoothstep(24., 7., far);
  if (kIron > .05) {
    // sparse grains that answer to the viewer's place, in the sun and in the shade alike; farther off fewer and larger
    float kZ = mix(.055, .11, smoothstep(6., 14., far));
    vec2 kS = floor(vW.xz / kZ), kF = fract(vW.xz / kZ) - .5;
    float kR = fract(sin(dot(kS, vec2(41.31, 289.17))) * 15731.743), kV = dot(normalize(cameraPosition - vW), vec3(sin(kR * 50.), 2.5, cos(kR * 50.)));
    totalEmissiveRadiance += vec3(.72, .86, 1.12) * kIron * step(.95, kR) * smoothstep(.42, .12, length(kF)) * pow(.5 + .5 * sin(kV * 15. + kR * 90.), 9.) * .85;
  }
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .85, .62) * kLamp * 1.15;`;
