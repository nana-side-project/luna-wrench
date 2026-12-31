// Old boot prints as one sees them from near by, for a picture that goes down to them (chapter 2, ship/wake.ts): the sole pressed 3 cm into
// the dust, the bars of its tread left standing, a crumbled rim. The small picture of the prints everywhere (fx/ground-marks.ts) has too few
// texels for that, and its light comes from normals alone. Here the shadows that the low sun throws into the sole are worked out once, for
// the sun as it stands and the way the toes point. One draw call while the picture is on, none otherwise.
import * as THREE from 'three';
import { flatShadow, soilTint } from '../fx/ground-marks';
import { tier } from '../render/quality';
import { scene } from '../render/renderer';
import { SUN_DIR } from './layout';
import type { OldPrint } from './old-way';
import { PATCH, printLight } from './print-light';
import { heightAt } from './terrain';
import { ironNow } from './iron-dug';

const mat = new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 });
mat.name = 'DeepPrint';
mat.onBeforeCompile = (sh) => {
  flatShadow(sh);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <map_fragment>', 'vec4 press = texture2D(map, vMapUv); diffuseColor.a *= press.a;')
    .replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse *= press.r * 2.; reflectedLight.indirectDiffuse *= press.g; reflectedLight.indirectSpecular *= press.g;');
};
let mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;

const sunThen = new THREE.Vector3();
/** Works out these prints as from near by, all lit like the first of them; showDeepPrints() draws them. Costs a moment: behind a dark picture. */
export function makeDeepPrints(list: readonly OldPrint[]): void {
  dropDeepPrints();
  sunThen.copy(SUN_DIR);
  const first = list[0];
  if (!first) return;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [], NX = 8, NZ = 10, n = new THREE.Vector3();
  const slope = (x: number, z: number, e = 0.2): THREE.Vector3 => n.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
  for (const p of list) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), base = pos.length / 3;
    for (let j = 0; j <= NZ; j++)
      for (let i = 0; i <= NX; i++) {
        const a = (i / NX - 0.5) * PATCH.w, b = (j / NZ - 0.5) * PATCH.l, x = p.x + a * c + b * s, z = p.z - a * s + b * c, t = soilTint(x, z), dark = 1 - 0.83 * ironNow(x, z);
        pos.push(x, heightAt(x, z) + 0.008, z);
        col.push(t.r * dark, t.g * dark, t.b * dark);
        slope(x, z).toArray(nor, nor.length);
        uv.push(i / NX, j / NZ);
        const q = base + j * (NX + 1) + i;
        if (i < NX && j < NZ) index.push(q, q + NX + 1, q + 1, q + 1, q + NX + 1, q + NX + 2);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  const up = slope(first.x, first.z), c = Math.cos(first.yaw), s = Math.sin(first.yaw);
  const map = new THREE.DataTexture(printLight({ x: SUN_DIR.x * c - SUN_DIR.z * s, y: up.dot(SUN_DIR), z: SUN_DIR.x * s + SUN_DIR.z * c }), PATCH.nx, PATCH.nz);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  map.anisotropy = tier.anisotropy;
  mat.map = map;
  mesh = new THREE.Mesh(g, mat);
  mesh.name = 'DeepPrints';
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.frustumCulled = false; // nothing of it is drawn yet, but its shader is ready then
  g.setDrawRange(0, 0);
  scene.add(mesh);
}
export function showDeepPrints(list: readonly OldPrint[]): void {
  if (!mesh || sunThen.dot(SUN_DIR) < 0.9999) makeDeepPrints(list);
  mesh?.geometry.setDrawRange(0, Infinity);
}
export function dropDeepPrints(): void {
  if (!mesh) return;
  mesh.removeFromParent();
  mesh.geometry.dispose();
  mat.map?.dispose();
  mat.map = null;
  mesh = null;
}
