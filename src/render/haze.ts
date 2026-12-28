// Distant ground: every fogged material turns a little cooler and flatter with distance, golden towards a low sun, and
// ends in exactly the colour the sky dome has at the horizon, so the edge of the world never shows. It replaces three's
// fog shader chunks, so models need nothing special: any material with fog on (the default) gets it. Not physical (the
// Moon has no air); it is the concept image's look.
import * as THREE from 'three';
import { SUN_DIR } from '../world/layout';

/**
 * Shared by all fogged materials and the sky dome: x, z = the sun's compass direction, y = strength of the golden glow
 * on the horizon, w = daylight 0..1. A plain object on purpose: three clones uniforms per material but copies plain
 * objects by reference, so writing here reaches every material.
 */
export const haze = { x: 1, y: 1, z: 0, w: 1 };

/** Set the glow and daylight (render/lighting.ts) and follow the sun's compass direction. */
export function setHaze(glow: number, day: number): void {
  const l = Math.hypot(SUN_DIR.x, SUN_DIR.z) || 1;
  haze.x = SUN_DIR.x / l;
  haze.z = SUN_DIR.z / l;
  haze.y = glow;
  haze.w = day;
}

/**
 * The edge of the sun's light as it goes over the plain (story/night-passes.ts): the sun reaches a point only where y * x + z of it
 * (world, m; z grows to the south) lies beyond y of this, softly over z metres, and not further south than w. w: 0 there is no such edge, as in play.
 */
export const front = { x: 1, y: 0, z: 1, w: 0 };

/** GLSL: colour of the sky at the horizon in compass direction d (needs uHaze). */
export const HORIZON_GLSL = `
uniform vec4 uHaze;
vec3 horizonColor( vec2 d ) {
  float a = acos( clamp( dot( normalize( d + 1e-6 ), uHaze.xz ), -1., 1. ) );
  return vec3( .007, .019, .042 ) * ( .35 + .65 * uHaze.w ) + vec3( 1., .43, .12 ) * uHaze.y * ( .10 * exp( -a * 2.4 ) + .42 * exp( -a * 9. ) );
}`;

for (const s of Object.values(THREE.ShaderLib)) {
  if ('fogColor' in s.uniforms) (s.uniforms as Record<string, THREE.IUniform>).uHaze = { value: haze };
  if ('fogColor' in s.uniforms) (s.uniforms as Record<string, THREE.IUniform>).uFront = { value: front };
}
const C = THREE.ShaderChunk as Record<string, string>;
C.fog_pars_vertex = `
#ifdef USE_FOG
  varying vec3 vFogDir;
#endif`;
C.fog_vertex = `
#ifdef USE_FOG
  vFogDir = mvPosition.xyz * mat3( viewMatrix );
#endif`;
C.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  varying vec3 vFogDir;
  ${HORIZON_GLSL}
  uniform vec4 uFront;
  float sunReaches() {
    vec3 p = cameraPosition + vFogDir;
    return uFront.w > 0. ? smoothstep( -uFront.z, uFront.z, p.y * uFront.x + p.z - uFront.y ) * ( 1. - smoothstep( uFront.w * .7, uFront.w, p.z ) ) : 1.;
  }
#endif`;
// the sun is the one directional light with a shadow: three.js puts it first
C.lights_fragment_begin = C.lights_fragment_begin!.replace('directionalLightShadow = directionalLightShadows[ i ];', `directionalLightShadow = directionalLightShadows[ i ];
		#ifdef USE_FOG
		directLight.color *= sunReaches();
		#endif`);
C.fog_fragment = `
#ifdef USE_FOG
  float fogDist = length( vFogDir );
  float fogSun = dot( normalize( vFogDir.xz + 1e-6 ), uHaze.xz );
  vec3 fogTint = fogColor * ( .12 + .88 * uHaze.w ) + vec3( .85, .42, .15 ) * uHaze.y * smoothstep( .86, 1., fogSun ) * exp( -abs( vFogDir.y ) / fogDist * 12. );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTint, .40 * smoothstep( 25., 260., fogDist ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, horizonColor( vFogDir.xz ), smoothstep( fogNear, fogFar, fogDist ) );
#endif`;
