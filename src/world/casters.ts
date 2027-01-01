// Keeps the shadow pass and the middle distance inside the triangle budget: a detailed mesh casts, and is drawn from
// some way off, with its largest parts only. The parts share the mesh's own buffers (the index is reordered once,
// biggest parts first), so there are no proxy models to maintain.
import * as THREE from 'three';

/** From `far` metres on (from the mesh's origin to the camera) a mesh is drawn with no more than `tris`: its largest parts. */
export type Thin = readonly [tris: number, far: number];
/**
 * caps: most triangles each mesh under `root` may draw into the shadow map, by mesh name. Meshes not listed cast in full.
 * thin: what is drawn of the mesh itself from farther off, one step or more, the nearest first. behind: where the mesh
 * reaches past the camera from behind (his back is to the ship) the first step does as well, as only its rim is in the picture.
 */
export function limitCasters(root: THREE.Object3D, caps: Readonly<Record<string, number>>, thin: Readonly<Record<string, readonly Thin[]>> = {}, behind = false): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh, cap = caps[o.name];
    if (!m.isMesh || !cap || !m.geometry.index || m.geometry.index.count <= cap * 3) return;
    const steps = thin[o.name] ?? [], tris = [cap, ...steps.map((t) => t[0])], n = biggestPartsFirst(m.geometry, tris);
    m.onBeforeShadow = () => m.geometry.setDrawRange(0, n[0]!);
    m.onAfterShadow = () => m.geometry.setDrawRange(0, Infinity);
    if (!steps.length) return;
    m.onBeforeRender = (_r, _s, cam) => {
      const a = m.matrixWorld.elements, b = cam.matrixWorld.elements, x = a[12] - b[12], y = a[13] - b[13], z = a[14] - b[14], d2 = x * x + y * y + z * z;
      let k = behind && x * b[8] + z * b[10] > 0 ? 1 : 0; // a camera looks along its own -z
      while (k < steps.length && d2 > steps[k]![1] ** 2) k++;
      m.geometry.setDrawRange(0, k ? n[k]! : Infinity);
    };
  });
}

const seenFrom = new THREE.Matrix4(), eye = new THREE.Vector3();
const corners = Array.from({ length: 8 }, () => new THREE.Vector4()), FACES = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]] as const;
/** A face cut by the edges of the picture: what is left of it, as x, y, w; two buffers, used in turn. */
const cut = [new Float32Array(48), new Float32Array(48)] as const;
/** Inside one edge of the picture (> 0): left, right, lower, upper, before the eye. */
const inside = (e: number, x: number, y: number, w: number): number => (e === 0 ? w + x : e === 1 ? w - x : e === 2 ? w + y : e === 3 ? w - y : w - 1e-4);
const boxes = new WeakMap<THREE.BufferGeometry, THREE.Box3[]>();
/** The boxes round its triangles, three by three over its two longer sides: a low thing with one tall corner has no tall box. */
function boxesOf(g: THREE.BufferGeometry): THREE.Box3[] {
  const have = boxes.get(g);
  if (have) return have;
  if (!g.boundingBox) g.computeBoundingBox();
  const all = g.boundingBox!, size = all.getSize(eye).toArray(), low = size.indexOf(Math.min(...size)), [a, b] = [0, 1, 2].filter((k) => k !== low) as [number, number], lo = all.min.toArray();
  const p = g.getAttribute('position'), ix = g.index, n = ix ? ix.count : p.count, cells = Array.from({ length: 9 }, () => new THREE.Box3()), t = [0, 1, 2].map(() => new THREE.Vector3());
  const third = (k: number): number => Math.min(2, Math.max(0, Math.floor(((t.reduce((q, v) => q + v.getComponent(k), 0) / 3 - lo[k]!) / (size[k]! || 1)) * 3)));
  for (let i = 0; i < n; i += 3) {
    t.forEach((v, k) => v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k));
    const c = cells[third(a) * 3 + third(b)]!;
    for (const v of t) c.expandByPoint(v);
  }
  const some = cells.filter((c) => !c.isEmpty());
  boxes.set(g, some);
  return some;
}
/** Can any of it be in this camera's picture? Asked of its boxes as they stand, face by face: far closer than the sphere three.js asks of, for a flat thing, a long one and a large one beside the picture. */
export const inPicture = (m: THREE.Mesh, cam: THREE.Camera): boolean => boxesOf(m.geometry).some((b) => boxSeen(b, m, cam));
function boxSeen(b: THREE.Box3, m: THREE.Mesh, cam: THREE.Camera): boolean {
  if (b.containsPoint(eye.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(seenFrom.copy(m.matrixWorld).invert()))) return true;
  seenFrom.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(m.matrixWorld);
  corners.forEach((c, i) => c.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z, 1).applyMatrix4(seenFrom));
  for (const face of FACES) {
    let from: Float32Array = cut[0], to: Float32Array = cut[1], n = 4;
    face.forEach((i, k) => {
      from[k * 3] = corners[i]!.x;
      from[k * 3 + 1] = corners[i]!.y;
      from[k * 3 + 2] = corners[i]!.w;
    });
    for (let e = 0; e < 5 && n; e++) {
      let o = 0;
      for (let i = 0; i < n; i++) {
        const p = i * 3, q = ((i + 1) % n) * 3, a = inside(e, from[p]!, from[p + 1]!, from[p + 2]!), c = inside(e, from[q]!, from[q + 1]!, from[q + 2]!);
        if (a >= 0) {
          for (let k = 0; k < 3; k++) to[o * 3 + k] = from[p + k]!;
          o++;
        }
        if (a >= 0 !== c >= 0) {
          for (let k = 0; k < 3; k++) to[o * 3 + k] = from[p + k]! + ((from[q + k]! - from[p + k]!) * a) / (a - c);
          o++;
        }
      }
      [from, to, n] = [to, from, o];
    }
    if (n) return true;
  }
  return false;
}
/** Every mesh under `root` is drawn with no triangle at all while all of it is out of the picture. Its shadow stays. Call it after limitCasters(). */
export function emptyUnseen(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const before = m.onBeforeRender;
    m.onBeforeRender = function (this: THREE.Object3D, ...a) {
      if (inPicture(m, a[2])) before.apply(this, a);
      else m.geometry.setDrawRange(0, 0);
    };
    m.onAfterRender = () => m.geometry.setDrawRange(0, Infinity); // the shadow pass comes before the picture, and has a range of its own
  });
}

/** The connected parts of a mesh, largest surface first: each a list of triangle numbers. Vertices are split along seams and hard edges, so they are joined by position first. */
export function connectedParts(g: THREE.BufferGeometry): { area: number; tris: number[] }[] {
  const pos = g.getAttribute('position'), index = g.index!, n = index.count / 3;
  const parent = new Int32Array(pos.count), seen = new Map<number, number>();
  g.computeBoundingBox();
  const lo = g.boundingBox!.min, size = g.boundingBox!.getSize(new THREE.Vector3());
  const k = 65535 / Math.max(size.x, size.y, size.z);
  for (let i = 0; i < pos.count; i++) {
    const key = (Math.round((pos.getX(i) - lo.x) * k) * 65536 + Math.round((pos.getY(i) - lo.y) * k)) * 65536 + Math.round((pos.getZ(i) - lo.z) * k);
    const first = seen.get(key);
    if (first === undefined) seen.set(key, i);
    parent[i] = first ?? i;
  }
  const find = (i: number): number => {
    while (parent[i] !== i) { parent[i] = parent[parent[i]!]!; i = parent[i]!; }
    return i;
  };
  for (let t = 0; t < n; t++) {
    const a = find(index.getX(t * 3));
    for (const c of [1, 2]) { const b = find(index.getX(t * 3 + c)); if (b !== a) parent[b] = a; }
  }
  const parts = new Map<number, { area: number; tris: number[] }>();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < n; t++) {
    const id = find(index.getX(t * 3));
    let p = parts.get(id);
    if (!p) parts.set(id, p = { area: 0, tris: [] });
    a.fromBufferAttribute(pos, index.getX(t * 3)); b.fromBufferAttribute(pos, index.getX(t * 3 + 1)); c.fromBufferAttribute(pos, index.getX(t * 3 + 2));
    p.area += b.sub(a).cross(c.sub(a)).length();
    p.tris.push(t);
  }
  return [...parts.values()].sort((x, y) => y.area - x.area);
}

/** Sorts the index by connected part, largest surface first, so that for each cap a range from the start holds what fits under it; returns the ranges. */
function biggestPartsFirst(g: THREE.BufferGeometry, caps: readonly number[]): number[] {
  const index = g.index!, sorted = connectedParts(g), old = index.array.slice(), upTo = new Map<number, number>();
  let w = 0;
  const put = (p: { tris: number[] }): void => {
    for (const t of p.tris) for (let i = 0; i < 3; i++) index.array[w++] = old[t * 3 + i]!;
    p.tris = [];
  };
  for (const cap of [...caps].sort((x, y) => x - y)) {
    for (const p of sorted) if (w / 3 + p.tris.length <= cap) put(p);
    upTo.set(cap, w);
  }
  for (const p of sorted) put(p);
  index.needsUpdate = true;
  return caps.map((c) => upTo.get(c)!);
}
