// One draw call for everything opaque in the set, one for everything that glows. Copy this into the game.
//   const set = batchSet(gltf.scene, scene);  ...move, show and hide the NODES as usual...  set.sync() once per frame before rendering.
// The nodes stay the interface: their own meshes are switched off by layer, the batches copy world matrix and effective visibility from them.
import * as THREE from 'three';
export function batchSet(root, parent, glowNames = []) {
  root.updateMatrixWorld(true);
  const solid = [], glow = [];
  root.traverse((o) => { if (!o.isMesh || o.isSkinnedMesh) return; if (o.material.name === 'Workshop') solid.push(o); else if (glowNames.includes(o.parent.name)) glow.push(o); });
  const only = (g) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', g.attributes.position); q.setIndex(g.index); return q; };   // light needs no normals and no texture
  const make = (list, mat, bare) => {
    let nv = 0, ni = 0; for (const m of list) { nv += m.geometry.attributes.position.count; ni += m.geometry.index.count; }
    const b = new THREE.BatchedMesh(list.length, nv, ni, mat); b.frustumCulled = false; b.sortObjects = false;
    b.items = list.map((m) => { const i = b.addInstance(b.addGeometry(bare ? only(m.geometry) : m.geometry)); m.layers.disableAll(); return { m, i }; }); parent.add(b); return b; };
  const a = make(solid, solid[0].material); a.castShadow = a.receiveShadow = true;
  const g = glow.length ? make(glow, new THREE.MeshBasicMaterial({ name: 'Glow' }), true) : null;
  if (g) for (const { i } of g.items) g.setColorAt(i, new THREE.Color(0, 0, 0));
  const seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  return { solid: a, glow: g,
    color(name, c) { for (const { m, i } of g.items) if (m.parent.name === name) g.setColorAt(i, c); },
    sync() { for (const b of [a, g]) if (b) for (const { m, i } of b.items) { const v = seen(m); if (v !== b.getVisibleAt(i)) b.setVisibleAt(i, v); if (v) { m.updateWorldMatrix(true, false); b.setMatrixAt(i, m.matrixWorld); } } } };
}
