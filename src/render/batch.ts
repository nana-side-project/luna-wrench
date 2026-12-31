// One draw call for every solid part of a set, one for everything in it that glows. The nodes of the model stay what a scene moves,
// shows and hides; their own meshes are switched off by layer, and the batches copy place and visibility from them in sync().
import * as THREE from 'three';

type Mesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
interface Batch {
  mesh: THREE.BatchedMesh;
  items: { m: Mesh; id: number }[];
}
export interface BatchedSet {
  solid: THREE.BatchedMesh;
  glow: THREE.BatchedMesh;
  /** the colour of what glows under the node of this name (linear, may be over 1) */
  color(name: string, c: THREE.Color): void;
  /** once a frame, before the set is drawn */
  sync(): void;
  dispose(): void;
}

function make(list: Mesh[], mat: THREE.Material, bare: boolean): Batch {
  let nv = 0, ni = 0;
  for (const m of list) {
    nv += m.geometry.attributes.position!.count;
    ni += m.geometry.index!.count;
  }
  const mesh = new THREE.BatchedMesh(list.length, nv, ni, mat);
  mesh.frustumCulled = mesh.sortObjects = false;
  mesh.perObjectFrustumCulled = !bare;
  const items = list.map((m) => {
    let g: THREE.BufferGeometry = m.geometry;
    if (bare) { // a light needs no normals and no texture
      g = new THREE.BufferGeometry();
      g.setAttribute('position', m.geometry.attributes.position!);
      g.setIndex(m.geometry.index);
    }
    const id = mesh.addInstance(mesh.addGeometry(g));
    m.layers.disableAll();
    return { m, id };
  });
  return { mesh, items };
}
const shown = (o: THREE.Object3D | null): boolean => {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
};

/** solid: the name of the material of the solid parts; glows: the nodes whose meshes glow; own: nodes whose meshes stay as they are. */
export function batchSet(root: THREE.Object3D, solid: string, glows: readonly string[], own: readonly string[] = []): BatchedSet {
  root.updateMatrixWorld(true);
  const s: Mesh[] = [], l: Mesh[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh || own.includes(m.parent!.name)) return;
    if (m.material.name === solid) s.push(m);
    else if (glows.includes(m.parent!.name)) l.push(m);
  });
  const a = make(s, s[0]!.material, false), g = make(l, new THREE.MeshBasicMaterial({ name: 'Glow' }), true);
  a.mesh.castShadow = a.mesh.receiveShadow = true;
  for (const { id } of g.items) g.mesh.setColorAt(id, new THREE.Color(0, 0, 0));
  const last = new WeakMap<Mesh, THREE.Matrix4>();
  return {
    solid: a.mesh,
    glow: g.mesh,
    color(name, c) {
      for (const { m, id } of g.items) if (m.parent!.name === name) g.mesh.setColorAt(id, c);
    },
    sync() {
      for (const { mesh, items } of [a, g])
        for (const { m, id } of items) {
          const on = shown(m);
          if (on !== mesh.getVisibleAt(id)) mesh.setVisibleAt(id, on);
          if (!on) continue;
          m.updateWorldMatrix(true, false);
          const was = last.get(m);
          if (was?.equals(m.matrixWorld)) continue;
          mesh.setMatrixAt(id, m.matrixWorld);
          last.set(m, (was ?? new THREE.Matrix4()).copy(m.matrixWorld));
        }
    },
    dispose() {
      a.mesh.dispose();
      g.mesh.dispose();
      (g.mesh.material as THREE.Material).dispose();
    },
  };
}
