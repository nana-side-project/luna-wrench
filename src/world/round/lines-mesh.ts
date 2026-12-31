// The strokes of a drawing (drawing.ts) as one mesh of flat strips on the round wall, core and glow in the same strip, and its soft lights
// as a second one: two draw calls, and nothing is built again while it lives; every change is a number in shade.ts.
import * as THREE from 'three';
import type { Glow, Stroke, UV } from './drawing';
import { glowMaterial, linesMaterial } from './shade';

/** The strip is this much wider than its core: the glow lies in it. */
const WIDE = 5.2, STEP = 0.09;

/** Points at most STEP apart, so that a line follows the wall and what bends bends softly. */
function fine(p: readonly UV[]): UV[] {
  const o: UV[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b] = p[i]!, [c, d] = p[i + 1]!, n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / STEP));
    for (let j = 0; j < n; j++) o.push([a + ((c - a) * j) / n, b + ((d - b) * j) / n]);
  }
  o.push(p[p.length - 1]!);
  return o;
}
const mesh = (at: number[], how: number[], ix: number[], m: THREE.Material): THREE.Mesh => {
  const g = new THREE.BufferGeometry();
  // three asks for a position; where each point stands is worked out from its place on the wall
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((at.length / 2) * 3), 3));
  g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2));
  g.setAttribute('how', new THREE.Float32BufferAttribute(how, 4));
  g.setIndex(ix);
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  return o;
};

export function linesMesh(strokes: readonly Stroke[]): THREE.Mesh {
  const at: number[] = [], how: number[] = [], ix: number[] = [];
  for (const s of strokes) {
    const closed = s.pts.length > 3 && Math.hypot(s.pts[0]![0] - s.pts[s.pts.length - 1]![0], s.pts[0]![1] - s.pts[s.pts.length - 1]![1]) < 1e-6;
    const p = fine(s.pts), n = p.length, w = s.r * WIDE, start = at.length / 2;
    const dir = (i: number): UV => {
      const a = p[i]!, b = p[i + 1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    };
    for (let i = 0; i < n; i++) {
      const a = i > 0 ? dir(i - 1) : closed ? dir(n - 2) : dir(0), b = i < n - 1 ? dir(i) : closed ? dir(0) : dir(n - 2);
      // the corner of two strips: along the middle of both, longer where they meet sharply
      let mx = -a[1] - b[1], my = a[0] + b[0];
      const l = Math.hypot(mx, my) || 1;
      mx /= l;
      my /= l;
      const k = 1 / Math.max(0.55, mx * -b[1] + my * b[0]), go = s.bend ? Math.max(1e-3, s.bend(p[i]![0], p[i]![1])) : s.cut ? 1e-3 : 0;
      for (const side of [1, -1]) {
        at.push(p[i]![0] + mx * w * k * side, p[i]![1] + my * w * k * side);
        // a negative last number would be read as well: what does not bend but can be missing goes with it by a hair
        how.push(side, s.k, s.part, s.cut ? go : 0);
      }
      if (i) { const q = start + 2 * i; ix.push(q - 2, q - 1, q, q, q - 1, q + 1); }
    }
  }
  const o = mesh(at, how, ix, linesMaterial());
  o.receiveShadow = true;
  o.renderOrder = 2;
  return o;
}
export function glowMesh(glows: readonly Glow[]): THREE.Mesh {
  const at: number[] = [], how: number[] = [], ix: number[] = [];
  for (const g of glows) {
    const n = at.length / 2;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      at.push(g.u + x * g.r * (g.k > 1 ? 1.25 : 1), g.v + y * g.r * (g.k > 1 ? 0.7 : 1));
      how.push(x, y, g.part, g.k);
    }
    ix.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const o = mesh(at, how, ix, glowMaterial());
  o.renderOrder = 1;
  return o;
}
