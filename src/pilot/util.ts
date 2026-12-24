import * as THREE from 'three';

/** Deterministic hash of a number to 0..1. */
export const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Small seeded generator (mulberry32), so every run and every screenshot matches. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function need(root: THREE.Object3D, name: string): THREE.Object3D {
  const o = root.getObjectByName(name);
  if (!o) throw new Error(`pilot: node "${name}" is missing`);
  return o;
}

/** Height of a terrain mesh at (x, z), from its triangles sorted once into a grid: a raycast per query would test every triangle. */
export function heightLookup(mesh: THREE.Mesh, cell = 2): (x: number, z: number) => number {
  mesh.updateWorldMatrix(true, false);
  const pos = mesh.geometry.getAttribute('position'), index = mesh.geometry.index!, v = new THREE.Vector3();
  const p = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).toArray(p, i * 3);
  const box = new THREE.Box3().setFromArray(p), nx = Math.ceil((box.max.x - box.min.x) / cell) + 1, nz = Math.ceil((box.max.z - box.min.z) / cell) + 1;
  const col = (x: number): number => Math.floor((x - box.min.x) / cell), row = (z: number): number => Math.floor((z - box.min.z) / cell);
  const bins: (number[] | undefined)[] = new Array(nx * nz);
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t) * 3, b = index.getX(t + 1) * 3, c = index.getX(t + 2) * 3;
    const x1 = col(Math.max(p[a]!, p[b]!, p[c]!)), z1 = row(Math.max(p[a + 2]!, p[b + 2]!, p[c + 2]!));
    for (let z = row(Math.min(p[a + 2]!, p[b + 2]!, p[c + 2]!)); z <= z1; z++) {
      for (let x = col(Math.min(p[a]!, p[b]!, p[c]!)); x <= x1; x++) (bins[z * nx + x] ??= []).push(a, b, c);
    }
  }
  return (x, z) => {
    const cx = col(x), cz = row(z), bin = cx >= 0 && cx < nx && cz >= 0 ? bins[cz * nx + cx] : undefined;
    let top = -Infinity;
    for (let i = 0; bin && i < bin.length; i += 3) {
      const a = bin[i]!, b = bin[i + 1]!, c = bin[i + 2]!;
      const ux = p[b]! - p[a]!, uz = p[b + 2]! - p[a + 2]!, wx = p[c]! - p[a]!, wz = p[c + 2]! - p[a + 2]!, det = ux * wz - uz * wx;
      if (!det) continue;
      const dx = x - p[a]!, dz = z - p[a + 2]!, k = (dx * wz - dz * wx) / det, l = (ux * dz - uz * dx) / det;
      if (k >= -1e-5 && l >= -1e-5 && k + l <= 1.00001) top = Math.max(top, p[a + 1]! + k * (p[b + 1]! - p[a + 1]!) + l * (p[c + 1]! - p[a + 1]!));
    }
    return top === -Infinity ? 0 : top;
  };
}
