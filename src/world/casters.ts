// Keeps the shadow pass and the middle distance inside the triangle budget: a detailed mesh casts, and is drawn from
// some way off, with its largest parts only. The parts share the mesh's own buffers (the index is reordered once,
// biggest parts first), so there are no proxy models to maintain.
import * as THREE from 'three';

/**
 * caps: most triangles each mesh under `root` may draw into the shadow map, by mesh name. Meshes not listed cast in full.
 * thin: [triangles, distance]: from that far away (m from the mesh's origin) the mesh itself is drawn with no more than so many.
 */
export function limitCasters(root: THREE.Object3D, caps: Readonly<Record<string, number>>, thin: Readonly<Record<string, readonly [number, number]>> = {}): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh, cap = caps[o.name];
    if (!m.isMesh || !cap || !m.geometry.index || m.geometry.index.count <= cap * 3) return;
    const t = thin[o.name], [n, some] = biggestPartsFirst(m.geometry, cap, t ? t[0] : cap);
    m.onBeforeShadow = () => m.geometry.setDrawRange(0, n);
    m.onAfterShadow = () => m.geometry.setDrawRange(0, Infinity);
    if (!t) return;
    m.onBeforeRender = (_r, _s, cam) => {
      const a = m.matrixWorld.elements, b = cam.matrixWorld.elements;
      m.geometry.setDrawRange(0, (a[12] - b[12]) ** 2 + (a[13] - b[13]) ** 2 + (a[14] - b[14]) ** 2 > t[1] * t[1] ? some : Infinity);
    };
  });
}

/** Sorts the index by connected part, largest surface first; returns how many indices fit under each of two caps. */
function biggestPartsFirst(g: THREE.BufferGeometry, cap: number, more: number): [number, number] {
  const pos = g.getAttribute('position'), index = g.index!, n = index.count / 3;
  // Vertices are split along seams and hard edges, so join them by position first.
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
  const old = index.array.slice(), cast: number[] = [], some: number[] = [], rest: number[] = [], sorted = [...parts.values()].sort((x, y) => y.area - x.area);
  for (const p of sorted) if (cast.length + p.tris.length <= cap) {
    for (const t of p.tris) cast.push(t);
    p.tris = [];
  }
  for (const p of sorted) {
    const into = cast.length + some.length + p.tris.length <= more ? some : rest;
    for (const t of p.tris) into.push(t);
  }
  let w = 0;
  for (const list of [cast, some, rest]) for (const t of list) for (let i = 0; i < 3; i++) index.array[w++] = old[t * 3 + i]!;
  index.needsUpdate = true;
  return [cast.length * 3, (cast.length + some.length) * 3];
}
