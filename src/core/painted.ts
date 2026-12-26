// Small generated parts that share one material: their colour lies on the vertices, so that everything a thing is made of
// can be merged into one mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { col } from './three-helpers';

/** The geometry in one colour, ready to be merged with others of its kind. */
export function painted(g: THREE.BufferGeometry, hex: string, k = 0.8): THREE.BufferGeometry {
  const n = g.getAttribute('position').count, c = col(hex).multiplyScalar(k), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
export const block = (w: number, h: number, d: number, hex: string, x: number, y: number, z: number): THREE.BufferGeometry => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
/** A round bar along x with n sides. */
export const barX = (r: number, l: number, hex: string, x: number, y: number, z: number, n = 8): THREE.BufferGeometry => painted(new THREE.CylinderGeometry(r, r, l, n).rotateZ(Math.PI / 2).translate(x, y, z), hex);
export const joined = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts);
