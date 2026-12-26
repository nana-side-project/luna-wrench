// Grey dust over her paint: a layer in the hull's own material, thicker on what looks up and patchy, thinner with every
// repair (config/ship.ts, DUST). In the test fire it falls off from the top to the bottom.
import * as THREE from 'three';
import { DUST } from '../config/ship';

export interface DustState {
  /** 0 clean .. 1 all grey */
  k: { value: number };
  /** height on the ship (m) above which it has fallen off already */
  line: { value: number };
}
export const ALL = 20;
export const newDust = (): DustState => ({ k: { value: 0 }, line: { value: ALL } });
/** The dust of the ship in the game; that of the memories is clean. */
export const shipDust = newDust();

const v3 = (c: readonly number[]): string => `vec3( ${c.map((x) => x.toFixed(3)).join(', ')} )`;
/** This paint takes dust. Asked for once, before its shader is built. */
export function dusty(m: THREE.MeshStandardMaterial, d: DustState = shipDust): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDust = d.k;
    sh.uniforms.uDustLine = d.line;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vDust;')
      .replace('#include <project_vertex>', 'vDust = vec2( normalize( mat3( modelMatrix ) * objectNormal ).y, transformed.y );\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vDust;\nuniform float uDust, uDustLine;\nfloat dustK;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  {
    vec2 q = vMapUv * 60.;
    float n = sin( q.x + 1.7 * sin( q.y * .8 ) ) * sin( q.y * 1.1 + 1.3 * sin( q.x * .7 ) ) * .6 + sin( q.x * 3.1 + sin( q.y * 2.3 ) ) * sin( q.y * 2.9 ) * .4;
    dustK = uDust * clamp( .86 + .42 * vDust.x + .2 * n, 0., 1.12 ) * ( 1. - smoothstep( -.35, .35, vDust.y - uDustLine + .3 * n ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, ${v3(DUST.color)}, dustK );
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix( roughnessFactor, 1., dustK );');
  };
}
