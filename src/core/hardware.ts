// Small hardware made in code: painted bars, rods, rings, springs and torn plates for the workbench and for what Bolt wears.
// Every piece carries its colour in its vertices, so that a whole thing is one mesh and one draw call. The wear of the
// paint is drawn by the shader from the place on the thing: no picture to load.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { col } from './three-helpers';

type Geo = THREE.BufferGeometry;
export const HUE = { orange: '#d9682a', cream: '#cfc4b0', dark: '#2b2a2c', steel: '#77787a', copper: '#c07a3c', amber: '#ffb35c', black: '#141315', rib: '#7d7468' } as const;

/** Give all of a piece one colour. */
export function paint(g: Geo, hex: string, k = 0.8): Geo {
  const n = g.getAttribute('position').count, c = col(hex).multiplyScalar(k), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
export const merge = (g: readonly Geo[]): Geo => mergeGeometries([...g]);
export const box = (w: number, h: number, d: number, hex: string, x: number, y: number, z: number, rx = 0, rz = 0): Geo => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z), hex);
/** A bar along x with its long edges taken off. */
export function bar(w: number, h: number, d: number, hex: string, x: number, y: number, z: number): Geo {
  const k = Math.min(h, d) * 0.28, a = d / 2, b = h / 2, s = new THREE.Shape();
  s.moveTo(-a + k, -b).lineTo(a - k, -b).lineTo(a, -b + k).lineTo(a, b - k).lineTo(a - k, b).lineTo(-a + k, b).lineTo(-a, b - k).lineTo(-a, -b + k);
  return paint(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2).translate(x, y, z), hex);
}
/** A rod along y, l long, a little thinner at its foot; then turned and put in its place. */
export const rod = (r: number, l: number, hex: string, x: number, y: number, z: number, rx = 0, rz = 0, sides = 7, foot = 0.85): Geo => paint(new THREE.CylinderGeometry(r, r * foot, l, sides).rotateX(rx).rotateZ(rz).translate(x, y, z), hex);
/** A ring round y (rx = 0: round z). */
export const ring = (R: number, r: number, hex: string, x: number, y: number, z: number, rx = Math.PI / 2, rz = 0, sides = 12): Geo => paint(new THREE.TorusGeometry(R, r, 4, sides).rotateX(rx).rotateZ(rz).translate(x, y, z), hex);
/** Turns of wire along y. */
export const spring = (R: number, wire: number, y0: number, y1: number, turns: number, hex: string, x = 0, z = 0): Geo[] => Array.from({ length: turns }, (_, i) => ring(R, wire, hex, x, y0 + ((y1 - y0) * (i + 0.5)) / turns, z, Math.PI / 2 + 0.18, 0, 10));
/** A plate torn off something, w x h, t thick along z; seed: how its edge ran. Its back (-z) and its edge show the other colour. */
export function torn(w: number, h: number, t: number, hex: string, back: string, seed: number, n = 15): Geo {
  const s = new THREE.Shape(), r = (i: number): number => ((q) => q - Math.floor(q))(Math.sin(i * 91.7 + seed * 13.1) * 43758.5);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.35 * (r(i + 50) - 0.5)) / n) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), u = (0.5 / Math.max(Math.abs(c), Math.abs(d)) ** 0.9) * (0.85 + 0.17 * r(i));
    if (i) s.lineTo(c * u * w, d * u * h);
    else s.moveTo(c * u * w, d * u * h);
  }
  s.closePath();
  const g = paint(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2), hex), nz = g.getAttribute('normal'), c = g.getAttribute('color'), b = col(back).multiplyScalar(0.8);
  for (let i = 0; i < nz.count; i++) if (nz.getZ(i) < 0.5) c.setXYZ(i, b.r, b.g, b.b);
  return g;
}

/** Worn paint: chips down to the metal, stains, and dust that has settled on what lies flat. */
const WEAR = /* glsl */ `
  vec3 wP = vWear * 15.;
  float wA = wearNoise(wP), wB = wearNoise(wP * 3.7 + 11.), wC = wearNoise(vec3(wP.x * 2.6, wP.y * .7, wP.z * 2.6) + 5.);
  diffuseColor.rgb *= .74 + .36 * wA * wB + .16 * wC;
  float wChip = smoothstep(.62, .68, wA * .5 + wB * .5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .068, .062), wChip * .8);`;
/** The material of all of it. With `fade` it can be thinned out dot by dot (1: whole). */
export function hardwareMat(fade?: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.2 });
  m.onBeforeCompile = (sh) => {
    if (fade) sh.uniforms.uFade = fade;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWear;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWear;
        ${fade ? 'uniform float uFade;' : ''}
        float wearHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float wearNoise(vec3 x) {
          vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(wearHash(i), wearHash(i + vec3(1, 0, 0)), f.x), mix(wearHash(i + vec3(0, 1, 0)), wearHash(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(wearHash(i + vec3(0, 0, 1)), wearHash(i + vec3(1, 0, 1)), f.x), mix(wearHash(i + vec3(0, 1, 1)), wearHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + WEAR);
    if (fade) sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uFade < .99) {
          vec2 q = floor(mod(gl_FragCoord.xy, 4.)), a = mod(q, 2.), b = floor(q / 2.);
          if ((4. * mod(2. * a.x + 3. * a.y, 4.) + mod(2. * b.x + 3. * b.y, 4.) + .5) / 16. > uFade) discard;
        }`);
  };
  m.customProgramCacheKey = () => 'hardware' + !!fade;
  return m;
}
