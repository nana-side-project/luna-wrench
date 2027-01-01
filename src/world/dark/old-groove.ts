// Over the edge of the rim into the dark: the groove of the box he once pulled out here, his prints on both sides of it, and the smaller
// ones that went home from the head of the way up (docs/design/ch2-parts/dark.md 5). In the main world the same marks come from the ship and
// end at D(6, 46.4) (world/valley-rows.ts). Behind the edge it is those very ones that go on here, until the picture of the plain has them
// (home.ts): so neither row ends anywhere. On the dust the groove goes down with the leap and is lost
// under what has slid since; nothing of it lies on the floor below. Two draw calls.
import * as THREE from 'three';
import { smooth } from '../../core/math';
import { OLD_WAY, walk, wayThrough, type OldPrint, type WayPoint } from '../old-way';
import { sunOn } from './ground';
import { rowPrints, grooveWays } from '../valley-rows';
import { beyond } from './home';
import { ORIGIN, fromWorld, groundAt, toWorld } from './plan';
import { U } from './shade';

const p = (u: number, v: number): { x: number; z: number } => { const w = toWorld({ u, v, h: 0 }); return { x: w.x, z: w.z }; };
/** Out with the box, over the lip and down the dust; home again beside it from the head of the way up, without it. */
const DOWNWARD = [p(6, 46.4), p(5.7, 45.4), p(5.2, 43.6), p(4.6, 41.5)], HOME = [p(12.6, 47.5), p(10.9, 48), p(9.3, 48.7), p(8, 49.8)];
/** The rows of the plain go on here from the picture's near edge to this line (world z); from it on they are the dark's own. */
const FROM = 222, OWN = { groove: 238.7, out: 238.2, home: 235.5 };
/** m of the ribbon from side to side, over the ground, and along which it is lost at its lower end. */
const WIDE = 0.8, OVER = 0.03, LOST = 3, HOMEWARD = 0.42;

const GLSL = `
  uniform vec3 uStar, uSun, uRim, uSunDir;
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
  // the ground there is drawn already: this takes light from it (deep) and adds some (up: the side of a small heap that faces the sun)
  vec4 mark(float deep, float up, vec2 lit, float k){
    vec3 add = vec3(.34, .27, .25) * (uSun * uRim * lit.x * 3.2 + uStar * lit.y * 3.) * up;
    return vec4(add, deep) * k;
  }`;
const material = (vertex: string, fragment: string): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: vertex, fragmentShader: GLSL + fragment,
  });
const litAt = (x: number, z: number, sun: THREE.Vector3): [number, number] => {
  const { u, v } = fromWorld(x, z), h = groundAt(u, v);
  return [sunOn(u, v, h, sun), 0.9];
};
const yAt = (x: number, z: number): number => { const { u, v } = fromWorld(x, z); return ORIGIN.y + beyond(u, v).h + OVER; };
/** As the picture comes, the mark goes. */
const here = (x: number, z: number): number => { const { u, v } = fromWorld(x, z); return 1 - beyond(u, v).far; };

function ribbon(way: readonly WayPoint[], sun: THREE.Vector3): THREE.Mesh {
  const rows = way.filter((_, i) => i % 3 === 0), pos: number[] = [], at: number[] = [], lit: number[] = [], index: number[] = [], end = way[way.length - 1]!.s, ACROSS = 6;
  rows.forEach((w, i) => {
    const l = litAt(w.x, w.z, sun), k = here(w.x, w.z) * smooth(end, end - LOST, w.s);
    for (let j = 0; j <= ACROSS; j++) {
      const s = (j / ACROSS - 0.5) * WIDE, x = w.x + w.dz * s, z = w.z - w.dx * s;
      pos.push(x, yAt(x, z), z);
      at.push(s, w.s, k);
      lit.push(...l);
      if (i && j) { const b = i * (ACROSS + 1) + j, a = b - ACROSS - 1; index.push(a - 1, b - 1, a, a, b - 1, b); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aLit', new THREE.Float32BufferAttribute(lit, 2));
  g.setIndex(index);
  const m = new THREE.Mesh(g, material(
    'attribute vec3 aAt; attribute vec2 aLit; varying vec3 vAt; varying vec2 vLit; varying vec3 vP; void main(){ vAt = aAt; vLit = aLit; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    `varying vec3 vAt; varying vec2 vLit; varying vec3 vP;
    void main(){
      // a shallow bed, soft at its sides, with the soil it has pushed aside in small heaps, and a few long scratches
      float s = vAt.x, wob = (noise(vec2(vAt.y * 2.2, s > 0. ? 3. : 8.)) - .5) * .07, d = abs(s) - ${(OLD_WAY.groove / 2).toFixed(3)} + wob, crumb = noise(vP.xz * 16.);
      float bed = 1. - smoothstep(-.07, .03, d), bank = exp(-pow((d - .055) / .045, 2.)) * (.45 + .75 * crumb), line = smoothstep(.55, .8, noise(vec2(s * 26., vAt.y * .5)));
      // the sun comes in low from one side: that wall of it lies in shadow, the other one catches it
      float facing = uSunDir.x > 0. ? s : -s;
      float shade = smoothstep(-.02, .2, facing);
      gl_FragColor = mark(clamp(bed * (.42 + .16 * line + .1 * crumb + .22 * shade) + bank * (facing > 0. ? .26 : .0), 0., .85), bank * (facing > 0. ? .15 : .75), vLit, vAt.z);
    }`));
  m.frustumCulled = false;
  m.renderOrder = 1;
  return m;
}
function soles(list: readonly (OldPrint & { size: number })[], sun: THREE.Vector3): THREE.InstancedMesh {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
  const lit = new Float32Array(list.length * 3);
  const m = new THREE.InstancedMesh(g, material(
    'attribute vec3 aLit; varying vec2 vUv; varying vec3 vLit; void main(){ vUv = uv; vLit = aLit; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
    `varying vec2 vUv; varying vec3 vLit;
    void main(){
      // his own tread: a broad sole and a heel, bars across; worn soft
      vec2 a = (vUv - .5) * vec2(.3, .42); float wide = .088 + .012 * smoothstep(-.02, .08, -a.y);
      vec2 s = abs(a - vec2(0., 0.)) - vec2(wide, .15) + .05; float out_ = length(max(s, 0.)) + min(max(s.x, s.y), 0.) - .05;
      float sole = 1. - smoothstep(-.012, .012, out_), gap = smoothstep(.016, .006, abs(a.y - .045)), bars = smoothstep(.25, .75, .5 + .5 * sin(a.y * 170.));
      float bank = exp(-pow((out_ - .014) / .012, 2.));
      gl_FragColor = mark(clamp(sole * mix(.40 + .26 * bars, .16, gap), 0., .8), bank * .5, vLit.xy, vLit.z);
    }`), list.length);
  list.forEach((o, i) => {
    const e = 0.18, y = (x: number, z: number): number => yAt(x, z), l = litAt(o.x, o.z, sun);
    n.set(y(o.x - e, o.z) - y(o.x + e, o.z), 2 * e, y(o.x, o.z - e) - y(o.x, o.z + e)).normalize();
    q.setFromUnitVectors(up, n).multiply(turn.setFromAxisAngle(up, o.yaw + Math.PI));
    m.setMatrixAt(i, m4.compose(new THREE.Vector3(o.x, y(o.x, o.z), o.z), q, new THREE.Vector3(0.3 * o.size, 1, 0.42 * o.size)));
    lit.set([l[0], l[1], o.k], i * 3);
  });
  g.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 3));
  m.frustumCulled = false;
  m.renderOrder = 1;
  return m;
}
/** In steps (set.ts: prepareCrater). */
export function* oldGroove(): Generator<void, THREE.Group> {
  const plain = grooveWays().at(-1)!.filter((w) => w.z > FROM && w.z < OWN.groove), g = new THREE.Group(), sun = U.uSunDir.value, own = wayThrough(DOWNWARD), home = wayThrough(HOME), long = plain.at(-1)!.s - plain[0]!.s + 0.1;
  // one ribbon from under the picture over the lip and down
  const out = [...plain.map((w) => ({ ...w, s: w.s - plain[0]!.s })), ...own.map((w) => ({ ...w, s: w.s + long }))], end = out[out.length - 1]!.s;
  g.name = 'OldGroove';
  g.add(ribbon(out, sun));
  yield;
  const ownEnd = own[own.length - 1]!.s, steps = walk(own, 31, { foot: OLD_WAY.haul, k: (s) => smooth(ownEnd, ownEnd - LOST, s) }).map((o) => ({ ...o, size: 1 }));
  const edge = { out: OWN.out, back: OWN.home };
  for (const row of ['out', 'back'] as const) for (const o of rowPrints(row)) if (o.z > FROM && o.z < edge[row]) { const k = o.k * here(o.x, o.z); if (k > 0.02) steps.push({ ...o, k, size: 1 }); }
  // homeward he is tired: short steps
  const all = home[home.length - 1]!.s;
  for (let i = 0, s = 0.15; s < all; s += HOMEWARD, i++) {
    const w = home[Math.min(home.length - 1, Math.round(s / 0.1))]!, side = i & 1 ? 1 : -1;
    steps.push({ x: w.x + w.dz * 0.17 * side, z: w.z - w.dx * 0.17 * side, yaw: Math.atan2(w.dx, w.dz) + side * 0.09, k: 0.9, size: 0.96 });
  }
  g.add(soles(steps, sun));
  return g;
}
