// The ground's material family: the plain, the rim landscape, soil heaped at the foot of rocks, and the rocks themselves
// share the same maps, so that everything sits in one soil. Physically based materials with their maps read in world
// space; no vertex normals or UVs are needed on the soil. The distance tint is the engine's fog (render/haze.ts).
import * as THREE from 'three';
import { getTexture } from '../../core/models';
import { shrinkTexture } from '../../render/shrink';
import { tier } from '../../render/quality';
import { COMB_FRAGMENT, COMB_PARS, combUniforms } from './comb-map';
import { IRON_FRAGMENT, IRON_PARS, IRON_SPARK, ironUniforms } from './iron-map';
import { TRACK_FRAGMENT, TRACK_PARS, trackUniforms } from './track-map';
import { REACH_GLSL, SOUTH_MAP, WALK_EDGE, uSouth } from './region';

/** Half-size (m) of the square the macro maps cover (tools/ground-data.ts). */
export const MACRO_HALF = 160;

interface Maps {
  uMacro: THREE.IUniform<THREE.Texture>;
  uMacroN: THREE.IUniform<THREE.Texture>;
  uFine: THREE.IUniform<THREE.Texture>;
  uMid: THREE.IUniform<THREE.Texture>;
  uRock: THREE.IUniform<THREE.Texture>;
  uSouthMap: THREE.IUniform<THREE.Texture>;
  uSouthN: THREE.IUniform<THREE.Texture>;
}
let maps: Maps | null = null;
function groundMaps(): Maps {
  if (maps) return maps;
  const tex = (name: Parameters<typeof getTexture>[0], tile: boolean): THREE.Texture => {
    const t = getTexture(name);
    if (tile) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = tier.anisotropy;
    t.flipY = false;
    t.needsUpdate = true;
    return t;
  };
  const south = tex('groundSouth', false);
  south.colorSpace = THREE.SRGBColorSpace;
  const macro = tex('groundMacro', false), mid = tex('regolithMid', true);
  macro.colorSpace = THREE.SRGBColorSpace;
  shrinkTexture(mid, 512);
  maps = {
    uMacro: { value: macro },
    uMacroN: { value: tex('groundMacroNrm', false) },
    uFine: { value: tex('regolithFine', true) },
    uMid: { value: mid },
    uRock: { value: tex('rockBroken', true) },
    uSouthMap: { value: south },
    uSouthN: { value: tex('groundSouthNrm', false) },
  };
  return maps;
}

/**
 * The macro map's colour, brought close to neutral grey: read as it is, permanent shadows are royal blue and the soil
 * round the rocket is pink under this light. What is left is a trace of cool in the shadows and of warmth in the sun.
 */
export const SOIL_GLSL = `
vec3 soilColor( sampler2D macro, vec2 uv ) {
  vec3 c = texture2D( macro, uv ).rgb;
  return mix( vec3( dot( c, vec3( .3, .55, .15 ) ) ), c, .22 );
}
vec3 soilColor( sampler2D macro, vec2 uv, float blur ) {
  vec3 c = texture2D( macro, uv, blur ).rgb;
  return mix( vec3( dot( c, vec3( .3, .55, .15 ) ) ), c, .22 );
}`;

/**
 * The valley's own maps over those of the plain while the south is open (needs REACH_GLSL): sK how far, sLit how much of the evening sun
 * reaches the ground here, which is worked out beforehand, since no shadow map reaches over those cliffs. southAt() comes first.
 */
export const SOUTH_GLSL = `
uniform sampler2D uSouthMap, uSouthN;
vec2 sUv = vec2(0.); float sK = 0., sLit = 1.;
void southAt(vec2 p) {
  if (uSouth < .5) return;
  sUv = (p - vec2(${SOUTH_MAP.x.toFixed(1)}, ${SOUTH_MAP.z.toFixed(1)})) / ${SOUTH_MAP.size.toFixed(1)};
  vec2 e = min(sUv, 1. - sUv) * ${SOUTH_MAP.size.toFixed(1)};
  sK = smoothstep(4., 12., min(e.x, e.y));
  sLit = mix(1., texture2D(uSouthMap, sUv, clamp(log2(length(vec3(p.x, 0., p.y) - cameraPosition) / 25.), 0., 3.)).b, sK); // far cliffs are drawn too coarsely for a sharp edge
}`;
const SOUTH_READ = `
vec3 macroN(vec2 uv, float b) {
  vec3 n = texture2D(uMacroN, uv, b).xyz;
  if (uSouth > .5) n = mix(n, texture2D(uSouthN, sUv, b + 1.).xyz, sK);
  return n;
}
vec3 macroSoil(vec2 uv, float b) {
  vec3 c = soilColor(uMacro, uv, b);
  if (uSouth > .5) { vec2 t = texture2D(uSouthMap, sUv, b + 1.).rg; c = mix(c, vec3(t.r, .5 * (t.r + t.g), t.g), sK); }
  return c;
}`;
/** The crater seen from its rim: what lies below is black, not a wall to look at. The dark has its own place. */
const HOLE = `
        float hole = uSouth * smoothstep(239., 246., vW.z) * (1. - smoothstep(-9., 13., vW.y));
        reflectedLight.directDiffuse *= 1. - hole; reflectedLight.indirectDiffuse *= 1. - hole;
        reflectedLight.directSpecular *= 1. - hole; reflectedLight.indirectSpecular *= 1. - hole;`;

/** Fine and middle detail: slopes in dn, albedo factor in dA. Three taps of two tiles whose periods never line up. */
const DETAIL = `
  vec3 dF = texture2D(uFine, vW.xz / 1.6).xyz;
  vec3 dM = texture2D(uMid, vW.xz / 12.8).xyz;
  vec3 dL = texture2D(uMid, mat2(.8, .6, -.6, .8) * vW.xz / 41.).xyz;
  float dA = mix(1., dF.z * 2., .55) * mix(1., dM.z * 2., .75) * mix(1., dL.z * 2., .55);
  vec2 dn = (dF.xy * 2. - 1.) * .75 + (dM.xy * 2. - 1.) * 1.15 + mat2(.8, -.6, .6, .8) * (dL.xy * 2. - 1.) * .55;`;

/** What presses on the soil, for the dark contact under it: a point and a radius. bolt.ts keeps his two boots and his hips here. */
export const contacts = [new THREE.Vector4(0, -1e3, 0, 1), new THREE.Vector4(0, -1e3, 0, 1), new THREE.Vector4(0, -1e3, 0, 1)];
const uContacts = { value: contacts };
/**
 * Soil never casts, so it does without the offset against shadow acne. With a low sun that offset would part every
 * shadow from the foot of what casts it, and Bolt would seem to float.
 */
const SOIL_SHADOW = THREE.ShaderChunk.shadowmap_vertex.replace('directionalLightShadows[ i ].shadowNormalBias', '0.');

export type Soil = 'plain' | 'rim' | 'mound';

/**
 * Soil. `rim` reads the rim model's own maps through its UVs and shades itself by `aHorizon` (mesh-clip.ts); the others read the macro maps by world position.
 * `vertex` may replace `#include <begin_vertex>`; it must set `transformed`.
 */
export function soilMaterial(kind: Soil, opt: { vertex?: string; pars?: string; uniforms?: Record<string, THREE.IUniform>; defines?: Record<string, number>; map?: THREE.Texture | null; normalMap?: THREE.Texture | null } = {}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  mat.name = `Soil_${kind}`;
  if (opt.defines) for (const [k, v] of Object.entries(opt.defines)) (mat.defines ??= {})[k] = Number.isInteger(v) ? String(v) : v.toFixed(6);
  const own = kind === 'rim' ? { uMacro: { value: opt.map }, uMacroN: { value: opt.normalMap } } : {};
  mat.customProgramCacheKey = () => `soil-${kind}`;
  const steep = kind !== 'mound'; // the land itself: rock faces read their maps from the side
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, groundMaps(), own, opt.uniforms, { uContacts, uSouth }, kind === 'plain' ? { ...ironUniforms(), ...combUniforms, ...trackUniforms() } : {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; ${kind === 'rim' ? 'attribute vec4 aHorizon; varying vec2 vRim; varying vec4 vHorizon;' : kind === 'mound' ? 'varying float vFoot;' : ''}\n${opt.pars ?? ''}`)
      .replace('#include <shadowmap_vertex>', SOIL_SHADOW)
      .replace('#include <begin_vertex>', `${opt.vertex ?? '#include <begin_vertex>'}
        vec4 vWp = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          vWp = instanceMatrix * vWp;
        #endif
        vW = (modelMatrix * vWp).xyz; ${kind === 'rim' ? 'vRim = uv; vHorizon = aHorizon;' : kind === 'mound' ? 'vFoot = smoothstep(.95, .3, length(position.xz));' : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; ${kind === 'rim' ? 'varying vec2 vRim; varying vec4 vHorizon;' : kind === 'mound' ? 'varying float vFoot;' : 'varying vec3 vSlope; varying vec2 vGrad;'}\nuniform sampler2D uMacro, uMacroN, uFine, uMid, uRock;\nuniform vec4 uContacts[ 3 ];${SOIL_GLSL}${steep ? REACH_GLSL : ''}${kind === 'plain' ? SOUTH_GLSL + SOUTH_READ : ''}${kind === 'plain' ? IRON_PARS + COMB_PARS + TRACK_PARS : ''}`)
      .replace('#include <map_fragment>', `
        vec2 mUv = ${kind === 'rim' ? 'vRim' : `vW.xz / ${(2 * MACRO_HALF).toFixed(1)} + .5`};
        ${kind === 'plain' ? 'southAt(vW.xz);' : ''}
        vec3 mN = ${kind === 'plain' ? 'macroN(mUv, 0.)' : 'texture2D(uMacroN, mUv).xyz'};
        ${DETAIL}
        float far = length(vW - cameraPosition);
        dn *= 1. / (1. + far * far / 9e3); // distant grain would only flicker
        vec3 soil = ${kind === 'plain' ? 'macroSoil(mUv, 0.)' : 'soilColor(uMacro, mUv)'};
        ${steep ? `// rock faces: the top-down maps smear down them, so only their large shapes count there, and the
        // detail is laid on from the side: flat breaks at two scales, and beds that run nearly level
        ${kind === 'rim' ? 'float mB = 4.;' : `float mOut = smoothstep(${(WALK_EDGE - 4).toFixed(1)}, ${(WALK_EDGE + 5).toFixed(1)}, reachOf(vW.xz)), mB = 4.6; // drawnHeight smooths the land out there too`}
        vec2 mL = ${kind === 'plain' ? 'macroN(mUv, mB)' : 'texture2D(uMacroN, mUv, mB)'}.xy * 2. - 1.;
        ${kind === 'rim' ? '' : 'mN.xy = mix(mN.xy, macroN(mUv, 4.5).xy, mOut);'}
        ${kind === 'rim' ? '' : `// a wall narrower than that mean is lost in it: there the drawn surface itself says where the face is
        vec3 mF = normalize(cross(dFdx(vW), dFdy(vW)));
        float mFy = mix(smoothstep(.985, .90, abs(mF.y)), smoothstep(.3, .75, length(vGrad)), uSouth); // beside him no triangle may show
        float mG = smoothstep(.75, 1.35, length(vSlope.xy)) * mFy * smoothstep(0., .5, vSlope.z + (dL.z + dM.z - 1.) * .6);
        mL = mix(mL, -vSlope.xy / sqrt(1. + dot(vSlope.xy, vSlope.xy)), mG);`}
        float mLy = sqrt(max(.02, 1. - dot(mL, mL)));
        float mW = smoothstep(.84, .70, mLy + (dL.z - .5) * .25) * ${kind === 'rim' ? '1.' : 'smoothstep(80., 125., length(vW.xz))'};
        vec3 dW = vec3(0.), dV = dW;
        float bed = 0.;
        if (mW > 0.) {
          vec2 side = normalize(mL + 1e-4), along = vec2(-side.y, side.x);
          // along the face, from one side and from the other, one passing into the other: a switch from this to that would cut the wall into slabs
          float mR = abs(side.x) / (abs(side.x) + abs(side.y) + 1e-5), mX = mix(step(.5, mR), smoothstep(.34, .66, mR), uSouth);
          dW = mix(texture2D(uRock, vec2(vW.x, vW.y * 1.4) / 43.).xyz, texture2D(uRock, vec2(vW.z, vW.y * 1.4) / 43.).xyz, mX);
          dV = mix(texture2D(uRock, vec2(vW.x * .8 + 3., vW.y) / 13.).xyz, texture2D(uRock, vec2(vW.z * .8 + 3., vW.y) / 13.).xyz, mX);
          float bY = vW.y / 5.2 + (dW.z - .5) * .9 + mix(sin(vW.x * .021), sin(vW.z * .021), mX) * .8, bF = fract(bY);
          bed = smoothstep(.0, .16, bF) - smoothstep(.62, 1., bF); // each bed juts out at its top
          vec2 rk = (dW.xy * 1.2 + dV.xy - 1.1) * 1.7 / (1. + far * far / 9e4);
          mN = mix(mN, vec3(mL * .5 + .5, ${kind === 'rim' ? '.82' : 'mix(.82, macroN(mUv, 3.).z, mG)'}), mW);
          dn = mix(dn, side * (.55 * bed - .28) + along * rk.x + side * rk.y, mW)${kind === 'rim' ? '' : ' * (1. - .35 * mG)'};
          dA = mix(dA, dW.z * dV.z * 4. * mix(.62, 1.06, bed), mW);
          soil = mix(soil, ${kind === 'rim' ? 'soilColor(uMacro, mUv, 5.5)' : 'macroSoil(mUv, 5.5 - 2.5 * mG)'}, mW);
        }` : ''}
        ${kind === 'plain' ? `// a slope the sun only grazes: every grain would throw a long streak, and grains on its far side a lone spark
        float graze = 0.;
        #if NUM_DIR_LIGHTS > 0
          vec2 gL = macroN(mUv, 2.5).xy * 2. - 1.;
          float gY = sqrt(max(.02, 1. - dot(gL, gL))), gN = dot(vec3(gL.x, gY, gL.y), (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz);
          float gS = smoothstep(.975, .90, gY);
          graze = gS * smoothstep(.45, .15, gN);
          dn *= 1. - mix(.5, .92, sK) * graze;
        #endif
        ${COMB_FRAGMENT}
        ${TRACK_FRAGMENT}
        ${IRON_FRAGMENT}` : ''}
        diffuseColor.rgb = soil * dA;`)
      .replace('#include <normal_fragment_maps>', `
        vec2 mS = mN.xy * 2. - 1.;
        float mY = sqrt(max(.02, 1. - dot(mS, mS)));
        normal = normalize((viewMatrix * vec4(mS.x + dn.x * mY, mY, mS.y + dn.y * mY, 0.)).xyz);`)
      .replace('#include <aomap_fragment>', `
        float open = ${kind === 'mound' ? '1. - .55 * vFoot' : '1.'};
        ${kind === 'rim' ? `// No shadow map out here: grains of a slope that faces away must not catch the low sun, and its crest stays calm.
        #if NUM_DIR_LIGHTS > 0
          vec2 sL = texture2D(uMacroN, mUv, 5.).xy * 2. - 1.;
          vec3 sD = (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz;
          float sN = dot(vec3(sL.x, sqrt(max(.02, 1. - dot(sL, sL))), sL.y), sD);
          vec4 sW = max(vec4(sD.x, sD.z, -sD.x, -sD.z), 0.); // east, south, west, north, as aHorizon
          float sH = 1.5 * dot(sW, vHorizon) / dot(sW, vec4(1.)), sT = sD.y / length(sD.xz);
          float lit = smoothstep(-.015, .05, sT - sH) * smoothstep(.0, .15, sN) * mix(.55, 1., smoothstep(.1, .45, sN));
          reflectedLight.directDiffuse *= lit; reflectedLight.directSpecular *= lit;
        #endif` : `for (int i = 0; i < 3; i++) {
          vec3 cD = (uContacts[i].xyz - vW) / uContacts[i].w;
          open *= 1. - .8 * exp(-1.6 * dot(cD.xz, cD.xz)) * smoothstep(1.7, .7, cD.y);
        }${kind === 'mound' ? '' : `
        // the foot of the rim's inner face belongs to this mesh: the same rule there, for slopes only
        #if NUM_DIR_LIGHTS > 0
          vec2 sL = macroN(mUv, 5.).xy * 2. - 1.;
          float sY = sqrt(max(.02, 1. - dot(sL, sL))), sN = dot(vec3(sL.x, sY, sL.y), (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz);
          float lit = mix(1., smoothstep(-.02, .07, sN), smoothstep(85., 115., length(vW.xz)) * smoothstep(.985, .95, sY));
          lit *= mix(1., smoothstep(-.02, .10, gN), gS);
          lit = mix(lit, sLit * mix(1., smoothstep(-.02, .10, gN), gS), sK);
          // a wall that is turned from the sun is dark from its foot up, whatever its breaks do
          float wN = dot(normalize(vec3(-vGrad.x, 1., -vGrad.y)), (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz);
          lit *= mix(1., smoothstep(-.04, .16, wN), uSouth * smoothstep(.35, .9, length(vGrad)));
          reflectedLight.directDiffuse *= lit; reflectedLight.directSpecular *= lit;
        #endif`}`}
        reflectedLight.directDiffuse *= .4 + .6 * open;
        reflectedLight.indirectDiffuse *= mN.z * open; reflectedLight.indirectSpecular *= mN.z * open;${steep ? HOLE : ''}${kind === 'plain' ? `
        ${IRON_SPARK}` : ''}`);
  };
  return mat;
}

/**
 * Bare rock with dust on whatever faces up, and soil creeping up from its foot. `src` is the material of a rock model
 * (colour + normal map). Instanced rocks give `aRock` = ground height at the rock, its size, tint, share of permanent
 * shadow (no light bounces off that soil). `broad`: the geometry carries `aBroad` (broad.ts), its large-scale normal,
 * which decides from a distance where the sun falls.
 */
export function rockMaterial(src: THREE.MeshStandardMaterial, opt: { instanced: boolean; detail: number; broad?: boolean }): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughness: 1, metalness: 0 });
  mat.name = opt.instanced ? 'Rock_Loose' : 'Rock_Landmark';
  for (const t of [mat.map, mat.normalMap]) if (t) t.anisotropy = tier.anisotropy;
  if (!opt.instanced) mat.normalScale.setScalar(0.65);
  mat.customProgramCacheKey = () => `rock-${opt.instanced}-${opt.detail}-${opt.broad ?? false}`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, groundMaps(), { uSouth });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW, vWn; ${opt.instanced ? 'attribute vec4 aRock; varying vec4 vRock;' : ''}${opt.broad ? 'attribute vec3 aBroad; varying vec3 vBroad;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 vWp = vec4(transformed, 1.);
        vec3 vNo = objectNormal;
        #ifdef USE_INSTANCING
          vWp = instanceMatrix * vWp;
          vNo = mat3(instanceMatrix) * vNo;
        #endif
        vW = (modelMatrix * vWp).xyz;
        vWn = mat3(modelMatrix) * vNo;
        ${opt.instanced ? 'vRock = aRock;' : ''}${opt.broad ? 'vBroad = mat3(modelMatrix) * aBroad;' : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW, vWn; ${opt.instanced ? 'varying vec4 vRock;' : ''}${opt.broad ? 'varying vec3 vBroad;' : ''}\nuniform sampler2D uMacro, uMacroN, uFine, uRock;${SOIL_GLSL}${REACH_GLSL}${SOUTH_GLSL}${SOUTH_READ}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 rN = normalize(vWn);
        float rT = smoothstep(.45, .75, abs(rN.y));
        ${opt.instanced
          ? `vec2 rS = vec2(vW.x * .8 + vW.z * .6, vW.y); // sides: one slanted plane is enough on broken rock
        vec3 rF = mix(texture2D(uFine, rS / ${opt.detail.toFixed(2)}).xyz, texture2D(uFine, vW.xz / ${opt.detail.toFixed(2)}).xyz, rT);`
          : `// flat breaks from three sides; grain on top of them
        float rX = smoothstep(.40, .60, abs(rN.x) / (abs(rN.x) + abs(rN.z) + 1e-4));
        vec3 rA = texture2D(uRock, vW.xy / 3.2).xyz, rB = texture2D(uRock, vW.zy / 3.2 + .37).xyz, rC = texture2D(uRock, vW.xz / 3.2).xyz;
        vec3 rG = texture2D(uFine, (rT > .5 ? vW.xz : rX > .5 ? vW.zy : vW.xy) / ${opt.detail.toFixed(2)}).xyz;
        vec3 rF = vec3(0., 0., mix(mix(rA.z, rB.z, rX), rC.z, rT) * rG.z * 2.);
        vec3 rP = (mix(mix(vec3(rA.xy, .5), vec3(.5, rB.y, rB.x), rX), vec3(rC.x, .5, rC.y), rT) - .5) * 1.15 + vec3(rG.x - .5, rG.y - .5, rG.x - .5) * .7;`}
        southAt(vW.xz);
        vec3 rSoil = macroSoil(vW.xz / ${(2 * MACRO_HALF).toFixed(1)} + .5, 0.);
        ${opt.instanced ? '' : 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .188, .184), .2);\n        '}${opt.instanced
          ? `// a loose stone is the colour of the soil it came from, the smallest ones all but exactly
        float rL = diffuseColor.g / .148;
        diffuseColor.rgb = rSoil * mix(1., rL, mix(.25, .60, smoothstep(.05, .35, vRock.y))) * mix(1., rF.z * 2., .5) * vRock.z;`
          : 'diffuseColor.rgb *= mix(1., rF.z * 2., .6);'}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${opt.instanced ? 'vec3 rP = mix(vec3((rF.x - .5) * 1.6, (rF.y - .5) * 1.6, (.5 - rF.x) * 1.2), vec3(rF.x - .5, 0., rF.y - .5) * 1.6, rT);' : ''}
        ${opt.broad ? `float rFar = smoothstep(16., 32., length(vW - cameraPosition));
        normal = normalize(mix(normal, normalize(vNormal), rFar * .85));
        rP *= .4 * (1. - .8 * rFar); // on flat blocks the small breaks would read as crumpled paper` : ''}
        normal = normalize(normal + (viewMatrix * vec4(rP, 0.)).xyz);
        vec3 rW = (vec4(normal, 0.) * viewMatrix).xyz;
        ${opt.instanced
          ? 'float rUp = (vW.y - vRock.x) / vRock.y;\n        float rFoot = 1. - smoothstep(.02, .34, rUp + (rF.z - .5) * .4);'
          : `float rFoot = 0.;`}
        float rDust = smoothstep(${opt.instanced ? '.40, .85' : '.50, .90'}, rW.y * .7 + rN.y * .35 + (rF.z - .5) * .5);
        rDust = max(rDust * .92, rFoot * .95);
        diffuseColor.rgb = mix(diffuseColor.rgb, rSoil * mix(1., rF.z * 2., .35), rDust);${opt.instanced ? `
        #if NUM_DIR_LIGHTS > 0 // under a high sun small stones, faces and all, are as light as the soil they lie in
          float rHigh = smoothstep(.2, .6, (vec4(directionalLights[0].direction, 0.) * viewMatrix).y) * smoothstep(.4, .15, vRock.y);
          normal = normalize(mix(normal, viewMatrix[1].xyz, .72 * rHigh));
          diffuseColor.rgb = mix(diffuseColor.rgb, rSoil, .4 * rHigh);
        #endif` : ''}`)
      .replace('#include <aomap_fragment>', `
        ${opt.instanced ? 'float rAo = .72 + .28 * smoothstep(-.05, .45, rUp); reflectedLight.indirectDiffuse *= rAo; reflectedLight.indirectSpecular *= rAo;' : ''}
        #if NUM_DIR_LIGHTS > 0 // what the sunlit soil throws back at the sides, or stones turn to coal under a high sun
          float rSun = max(0., (vec4(directionalLights[0].direction, 0.) * viewMatrix).y);
          ${opt.broad ? `float rLit = mix(1., smoothstep(0., .2, dot(normalize(vBroad), (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz)), rFar);
          reflectedLight.directDiffuse *= rLit; reflectedLight.directSpecular *= rLit;` : ''}${opt.instanced ? `
          // the land casts no shadows: on a slope that faces away a stone lies in the shade with it
          vec2 rL2 = macroN(vW.xz / ${(2 * MACRO_HALF).toFixed(1)} + .5, 2.5).xy * 2. - 1.;
          float rY = sqrt(max(.02, 1. - dot(rL2, rL2)));
          float rLit = mix(1., smoothstep(-.02, .10, dot(vec3(rL2.x, rY, rL2.y), (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz)), smoothstep(.975, .90, rY));
          reflectedLight.directDiffuse *= rLit; reflectedLight.directSpecular *= rLit;` : ''}
          reflectedLight.directDiffuse *= sLit; reflectedLight.directSpecular *= sLit;
          reflectedLight.indirectDiffuse += diffuseColor.rgb * RECIPROCAL_PI * directionalLights[0].color * rSoil * rSun * sLit * (.75 - .75 * rW.y)${opt.instanced ? ' * (1. - vRock.w)' : ''};
        #endif`);
  };
  return mat;
}

/** Lay the plain's dust on whatever faces up on a finished model (ruins, tools), in place. */
export function dusty(mat: THREE.MeshStandardMaterial, amount: number): void {
  const map = mat.map;
  if (map) map.anisotropy = tier.anisotropy;
  mat.customProgramCacheKey = () => `dusty-${amount}`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, groundMaps());
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW;\nuniform sampler2D uMacro, uMid;${SOIL_GLSL}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float dD = texture2D(uMid, vW.xz / 3.1).z;
        float dK = smoothstep(.62, 1.02, (vec4(normal, 0.) * viewMatrix).y + (dD - .5) * .7) * ${amount.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, soilColor(uMacro, vW.xz / ${(2 * MACRO_HALF).toFixed(1)} + .5) * (.6 + .8 * dD), dK);
        roughnessFactor = mix(roughnessFactor, 1., dK);
        metalnessFactor = mix(metalnessFactor, 0., dK);`);
  };
}
