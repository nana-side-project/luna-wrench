// The large-scale normal of a rock: what the surface faces when its ledges and blocks are smoothed over. From a distance it
// decides which side of a landmark is in the sun, so that no single edge glints on the shaded side (mesh-material.ts).
import * as THREE from 'three';

/** Adds the attribute `aBroad`: at each vertex the area-weighted mean normal of the triangles within `radius` metres. */
export function addBroadNormals(g: THREE.BufferGeometry, radius: number): void {
  const pos = g.getAttribute('position'), idx = g.index!, n = idx.count / 3, mid = new Float32Array(n * 3), nor = new Float32Array(n * 3), out = new Float32Array(pos.count * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < n; t++) {
    a.fromBufferAttribute(pos, idx.getX(t * 3));
    b.fromBufferAttribute(pos, idx.getX(t * 3 + 1));
    c.fromBufferAttribute(pos, idx.getX(t * 3 + 2));
    for (let k = 0; k < 3; k++) mid[t * 3 + k] = (a.getComponent(k) + b.getComponent(k) + c.getComponent(k)) / 3;
    b.sub(a).cross(c.sub(a)).toArray(nor, t * 3);
  }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    c.set(0, 0, 0);
    for (let t = 0; t < n * 3; t += 3) {
      const w = 1 - ((mid[t] - x) ** 2 + (mid[t + 1] - y) ** 2 + (mid[t + 2] - z) ** 2) / (radius * radius);
      if (w > 0) c.set(c.x + nor[t] * w, c.y + nor[t + 1] * w, c.z + nor[t + 2] * w);
    }
    c.normalize().toArray(out, i * 3);
  }
  g.setAttribute('aBroad', new THREE.BufferAttribute(out, 3));
}
