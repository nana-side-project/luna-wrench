// The memory unit on the cabin's wall (docs/design/landing.md): a box with twelve cells, each a thin blue light, and its name in
// letters one can read. It glows quietly while they fly; the blow of the landing bends it, and its lights fail one by one, by
// themselves and unevenly, until three are left, faint. That is a thing of its own beside the lamps, which Mira puts out herself, calmly.
// Built in code, so no file is fetched. Everything is a function of the seconds since the blow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp01, mulberry32, rad, smooth } from '../core/math';
import { reduced } from '../game/state';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

const N = 12, AZ = rad(80), AT = V(Math.sin(AZ) * 1.47, 1.62, Math.cos(AZ) * 1.47);
const unit = new THREE.Group(), glow = new THREE.PointLight(0x9fe6ea, 0, 2.4, 1.6);
const cells = new THREE.InstancedMesh(new THREE.BoxGeometry(0.034, 0.135, 0.05), new THREE.MeshStandardMaterial({ color: 0xc9b48f, roughness: 0.6, metalness: 0.2 }), N);
const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(0.017, 0.1, 0.006), new THREE.MeshBasicMaterial(), N);
/** Seconds after the blow at which each cell goes dark; the last three only sink. */
export const FAILS: readonly number[] = [0.95, 0.12, Infinity, 0.3, 1.7, 0.2, 1.25, Infinity, 0.42, 2.0, Infinity, 0.62];
/** Three spring out of their rails: which, and where to (in the unit's own frame). */
const OUT: Record<number, readonly [x: number, y: number, z: number, turn: number]> = { 1: [-0.02, 0.05, 0.07, 0.5], 5: [0.05, -0.16, 0.1, 1.3], 8: [-0.01, -0.05, 0.06, -0.45] };
const LIT = [0.35, 1.6, 1.5] as const;

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V(0, 0, 0), one = V(1, 1, 1), c = new THREE.Color(), axis = V(0.8, 0.3, 0.5).normalize();
const cellAt = (i: number): [number, number, number] => [-0.137 + (i % 6) * 0.055, i < 6 ? 0.04 : -0.13, 0.065];

/** How bright cell i is, `t` s after the blow (before it: 1). */
export function cellLight(i: number, t: number): number {
  if (t <= 0) return 1;
  const end = FAILS[i]!, last = end === Infinity, off = last ? 1.2 + 0.4 * (i % 3) : end;
  // it stutters towards its end: longer dark gaps, and once more bright
  const r = mulberry32(i * 131 + Math.floor(t / 0.11))(), gap = reduced() ? 1 : r < 0.25 + 0.5 * clamp01(t / off) ? 0.12 : 0.7 + 0.5 * r;
  if (t < off) return gap;
  if (last) return 0.036 + 0.012 * Math.sin(t * 2.2 + i);
  return Math.exp(-(t - off) * 9) * 0.8;
}
/** The unit as it is `t` seconds after the blow; -1: whole; Infinity: as it has been ever since. */
export function memoryAt(t: number): void {
  const e = t === Infinity ? 99 : t, hit = e <= 0 ? 0 : 1 - Math.exp(-9 * e) * Math.cos(16 * e), ring = e > 0 && !reduced() ? Math.exp(-3 * e) : 0;
  unit.rotation.set(0.13 + 0.1 * hit, AZ + Math.PI, 0.17 * hit + 0.03 * ring * Math.sin(47 * e));
  unit.position.copy(AT).add(p.set(-0.05 * hit, -0.03 * hit + 0.012 * ring * Math.sin(61 * e), 0));
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const [x, y, z] = cellAt(i), o = OUT[i], k = o ? smooth(0.02, 0.4, e) : 0, b = cellLight(i, e);
    p.set(x + (o?.[0] ?? 0) * k, y + (o?.[1] ?? 0) * k, z + (o?.[2] ?? 0) * k);
    q.setFromAxisAngle(axis, (o?.[3] ?? 0) * k);
    cells.setMatrixAt(i, m.compose(p, q, one));
    lights.setMatrixAt(i, m.multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.027)));
    lights.setColorAt(i, c.setRGB(0.012 + LIT[0] * b, 0.02 + LIT[1] * b, 0.02 + LIT[2] * b));
    sum += b;
  }
  for (const a of [cells.instanceMatrix, lights.instanceMatrix, lights.instanceColor!]) a.needsUpdate = true;
  glow.intensity = 0.045 * sum;
}
let plate: { g: CanvasRenderingContext2D; tex: THREE.CanvasTexture } | null = null;
function namePlate(): NonNullable<typeof plate> {
  if (plate) return plate;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 96;
  return (plate = { g: cv.getContext('2d')!, tex: new THREE.CanvasTexture(cv) });
}
/** What is written over the cells; the words come from the movies. */
export function nameMemoryUnit(text: string): void {
  const { g, tex } = namePlate();
  g.fillStyle = '#17130e';
  g.fillRect(0, 0, 512, 96);
  g.fillStyle = '#e7d3a6';
  g.font = `600 64px ${getComputedStyle(document.documentElement).getPropertyValue('--f-voice') || 'sans-serif'}`;
  g.textAlign = 'center';
  g.fillText(text, 256, 71);
  tex.needsUpdate = true;
}
/** Where it hangs now (null: it is not built yet), and hanging it somewhere else. */
export const memoryUnitIn = (): THREE.Object3D | null => unit.parent;
export const takeMemoryUnit = (into: THREE.Object3D): void => void into.add(unit);
/** Put it on the wall, before the shaders of `into` are built. It is made once. */
export function buildMemoryUnit(into: THREE.Object3D): void {
  if (unit.parent) return takeMemoryUnit(into);
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string): void => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), k = new THREE.Color(color), n = g.attributes.position!.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [k.r, k.g, k.b]).flat()), 3));
    parts.push(g);
  };
  box(0.42, 0.5, 0.05, 0, 0, -0.045, '#b9501c');
  box(0.4, 0.48, 0.09, 0, 0, 0, '#c9b48f');
  box(0.355, 0.33, 0.02, 0, -0.045, 0.04, '#1b1a18');
  for (const [y, d] of [[0.125, 0.07], [-0.215, 0.07], [-0.045, 0.055]] as const) box(0.36, 0.012, d, 0, y, 0.06, '#8d6234');
  for (const x of [-0.185, 0.185]) for (const y of [-0.225, 0.225]) box(0.014, 0.014, 0.012, x, y, 0.047, '#5a4326');
  const body = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 }));
  const t = namePlate().tex;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.0506), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0x3a3630, roughness: 0.6 }));
  label.position.set(0, 0.182, 0.047);
  body.castShadow = body.receiveShadow = cells.castShadow = cells.receiveShadow = true;
  cells.frustumCulled = lights.frustumCulled = false;
  glow.position.set(0, 0, 0.45);
  unit.rotation.order = 'YXZ';
  unit.name = 'Memory_Unit';
  unit.add(body, cells, lights, label, glow);
  into.add(unit);
  memoryAt(Infinity);
}
