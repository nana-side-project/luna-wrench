// Permanent shadow, for every lit material: inside a zone no sun arrives, only the sky's cool light, so soil, stones and
// footprints turn a neutral dark grey together. It is a clue in puzzles 1 and 4. The zones are small hollows whose real
// rims are too low to shade them, so the shadow is laid on here, inside three's own light code.
import * as THREE from 'three';
import { COLD } from '../config/tuning';
import { SHADOWZ } from '../world/layout';

const f = (n: number): string => n.toFixed(3);
const C = THREE.ShaderChunk as Record<string, string>;
// the same edge as shadowAmt() in world/terrain.ts
C.lights_pars_begin += `
float coldAmount( vec3 viewPos ) {
  vec2 p = cameraPosition.xz + ( viewPos * mat3( viewMatrix ) ).xz;
  float a = 0.;
${SHADOWZ.map((s) => `  a = max( a, 1. - smoothstep( ${f(s.r * 0.55)}, ${f(s.r)}, distance( p, vec2( ${f(s.x)}, ${f(s.z)} ) ) ) );`).join('\n')}
  return a;
}`;
C.lights_fragment_begin = C.lights_fragment_begin!
  .replace('IncidentLight directLight;', 'IncidentLight directLight;\nfloat cold = coldAmount( geometryPosition );')
  // the first directional light is the key light (renderer.ts `sun`)
  .replace('getDirectionalLightInfo( directionalLight, directLight );', `$&
		#if UNROLLED_LOOP_INDEX == 0
		directLight.color *= 1. - ${f(1 - COLD.sun)} * cold;
		#endif`)
  .replace('irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );', `$&
			irradiance *= mix( vec3( 1. ), vec3( ${COLD.fill.map(f).join(', ')} ), cold );`);
C.lights_fragment_maps = C.lights_fragment_maps!.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', `$&
			iblIrradiance *= mix( vec3( 1. ), vec3( ${COLD.fill.map(f).join(', ')} ), cold );`);
