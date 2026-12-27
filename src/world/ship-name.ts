// The small name on her tail (movie C): a patch of the hull with a texture of its own, twice: clean, with HOME brushed over the
// factory's struck-out OUT, and under soot (art/blender/game_rocket.py, lib_name.py). Bolt's palm wipes the one off the other; once he
// has done it, it stays so. Places on the patch are [u, v]: 0..1 from left to right and from top to bottom, as somebody before it reads.
// One draw call and 84 triangles, and only from the movie on: before it the hull's own picture has the soot there.
import * as THREE from 'three';
import { getNode } from '../core/models';
import { V } from '../core/three-helpers';
import { rocket } from './rocket';
import { dusty } from './ship-dust';
import { pol } from './ship-stance';

export type UV = readonly [u: number, v: number];
/** Azimuths and heights of the patch: TAIL in game_rocket.py. */
const TAIL = { az: [161.6, 198.6], y: [2.82, 3.285] } as const;
/** Its size on the hull (m). */
const SIZE = [1.25, TAIL.y[1] - TAIL.y[0]] as const;

const mesh = getNode<THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>(rocket.inner, 'Name_Tail');
/** How far the paint is from her axis (the plates are flat between their ribs, so it is a middle). */
const R = ((): number => {
  const p = mesh.geometry.getAttribute('position'), v = V(0, 0, 0);
  let sum = 0;
  for (let i = 0; i < p.count; i++) sum += Math.hypot(v.fromBufferAttribute(p, i).multiply(mesh.scale).add(mesh.position).x, v.z);
  return sum / p.count;
})();

/* ---------- what is wiped ---------- */
const W = 160, H = 60;
/** 0 sooty .. 255 wiped */
const wiped = new Uint8Array(W * H);
const mask = new THREE.DataTexture(wiped, W, H, THREE.RedFormat);
mask.minFilter = mask.magFilter = THREE.LinearFilter;
mask.needsUpdate = true;
/** A palm of radius r (m) has been here: the middle is clean, the edge streaky. */
export function wipe([u, v]: UV, r = 0.085): void {
  const x0 = u * W, y0 = v * H, rx = (r / SIZE[0]) * W, ry = (r / SIZE[1]) * H;
  for (let y = Math.max(0, Math.floor(y0 - ry)); y < Math.min(H, y0 + ry + 1); y++) {
    for (let x = Math.max(0, Math.floor(x0 - rx)); x < Math.min(W, x0 + rx + 1); x++) {
      const d = Math.hypot((x + 0.5 - x0) / rx, (y + 0.5 - y0) / ry), c = Math.max(0, Math.min(1, (1 - d) / 0.4)), i = y * W + x, now = Math.round(255 * c);
      if (now > wiped[i]!) wiped[i] = now;
    }
  }
  mask.needsUpdate = true;
}
/** ... along a line of places. */
export function wipeAlong(path: readonly UV[]): void {
  for (let i = 1; i < path.length; i++) for (let k = 0; k <= 1; k += 0.05) wipe([path[i - 1]![0] + (path[i]![0] - path[i - 1]![0]) * k, path[i - 1]![1] + (path[i]![1] - path[i - 1]![1]) * k]);
}
export function sootBack(): void {
  wiped.fill(0);
  mask.needsUpdate = true;
}

/* ---------- its paint: both pictures lie in one texture, the clean one above ---------- */
{
  const m = (mesh.material = mesh.material.clone());
  dusty(m);
  const dust = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    dust(sh, r);
    sh.uniforms.uWiped = { value: mask };
    const both = (map: string): string => `mix( texture2D( ${map}, vMapUv + vec2( 0., .5 ) ), texture2D( ${map}, vMapUv ), clean )`;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uWiped;')
      .replace('#include <map_fragment>', `
  float clean = texture2D( uWiped, vec2( vMapUv.x, vMapUv.y * 2. ) ).r;
  {
    // grains of soot stay in the edge of the stroke
    vec2 g = vMapUv * vec2( 330., 60. );
    float n = sin( g.x + 1.9 * sin( g.y * .9 ) ) * sin( g.y * 1.7 + 1.3 * sin( g.x * .6 ) );
    clean = smoothstep( .3, .72, clean + .16 * n ) * .97;
  }
  #include <map_fragment>`)
      .replace('#include <map_fragment>', `diffuseColor *= ${both('map')};`)
      .replace('* clamp( .86 + .42 * vDust.x', '* ( 1. - clean ) * clamp( .86 + .42 * vDust.x')
      .replace('#include <roughnessmap_fragment>', `vec4 texelOrm = ${both('roughnessMap')};\n  float roughnessFactor = texelOrm.g;`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = texelOrm.b;')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', both('normalMap')));
  };
}
/** The patch lies over the hull (it shows the hull's own picture where nothing is wiped). */
export function showName(on: boolean): void {
  mesh.visible = on;
}
export const nameShown = (): boolean => mesh.visible;
/** How much of it is wiped, 0..1. */
export const cleanShare = (): number => wiped.reduce((a, x) => a + x, 0) / (255 * W * H);

/* ---------- where it is ---------- */
/** A place of the patch in the ship's frame: azimuth and height; and in the world, `out` metres before the paint. */
export const nameAz = (u: number): number => TAIL.az[0] + (TAIL.az[1] - TAIL.az[0]) * u;
export function nameAt([u, v]: UV, out = 0): THREE.Vector3 {
  rocket.outer.updateMatrixWorld(true);
  return rocket.inner.localToWorld(pol(nameAz(u), R + out, TAIL.y[1] + (TAIL.y[0] - TAIL.y[1]) * v));
}
