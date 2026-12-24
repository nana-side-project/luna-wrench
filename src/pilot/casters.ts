// Keeps the shadow pass inside the triangle budget: each mesh casts with its largest parts only. The parts share the
// mesh's own buffers (the index is reordered once, biggest parts first), so there are no proxy models to maintain.
import * as THREE from 'three';

/** Most triangles each mesh may draw into the shadow map (matched against the mesh name). Meshes not listed cast in full. */
const CAP: [RegExp, number][] = [
  [/^Rocket_Hull/, 5000], [/^Rocket_Mech/, 13500], [/^Rocket_Leg/, 3600], [/^Bolt_Skin/, 12500], [/^Toolbox/, 5000],
  [/^ToolMat/, 1600], [/^Dish/, 3000], [/^Debris/, 1800],
];
/** All cast shadows of rocks together. */
const ROCK_CAP = 9000;

export function limitCasters(root: THREE.Object3D): void {
  const done = new Map<THREE.BufferGeometry, number>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.castShadow || !m.geometry.index) return;
    const cap = CAP.find(([re]) => re.test(m.name))?.[1];
    if (!cap || m.geometry.index.count <= cap * 3) return;
    let count = done.get(m.geometry);
    if (count === undefined) done.set(m.geometry, count = biggestPartsFirst(m.geometry, cap));
    const n = count;
    m.onBeforeShadow = () => { m.geometry.setDrawRange(0, n); };
    m.onAfterShadow = () => { m.geometry.setDrawRange(0, Infinity); };
  });
}

/** Sorts the index by connected part, largest surface first; returns how many indices fit under the cap. */
function biggestPartsFirst(g: THREE.BufferGeometry, cap: number): number {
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
  const old = index.array.slice(), cast: number[] = [], rest: number[] = [];
  for (const p of [...parts.values()].sort((x, y) => y.area - x.area)) {
    const into = cast.length + p.tris.length <= cap ? cast : rest;
    for (const t of p.tris) into.push(t);
  }
  let w = 0;
  for (const list of [cast, rest]) for (const t of list) for (let i = 0; i < 3; i++) index.array[w++] = old[t * 3 + i]!;
  index.needsUpdate = true;
  return cast.length * 3;
}

/** Of all rock instances, only the largest ones near the scene cast. Call when the instance lists are final. */
export function limitRocks(rocks: THREE.InstancedMesh[], focus: THREE.Vector3, reach: number): void {
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  const list: { rock: THREE.InstancedMesh; i: number; size: number }[] = [];
  for (const rock of rocks) {
    rock.updateWorldMatrix(true, false);
    rock.geometry.computeBoundingSphere();
    const ball = rock.geometry.boundingSphere!;
    for (let i = 0; i < rock.count; i++) {
      rock.getMatrixAt(i, m);
      m.premultiply(rock.matrixWorld);
      p.copy(ball.center).applyMatrix4(m);
      if (Math.hypot(p.x - focus.x, p.z - focus.z) < reach) list.push({ rock, i, size: ball.radius * m.getMaxScaleOnAxis() });
    }
  }
  list.sort((x, y) => y.size - x.size);
  const chosen = new Map<THREE.InstancedMesh, number[]>();
  let tris = 0;
  for (const { rock, i } of list) {
    const t = (rock.geometry.index?.count ?? rock.geometry.getAttribute('position').count) / 3;
    if (tris + t > ROCK_CAP) continue;
    tris += t;
    chosen.set(rock, [...(chosen.get(rock) ?? []), i]);
  }
  const tmp = new THREE.Matrix4();
  for (const rock of rocks) {
    const picks = (chosen.get(rock) ?? []).sort((x, y) => x - y), n = picks.length, all = rock.count;
    rock.castShadow = n > 0;
    // Swap the casters to the front; ascending order means a swap never moves an earlier pick.
    picks.forEach((from, to) => { rock.getMatrixAt(from, m); rock.getMatrixAt(to, tmp); rock.setMatrixAt(to, m); rock.setMatrixAt(from, tmp); });
    rock.onBeforeShadow = () => { rock.count = n; };
    rock.onAfterShadow = () => { rock.count = all; };
  }
}
