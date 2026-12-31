// How the round room is lit. One lamp in the middle, and one shadow map that looks from it at him: the wall and the floor lose its light
// there, and the lines on the wall a part of theirs. (A light for the picture and a light of strength 0 for the map: a lamp that casts all
// round itself would spend six maps on a room with one single body in it.)
import * as THREE from 'three';
import { GAP } from './gap';
import { PARTS, PILLAR, STRAP } from './drawing';
import { ROOM } from './plan';

const SHADE = /* glsl */ `
#if NUM_SPOT_LIGHT_SHADOWS > 0
float lampShade(){ SpotLightShadow s = spotLightShadows[0]; return getShadow( spotShadowMap[0], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, vSpotLightCoord[0] ); }
#else
float lampShade(){ return 1.; }
#endif
`;
const PARS = '#include <shadowmap_pars_fragment>', LIGHTS = '#include <lights_fragment_begin>', POINT = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
/** A Lambert material in his shadow: the lamp's light is gone there. */
export function lampLit<T extends THREE.MeshLambertMaterial>(m: T, extra?: (s: { vertexShader: string; fragmentShader: string }) => void): T {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(PARS, PARS + SHADE).replace(LIGHTS, THREE.ShaderChunk.lights_fragment_begin.replace(POINT, POINT + ' directLight.color *= lampShade();'));
    extra?.(s);
  };
  m.customProgramCacheKey = () => 'round-lit' + (extra ? '+' : '');
  return m;
}

/* ---------- the hole, as the distance to its edge ---------- */
/** The part of the wall it lies in (m, from the middle of the pillar), and how far (m) its values reach to each side of its edge. */
const FIELD = { u: 2.05, v0: -0.1, v1: 3.5, reach: 0.5, w: 164, h: 144 } as const;
/** m from (u, v) to the edge of the hole; inside: positive. u from the middle of the pillar. */
export function depthIn(u: number, v: number): number {
  let d = Infinity, inside = false;
  for (let i = 0, j = GAP.length - 1; i < GAP.length; j = i++) {
    const [ax, ay] = GAP[i]!, [bx, by] = GAP[j]!, ex = bx - ax, ey = by - ay, wx = u - ax, wy = v - ay;
    const k = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    d = Math.min(d, Math.hypot(wx - ex * k, wy - ey * k));
    if (ay > v !== by > v && u < ((bx - ax) * (v - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? d : -d;
}
function field(): THREE.DataTexture {
  const { w, h, u, v0, v1, reach } = FIELD, px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = Math.round(255 * Math.max(0, Math.min(1, 0.5 + depthIn(-u + ((x + 0.5) / w) * 2 * u, v0 + ((y + 0.5) / h) * (v1 - v0)) / (2 * reach))));
  const t = new THREE.DataTexture(px, w, h, THREE.RedFormat);
  t.unpackAlignment = 1;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/* ---------- the lines ---------- */
export const U = {
  uLight: { value: new Float32Array(PARTS).fill(1) },
  /** all of them together, and how far they have been drawn: m from his seat */
  uAll: { value: 0 }, uDrawn: { value: 99 },
  /** 0..1: how far the hole has opened, from its middle; and how far it has grown together again, from its edge */
  uHole: { value: 0 }, uJoin: { value: 0 },
  /** 0..1: the same without anything that grows, only fading in */
  uMend: { value: 0 },
  /** m the pillar is bent, and trembles by; rad the strap hangs aside; how much brighter the broken ends are */
  uBend: { value: 0 }, uShake: { value: 0 }, uStrap: { value: 0 }, uEnds: { value: 0 },
  uGap: { value: null as THREE.Texture | null },
};
/** The deepest place of the hole (m from its edge). */
const DEEP = 0.98;
export function linesMaterial(): THREE.MeshLambertMaterial {
  U.uGap.value ??= field();
  const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = /* glsl */ `
attribute vec2 at; attribute vec4 how; // where on the wall; across the strip -1..1, how bright, part, how far it goes with the pillar
uniform float uLight[${PARTS}]; uniform float uBend, uShake, uStrap;
varying vec2 vAt; varying float vX, vK, vCut, vHeld;
` + s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( -sin( at.x / RW ), 0., cos( at.x / RW ) );').replace('#include <begin_vertex>', /* glsl */ `
vec2 q = at; int part = int( how.z + .5 );
if ( part == 3 ) { float c = cos( uStrap ), n = sin( uStrap ); vec2 o = q - vec2( ${STRAP[0].toFixed(3)}, ${STRAP[1].toFixed(3)} ); o.x += uStrap * .12 * sin( clamp( -o.y, 0., 1. ) * 3.1416 ); q = vec2( ${STRAP[0].toFixed(3)}, ${STRAP[1].toFixed(3)} ) + mat2( c, n, -n, c ) * o; }
float up = clamp( ( q.y - ${PILLAR.foot.toFixed(2)} ) / ${(PILLAR.top - PILLAR.foot).toFixed(2)}, 0., 1. );
q.x += abs( how.w ) * ( uBend * pow( sin( 3.1416 * pow( up, .85 ) ), 1.35 ) + uShake * sin( 3.1416 * up ) );
vAt = q; vX = how.x; vK = how.y * uLight[ part ]; vCut = how.w; vHeld = part == 4 ? 1. : 0.;
vec3 transformed = vec3( sin( q.x / RW ) * RL, q.y, -cos( q.x / RW ) * RL );`).replace('void main() {', `#define RW ${ROOM.R.toFixed(2)}\n#define RL ${(ROOM.R - 0.02).toFixed(2)}\nvoid main() {`);
    s.fragmentShader = /* glsl */ `
uniform sampler2D uGap; uniform float uAll, uDrawn, uHole, uJoin, uMend, uEnds;
varying vec2 vAt; varying float vX, vK, vCut, vHeld;
` + s.fragmentShader.replace(PARS, PARS + SHADE).replace('#include <opaque_fragment>', /* glsl */ `
float a = min( 1., abs( vX ) ), core = 1. - smoothstep( .19, .19 + max( .07, fwidth( vX ) * 1.4 ), a ), halo = pow( 1. - a, 2.6 ) * .13;
vec2 g = vec2( vAt.x - ${PILLAR.u.toFixed(4)}, vAt.y );
float there = 1., end = 0., dim = .4;
if ( vCut != 0. ) {
  float d = ( texture2D( uGap, vec2( .5 + g.x / ${(2 * FIELD.u).toFixed(2)}, ( g.y - ${FIELD.v0.toFixed(2)} ) / ${(FIELD.v1 - FIELD.v0).toFixed(2)} ) ).r - .5 ) * ${(2 * FIELD.reach).toFixed(2)};
  float mid = length( ( g - vec2( 0., 1.55 ) ) * vec2( .9, 1. ) ) / 1.75;
  float gone = smoothstep( -.012, .012, d ) * smoothstep( mid - .06, mid + .06, uHole * 1.12 );
  float back = 1. - smoothstep( uJoin * ${(FIELD.reach + 0.06).toFixed(2)} - .05, uJoin * ${(FIELD.reach + 0.06).toFixed(2)} + .01, max( 0., d ) );
  there = 1. - gone * ( 1. - back * step( .001, uJoin ) );
  there = max( there, uMend );
  // what he holds stands in full light in his shadow; the rest leaves him his outline
  dim = mix( dim, mix( .05, .85, vHeld ), max( uJoin, uMend ) );
  end = smoothstep( -.3, 0., d ) * uHole * ( 1. - max( uJoin, uMend ) );
}
float come = 1. - smoothstep( uDrawn - .35, uDrawn, abs( vAt.x + 4. ) );
gl_FragColor = vec4( vec3( 1., .56, .155 ) * ( core * .98 + halo * mix( 1. - .8 * max( uJoin, uMend ), 1., lampShade() ) ) * vK * there * ( 1. + end * uEnds ) * come * uAll * mix( dim, 1., lampShade() ), 1. );`);
  };
  m.customProgramCacheKey = () => 'round-lines';
  return m;
}
/** Soft round lights that lie on the wall. */
export function glowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: /* glsl */ `
attribute vec2 at; attribute vec4 how; uniform float uLight[${PARTS}]; varying vec2 vC; varying float vK, vU;
void main(){ vC = how.xy; vK = how.w * uLight[ int( how.z + .5 ) ]; vU = at.x; float a = at.x / ${ROOM.R.toFixed(2)};
gl_Position = projectionMatrix * modelViewMatrix * vec4( sin( a ) * ${(ROOM.R - 0.03).toFixed(2)}, at.y, -cos( a ) * ${(ROOM.R - 0.03).toFixed(2)}, 1. ); }`,
    fragmentShader: /* glsl */ `
uniform float uAll, uDrawn; varying vec2 vC; varying float vK, vU;
void main(){ float r = length( vC ); if ( r > 1. || vK < .003 ) discard; float g = vK > 1. ? 1. - smoothstep( .6, 1., r ) : pow( 1. - r, 2.4 );
gl_FragColor = vec4( vec3( 1., .55, .17 ) * g * vK * uAll * ( 1. - smoothstep( uDrawn - .35, uDrawn, abs( vU + 4. ) ) ), 1. ); }`,
  });
}
