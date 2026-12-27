// The workbench by the ship. Its pieces are the torn skin and a broken landing leg (her spare one, carried outside and torn off: the three she stands on are all hers), which lie in a heap beside
// her since she came down; when he has brought iron enough he puts the same pieces together. One mesh: every piece keeps
// two places, in the heap and in the bench, and goes from the one to the other. On its board hangs a small sign for each
// tool he has made, with a washer for every level. Two draw calls on a phone (shadow included), one more while he works.
import * as THREE from 'three';
import { BENCH, type ToolId } from '../config/tools';
import { HUE, bar, box, hardwareMat, merge, paint, ring, rod, torn } from '../core/hardware';
import { smooth } from '../core/math';
import { camera, scene } from '../render/renderer';
import { COLLIDERS } from './props';
import { heightAt } from './terrain';
import { sinceLanding } from './terrain/iron-map';

const [x, z] = BENCH.at;
/** Its middle: for his eyes and the camera. */
export const benchAt = new THREE.Vector3(x, heightAt(x, z) + 1.15, z);
/** m: the table's top over the ground, and where on it he works (right, towards him). */
export const TOP = 0.98;
const PLATE = { x: 0.34, z: 0.42 };

/* ---------- the pieces: +z towards him, the ship behind it ---------- */
const { orange, cream, dark, steel, copper, rib } = HUE;
type Lie = readonly [x: number, y: number, z: number, rx: number, ry: number, rz: number];
interface Piece {
  /** as it stands in the bench */
  g: THREE.BufferGeometry;
  /** where its middle lies in the heap, and how it is turned there */
  lie: Lie;
}
/** The eight pegs, in the order of the tools. */
const peg = (i: number): readonly [number, number, number] => [-0.63 + (i % 4) * 0.42, i < 4 ? 1.79 : 1.37, -0.27];
const flat = (g: THREE.BufferGeometry, y: number, z0 = 0): THREE.BufferGeometry => g.rotateX(-Math.PI / 2).translate(0, y, z0);
function pieces(): Piece[] {
  const out: Piece[] = [], put = (lie: Lie, ...g: THREE.BufferGeometry[]): void => void out.push({ g: merge(g), lie });
  // the leg that broke when she came down: its four struts, crossed at both ends of the table, on two halves of its foot
  for (const s of [-1, 1]) {
    put(s < 0 ? [-0.55, 0.16, 0.62, 1.42, 0.5, 0.2] : [0.85, 0.5, -0.3, 0.55, -0.7, 0.3], rod(0.05, 1.12, steel, s * 0.7, 0.47, 0.1, 0.42 * s, 0.05), ring(0.055, 0.014, dark, s * 0.7, 0.68, 0.1 + 0.095 * s, Math.PI / 2 + 0.42 * s));
    put(s < 0 ? [0.25, 0.2, 0.75, 1.5, -1.1, 0] : [-0.75, 0.42, -0.1, 0.9, 1.3, 0.4], rod(0.042, 1.1, orange, s * 0.76, 0.47, 0.1, -0.42 * s, -0.04), rod(0.07, 0.12, dark, s * 0.73, 0.48, 0.1, 0, Math.PI / 2, 8, 1));
    put([s * 0.62, 0.05, 0.85 - s * 0.2, 0.12, 0, 0.1 * s], rod(0.17, 0.05, dark, s * 0.7, 0.035, 0.1 + 0.22 * s, 0, 0, 10, 1.15), rod(0.17, 0.05, dark, s * 0.76, 0.03, 0.1 - 0.22 * s, 0, 0, 10, 1.15));
  }
  // the table: a plate of her skin, pale side up, with the ribs it was riveted to
  const plate = (w: number, h: number, seed: number, hex: string = cream): THREE.BufferGeometry => torn(w, h, 0.045, hex, rib, seed);
  put([0.25, 0.17, 0.42, -0.2, 0.5, 0.17], flat(plate(1.95, 1.12, 3), TOP - 0.03, 0.12), box(1.62, 0.05, 0.06, rib, 0, TOP - 0.075, 0.42), box(1.62, 0.05, 0.06, rib, 0, TOP - 0.075, -0.18), box(1.5, 0.008, 0.075, orange, 0.02, TOP - 0.006, 0.55), ...rivets(-0.72, 0.72, 7, (u) => [u, TOP - 0.004, -0.2], 0));
  // the board behind it, half in her orange, on two posts, with its eight pegs
  put([-0.25, 0.42, -0.2, 0.86, -0.75, -0.16],
    plate(1.95, 1.06, 8).rotateX(-0.07).translate(0, 1.6, -0.34), box(1.72, 0.09, 0.008, orange, 0, 2.0, -0.342, -0.07), box(0.42, 0.16, 0.008, orange, 0.62, 1.2, -0.285, -0.07),
    box(0.07, 0.95, 0.06, steel, -0.78, 1.2, -0.4), box(0.07, 0.95, 0.06, steel, 0.78, 1.2, -0.4), ...rivets(-0.84, 0.84, 7, (u) => [u, 1.92, -0.337], Math.PI / 2),
    ...Array.from({ length: 8 }, (_, i) => { const [px, py] = peg(i); return rod(0.014, 0.12, steel, px, py, -0.27, Math.PI / 2 - 0.2, 0, 6, 1); }));
  // a vice at one end, a dish with screws at the other
  put([1.1, 0.12, 0.5, 0.3, 0.6, 1.2], box(0.15, 0.13, 0.2, dark, 0.7, TOP + 0.06, 0.28), box(0.18, 0.1, 0.035, steel, 0.7, TOP + 0.15, 0.24), box(0.18, 0.1, 0.035, steel, 0.7, TOP + 0.15, 0.36), rod(0.014, 0.24, steel, 0.7, TOP + 0.08, 0.46, Math.PI / 2, 0, 6, 1), rod(0.01, 0.17, steel, 0.7, TOP + 0.08, 0.57, 0, Math.PI / 2, 6, 1));
  put([-0.95, 0.08, 0.35, 0, 0.8, 0.15], paint(new THREE.CylinderGeometry(0.13, 0.1, 0.07, 10).translate(-0.68, TOP + 0.03, 0.02), copper), paint(new THREE.CylinderGeometry(0.11, 0.11, 0.004, 10).translate(-0.68, TOP + 0.067, 0.02), dark), ...[0, 1, 2, 3].map((i) => rod(0.012, 0.07, steel, -0.72 + 0.03 * i, TOP + 0.08, 0.02 + 0.03 * Math.sin(i * 9), 1.3, i, 5, 1)));
  return out;
}
const rivets = (from: number, to: number, n: number, at: (u: number) => [number, number, number], rx: number): THREE.BufferGeometry[] =>
  Array.from({ length: n }, (_, i) => { const [a, b, c] = at(from + ((to - from) * i) / (n - 1)); return rod(0.017, 0.012, steel, a, b, c, rx, 0, 5, 1.2); });

/** The sign of a tool, about a hand high: what hangs on its peg, and what takes shape under his wrench. */
const SIGN: Record<ToolId, () => THREE.BufferGeometry[]> = {
  width: () => [box(0.27, 0.036, 0.03, orange, 0, 0.04, 0), ...[-0.105, -0.0525, 0, 0.0525, 0.105].map((u) => box(0.014, 0.1, 0.014, steel, u, -0.02, 0))],
  basket: () => [box(0.17, 0.14, 0.08, cream, 0, 0, 0), box(0.19, 0.025, 0.09, orange, 0, 0.07, 0), box(0.13, 0.035, 0.09, dark, 0, -0.01, 0)],
  throw: () => [paint(new THREE.IcosahedronGeometry(0.052, 1).translate(0.045, 0.03, 0), HUE.black), ring(0.068, 0.014, steel, -0.035, -0.03, 0, 0), ring(0.045, 0.01, copper, -0.035, -0.03, 0.012, 0)],
  pull: () => [paint(new THREE.TorusGeometry(0.066, 0.026, 5, 10, Math.PI), orange), box(0.052, 0.055, 0.052, steel, -0.066, -0.03, 0), box(0.052, 0.055, 0.052, steel, 0.066, -0.03, 0)],
  legs: () => [box(0.08, 0.16, 0.03, orange, -0.02, 0.01, 0), box(0.15, 0.03, 0.05, dark, 0.01, -0.08, 0)],
  teeth: () => [-0.05, 0, 0.05].map((u) => rod(0.014, 0.18, cream, u, 0, 0)),
  aim: () => [ring(0.08, 0.01, steel, 0, 0, 0, 0), ring(0.045, 0.01, HUE.amber, 0, 0, 0, 0), box(0.02, 0.02, 0.03, dark, 0, 0, 0)],
  auto: () => [box(0.02, 0.17, 0.02, steel, 0, 0, 0, 0, -0.5), paint(new THREE.CylinderGeometry(0.05, 0.03, 0.04, 8).translate(0.045, 0.08, 0), dark), ring(0.03, 0.01, copper, -0.035, -0.06, 0, 0)],
};
const PEGS = Object.keys(SIGN) as ToolId[];

/* ---------- the mesh ---------- */
const fade = { value: 1 };
const group = new THREE.Group(), body = { x, z, r: BENCH.r, h: 1.1 };
group.name = 'Bench';
group.position.set(x, heightAt(x, z), z);
group.rotation.y = Math.atan2(x, z); // its back to the ship
const parts = pieces(), whole = merge(parts.map((p) => p.g)), rest = { p: whole.getAttribute('position').array.slice(), n: whole.getAttribute('normal').array.slice() };
const mesh = new THREE.Mesh(whole, hardwareMat(fade)), signs = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), mesh.material);
mesh.castShadow = mesh.receiveShadow = signs.receiveShadow = true;
mesh.frustumCulled = signs.visible = false;
group.add(mesh, signs);
scene.add(group);
sinceLanding.push(group); // not in her memories
/** What each piece turns about, its way out of the heap, and its vertices. */
const moves = ((): { mid: THREE.Vector3; lie: THREE.Vector3; turn: THREE.Quaternion; from: number; to: number }[] => {
  let n = 0;
  return parts.map(({ g, lie }) => {
    g.computeBoundingBox();
    const from = n, [lx, ly, lz, rx, ry, rz] = lie;
    n += g.getAttribute('position').count;
    return { mid: g.boundingBox!.getCenter(new THREE.Vector3()), lie: new THREE.Vector3(lx, ly, lz), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), from, to: n };
  });
})();
const q = new THREE.Quaternion(), v = new THREE.Vector3(), c = new THREE.Vector3(), NONE = new THREE.Quaternion();
/** Every piece at its share k(i) of the way from the heap (0) to the bench (1). */
function pose(k: (i: number) => number): void {
  const P = whole.getAttribute('position') as THREE.BufferAttribute, N = whole.getAttribute('normal') as THREE.BufferAttribute;
  moves.forEach((m, i) => {
    const u = k(i), e = smooth(0, 1, u);
    q.copy(m.turn).slerp(NONE, e);
    c.copy(m.lie).lerp(m.mid, e).y += 0.45 * Math.sin(Math.PI * u) * (1 - 0.5 * u);
    for (let j = m.from; j < m.to; j++) {
      v.fromArray(rest.p, j * 3).sub(m.mid).applyQuaternion(q).add(c);
      P.setXYZ(j, v.x, v.y, v.z);
      v.fromArray(rest.n, j * 3).applyQuaternion(q);
      N.setXYZ(j, v.x, v.y, v.z);
    }
  });
  P.needsUpdate = N.needsUpdate = true;
}
/** How many pieces there are to put together. */
export const PIECES = parts.length;
/** While he builds it: n pieces (and a share of the next) are in their places. */
export const assemble = (n: number): void => pose((i) => Math.max(0, Math.min(1, n - i)));

/** The bench as it is now: a heap, or standing. While he puts it together, assemble() leads it from the one to the other. */
export function showBench(up: boolean): void {
  if (!COLLIDERS.includes(body)) COLLIDERS.push(body);
  body.h = up ? 1.1 : 0.7;
  pose(() => (up ? 1 : 0));
  signs.visible = up;
}
/** What hangs on the pegs. */
export function hangSigns(lv: Readonly<Record<ToolId, number>>, most: (id: ToolId) => number): void {
  const g: THREE.BufferGeometry[] = [];
  PEGS.forEach((id, i) => {
    if (!lv[id]) return;
    const [px, py, pz] = peg(i);
    for (const s of SIGN[id]()) g.push((lv[id] >= most(id) ? paint(s, '#e79a1c') : s).translate(px, py - 0.13, pz + 0.035));
    for (let k = 0; k < lv[id]; k++) g.push(rod(0.036, 0.013, k % 2 ? cream : HUE.amber, px, py, pz + 0.01 + k * 0.017, Math.PI / 2, 0, 8, 1));
  });
  signs.geometry.dispose();
  signs.geometry = g.length ? merge(g) : new THREE.BufferGeometry();
}
/** A place on the bench in the world; from its middle: to the right as he sees it is -x. */
export const onBench = (o: THREE.Vector3): THREE.Vector3 => group.localToWorld(o);
/** Where the piece lies that he is working at. */
export const atPlate = (o: THREE.Vector3): THREE.Vector3 => onBench(o.set(PLATE.x, TOP, PLATE.z));
/** The way he stands there: the direction from the ship to the bench (sin, cos), and its angle. */
export const OUT = { a: Math.atan2(x, z), x: Math.sin(Math.atan2(x, z)), z: Math.cos(Math.atan2(x, z)) } as const;

/* ---------- what he is making ---------- */
const work = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(new THREE.BufferGeometry(), hardwareMat());
work.name = 'BenchWork';
work.visible = work.frustumCulled = false;
scene.add(work);
let lies: ToolId | null = null;
/** The sign of a tool on the plate, larger than on its peg (null: nothing lies there). Whoever works at it moves it. */
export function layWork(id: ToolId | null): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  work.visible = !!id;
  if (!id || id === lies) return work;
  lies = id;
  work.geometry.dispose();
  work.geometry = merge(SIGN[id]());
  return work;
}

/** Another thing takes its place: the piece of a whole scene, in its own size (fx/bench-piece.ts). */
export function layPiece(g: THREE.BufferGeometry): typeof work {
  lies = null;
  work.geometry.dispose();
  work.geometry = g;
  work.visible = true;
  work.scale.setScalar(1);
  return work;
}

/* ---------- it never hides him ---------- */
/** Between the viewer and Bolt (at) it is thinned out, dot by dot. working: he is seen beside it then, from a place of its own. */
export function stepBenchFade(dt: number, at: THREE.Vector3, working: boolean): void {
  const cx = camera.position.x, cz = camera.position.z, lx = at.x - cx, lz = at.z - cz, k = ((x - cx) * lx + (z - cz) * lz) / (lx * lx + lz * lz || 1);
  const y = camera.position.y + (at.y + 0.7 - camera.position.y) * k, off = Math.hypot(cx + lx * k - x, cz + lz * k - z);
  const hides = signs.visible && !working && k > 0.02 && k < 0.99 && off < 1.35 && y < group.position.y + 2.5;
  fade.value = Math.max(0.25, Math.min(1, fade.value + (hides ? -dt : dt) * 3.5));
}
showBench(false);
