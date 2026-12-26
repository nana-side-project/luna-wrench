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
