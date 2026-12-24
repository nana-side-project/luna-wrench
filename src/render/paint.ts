// The sun's highlight on paint, for every lit material. Half-rough black paint, lettering and window glass throw so wide
// a highlight straight back at the sun that they turn tan whenever it stands behind the camera. That part, and the sun's
// glow in the reflected environment, is held back; towards the sun nothing changes (the bright rims of a
// backlit ship), and bare metal keeps all of it.
import * as THREE from 'three';
import { GLOSS } from '../config/tuning';

const C = THREE.ShaderChunk as Record<string, string>;
C.lights_physical_pars_fragment = C.lights_physical_pars_fragment!
  .replace('void RE_Direct_Physical(', `
float glossShare( vec3 toLight, vec3 toEye, float metalness ) {
	return 1. - ${(1 - GLOSS.front).toFixed(2)} * smoothstep( ${GLOSS.from.toFixed(2)}, ${GLOSS.full.toFixed(2)}, dot( toLight, toEye ) ) * ( 1. - smoothstep( .6, .95, metalness ) );
}
void RE_Direct_Physical(`)
  .replace('reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation', '$& * glossShare( directLight.direction, geometryViewDir, material.metalness )');
C.lights_fragment_maps += `
#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( RE_IndirectSpecular ) && NUM_DIR_LIGHTS > 0
	radiance *= glossShare( directionalLights[ 0 ].direction, geometryViewDir, material.metalness );
#endif`;
