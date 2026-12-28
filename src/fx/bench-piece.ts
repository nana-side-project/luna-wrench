// What lies on the workbench while he makes the first of a tool, in its own size: a hot lump that comes to its shape blow by blow
// (config/craft.ts says when). Its parts are those the tool is made of on him, so that nothing changes when it hops into its place.
import * as THREE from 'three';
import type { Craft, P3 } from '../config/craft';
import { TOOLS, type ToolId } from '../config/tools';
import { merge } from '../core/hardware';
import { coils, sling } from '../actors/bolt-gear';
import { basketParts } from '../actors/bolt-load';
import { HITCH, rakeParts } from '../actors/bolt-rake';
import { layPiece } from '../world/bench';
import { grown, heat, type Growth } from './craft-score';

interface Part extends Growth {
  g: THREE.BufferGeometry;
}
const each = (g: readonly THREE.BufferGeometry[], how: Growth): Part => ({ g: merge(g), ...how });
const PARTS: Partial<Record<ToolId, () => Part[]>> = {
  width: () => {
    const p = rakeParts(1, TOOLS.width.levels[0]!.v, 1, 0), y = 0.21;
    return [
      each(p.bar.slice(0, 1), { from: 1, to: 2, there: true, pivot: [0, y, 0], scale: [0.3, 2.1, 1.1] }),
      ...p.teeth.map((t, i) => each(t, { from: 3 + p.teeth.length - 1 - i, pivot: [(i - 1.5) * 0.21, y - 0.03, 0], scale: [1.5, 0.1, 1.5] })),
      each([...p.bar.slice(1), ...p.ends, ...p.more], { from: 7, pivot: [0, y, 0], scale: [1.15, 1.3, 1.3] }),
    ];
  },
  basket: () => {
    // the sheet lies flat, its four sides still down; `n` is the wall's place in the list of the tray's parts, lamps' board last
    const p = basketParts(), up = Math.PI / 2, [out, inner, right, left, floor, ...more] = p as [THREE.BufferGeometry, ...THREE.BufferGeometry[]];
    return [
      each([floor!], { from: 1, there: true, pivot: [0, 0, -0.15], scale: [1, 1, 1] }),
      each([out], { from: 1, there: true, pivot: [0, 0.01, -0.24], turn: [-up, 0, 0] }),
      each([right!], { from: 2, there: true, pivot: [-0.25, 0.01, -0.12], turn: [0, 0, up] }),
      each([left!], { from: 3, there: true, pivot: [0.25, 0.01, -0.12], turn: [0, 0, -up] }),
      each([inner!], { from: 4, there: true, pivot: [0, 0.01, 0], turn: [up, 0, 0] }),
      each(more, { from: 5, pivot: [0, 0.17, -0.15], scale: [1.25, 1.2, 1.35] }),
    ];
  },
  throw: () => {
    const [cuff, a, b, ...more] = sling(1) as [THREE.BufferGeometry, ...THREE.BufferGeometry[]], y = -0.22;
    return [
      each([cuff], { from: 1, to: 2, there: true, pivot: [0, y, 0], scale: [1.7, 0.7, 0.25] }),
      each([b!], { from: 3, pivot: [0, y, 0], scale: [1.5, 1, 1.5] }),
      each([a!], { from: 4, pivot: [0, y, 0], scale: [1.5, 1, 1.5] }),
      each(more, { from: 5, pivot: [0, y, -0.14], scale: [1.8, 1.8, 1.8] }),
    ];
  },
  pull: () => {
    // core, clamp and three turns of copper, first on the one side and then on the other
    const g = coils(1), y = HITCH.y + 0.16, z = HITCH.z + 0.1, side = (s: number): THREE.BufferGeometry[] => g.slice(s * 5, s * 5 + 5), wide: P3 = [1.7, 1.7, 1];
    return [0, 1].flatMap((s) => {
      const [core, clamp, a, b, c] = side(s) as [THREE.BufferGeometry, ...THREE.BufferGeometry[]], pivot: P3 = [s ? 0.33 : -0.33, y, z];
      return [each([core], { from: 1 + s, there: true, pivot, scale: [1.5, 1.5, 0.6] }), each([a!], { from: 1 + s, pivot, scale: wide }), each([b!], { from: 3 + s, pivot, scale: wide }), each([c!, clamp!], { from: 5, pivot, scale: wide })];
    });
  },
};
export const hasPiece = (id: ToolId): boolean => !!PARTS[id];

const now = { mesh: null as ReturnType<typeof layPiece> | null, parts: [] as (Part & { a: number; b: number })[], p: new Float32Array(0), n: new Float32Array(0), said: '' };
export function takePiece(id: ToolId): ReturnType<typeof layPiece> {
  let n = 0;
  now.parts = PARTS[id]!().map((o) => ({ ...o, a: n, b: (n += o.g.getAttribute('position').count) }));
  const g = merge(now.parts.map((o) => o.g));
  now.p = g.getAttribute('position').array.slice() as Float32Array<ArrayBuffer>;
  now.n = g.getAttribute('normal').array.slice() as Float32Array<ArrayBuffer>;
  now.said = '';
  return (now.mesh = layPiece(g));
}
const v = new THREE.Vector3(), c = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), at0: P3 = [0, 0, 0], ONE: P3 = [1, 1, 1];
/** Its shape at second t. size: 0..1, as it comes together out of the grains. */
export function shapePiece(craft: Craft, at: readonly number[], t: number, size: number): void {
  const m = now.mesh!, ks = now.parts.map((o) => grown(craft, at, o, t)), said = ks.map((k) => k.toFixed(3)).join(), h = heat(craft, at, t);
  m.material.emissive.setRGB(2.3 * h, 0.62 * h, 0.09 * h);
  m.scale.setScalar(Math.max(0.01, size));
  if (said === now.said) return;
  now.said = said;
  const P = m.geometry.getAttribute('position') as THREE.BufferAttribute, N = m.geometry.getAttribute('normal') as THREE.BufferAttribute;
  now.parts.forEach((o, i) => {
    const k = Math.max(0, ks[i]!), out = ks[i]! < 0 ? 0 : 1, [rx, ry, rz] = o.turn ?? at0, S = o.scale ?? ONE;
    c.fromArray(o.pivot ?? at0);
    q.setFromEuler(e.set(rx * (1 - k), ry * (1 - k), rz * (1 - k)));
    s.set(S[0] + (1 - S[0]) * k, S[1] + (1 - S[1]) * k, S[2] + (1 - S[2]) * k).multiplyScalar(out);
    for (let j = o.a; j < o.b; j++) {
      v.fromArray(now.p, j * 3).sub(c).multiply(s).applyQuaternion(q).add(c);
      P.setXYZ(j, v.x, v.y, v.z);
      v.fromArray(now.n, j * 3).applyQuaternion(q);
      N.setXYZ(j, v.x, v.y, v.z);
    }
  });
  P.needsUpdate = N.needsUpdate = true;
}
export function dropPiece(): void {
  if (now.mesh) now.mesh.visible = false;
  now.mesh = null;
}
