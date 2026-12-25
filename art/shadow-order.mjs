// Sorts the triangles of Bolt's skin by how much they add to his outline. The shadow pass draws only the first ones
// (CAST_TRIS in src/actors/bolt.ts), so what it leaves out must not show: sorted by size alone, his hips were missing
// and his shadow came apart. Run it after every export of bolt.glb. It changes only the index buffer.
// Usage: node art/shadow-order.mjs [file.glb]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = process.argv[2] ?? fileURLToPath(new URL('../src/assets/models/bolt.glb', import.meta.url));
const glb = readFileSync(file), jsonLen = glb.readUInt32LE(12), doc = JSON.parse(glb.toString('utf8', 20, 20 + jsonLen)), bin = 28 + jsonLen;
const node = doc.nodes.find((n) => n.name === 'Bolt_Skin'), prim = doc.meshes[node.mesh].primitives[0];
const start = (a) => bin + (doc.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
const pa = doc.accessors[prim.attributes.POSITION], ia = doc.accessors[prim.indices];
if (pa.componentType !== 5122 || ia.componentType !== 5123) throw new Error('expected 16-bit positions and indices');
const stride = doc.bufferViews[pa.bufferView].byteStride ?? 6;
const pos = Array.from({ length: pa.count }, (_, i) => [0, 2, 4].map((o) => glb.readInt16LE(start(pa) + i * stride + o)));
const idx = Array.from({ length: ia.count }, (_, i) => glb.readUInt16LE(start(ia) + i * 2)), tris = idx.length / 3;

// connected parts (vertices at the same place are one), in the order of the file
const up = new Map(), key = (i) => pos[i].join();
const find = (k) => { while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; };
const keys = idx.map(key);
for (const k of keys) up.set(k, k);
for (let t = 0; t < tris; t++) for (const o of [1, 2]) up.set(find(keys[t * 3 + o]), find(keys[t * 3]));
const byRoot = new Map();
for (let t = 0; t < tris; t++) {
  const r = find(keys[t * 3]);
  if (!byRoot.has(r)) byRoot.set(r, []);
  byRoot.get(r).push(t);
}
const parts = [...byRoot.values()];

// each part's outline from all round, for a low and a high sun
const N = 220, views = [];
for (const el of [0.12, 0.6]) for (let a = 0; a < 8; a++) views.push([(a * Math.PI) / 4 + 0.2, el]);
const span = Math.max(...pos.map((p) => Math.hypot(...p))) * 2.1;
const project = (p, [a, e]) => {
  const x = p[0] * Math.cos(a) - p[2] * Math.sin(a), z = p[0] * Math.sin(a) + p[2] * Math.cos(a);
  return [(x / span + 0.5) * N, ((p[1] * Math.cos(e) - z * Math.sin(e)) / span + 0.5) * N];
};
const covers = (part) => {
  const hit = new Set();
  views.forEach((v, n) => {
    for (const t of part) {
      const [a, b, c] = [0, 1, 2].map((o) => project(pos[idx[t * 3 + o]], v));
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (!area) continue;
      const side = (p, q, x, y) => ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / area;
      for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++) {
        for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) {
          if (side(a, b, x + 0.5, y + 0.5) >= 0 && side(b, c, x + 0.5, y + 0.5) >= 0 && side(c, a, x + 0.5, y + 0.5) >= 0) hit.add((n * N + y) * N + x);
        }
      }
    }
  });
  return hit;
};
const seen = parts.map(covers), whole = new Set(seen.flatMap((s) => [...s]));

// always take the part that adds most outline for its triangles
const order = [], left = new Set(parts.keys()), have = new Set(), report = [];
let n = 0;
while (left.size) {
  let best = -1, most = 0;
  for (const i of left) {
    let gain = 0;
    for (const p of seen[i]) if (!have.has(p)) gain++;
    const score = gain / (parts[i].length + 20);
    if (score > most) [best, most] = [i, score];
  }
  if (best < 0) break;
  left.delete(best);
  order.push(best);
  for (const p of seen[best]) have.add(p);
  n += parts[best].length;
  report.push([n, 1 - have.size / whole.size]);
}
const sorted = [...order, ...left].flatMap((i) => parts[i]);
const same = (list) => list.map((t) => idx.slice(t * 3, t * 3 + 3).join()).sort().join(';');
if (same(sorted) !== same([...Array(tris).keys()])) throw new Error('triangles were lost');
sorted.forEach((t, i) => [0, 1, 2].forEach((o) => glb.writeUInt16LE(idx[t * 3 + o], start(ia) + (i * 3 + o) * 2)));
writeFileSync(file, glb);
for (const cut of [6000, 8000, 10000, 12000]) {
  const last = report.filter(([c]) => c <= cut).pop();
  if (last) console.log(`${cut} triangles: ${(last[1] * 100).toFixed(1)} % of the outline is missing`);
}
