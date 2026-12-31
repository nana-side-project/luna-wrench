// The drawn landscape against the gameplay ground: the grid under Bolt follows heightAt, no level shows a crack, the
// distant rim never rises into Earth or the dawn sun, and the remodelled rocks keep the approved silhouettes.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MOUND, RABBIT_BANKS, RABBIT_COLLIDERS, WALL_BANKS, WALL_COLLIDERS, bankMatrix, type Bank } from '../../src/world/banks';
import { SHADOW_TIP, clutter, seat } from '../../src/world/clutter';
import { P4, RABBIT, RILLES, T2, VIEW, WALL_C, WALL_HALF } from '../../src/world/layout';
import { heightAt } from '../../src/world/terrain';
import { ClipField, LEVELS, N, PLAIN_EDGE, WALK_EDGE, cellOf, drawnHeight, levelTriangles, rimHeight, rimHorizon, seenHeight, settleRim, visibleArc } from '../../src/world/terrain/mesh-clip';
import marksUrl from '../../src/assets/models/landmarks.glb?url&inline';
import rimUrl from '../../src/assets/models/rim.glb?url&inline';
import { prototypeShapes } from '../../tools/prototype-shapes';

const rad = Math.PI / 180;

/** World triangles (9 numbers each) of a node of a .glb with quantised or plain positions. */
function glb(url: string, name: string): Float64Array {
  const raw = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)), b = new DataView(raw.buffer), n = b.getUint32(12, true);
  const j = JSON.parse(new TextDecoder().decode(raw.subarray(20, 20 + n))), bin = 28 + n;
  const nd = j.nodes.find((q: { name: string }) => q.name === name), pr = j.meshes[nd.mesh].primitives[0];
  const at = (i: number, k: number): number => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], c = a.type === 'SCALAR' ? 1 : 3, s = a.componentType === 5126 || a.componentType === 5125 ? 4 : 2;
    const o = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + Math.floor(k / c) * (v.byteStride ?? c * s) + (k % c) * s;
    return a.componentType === 5126 ? b.getFloat32(o, true) : a.componentType === 5125 ? b.getUint32(o, true) : a.componentType === 5123 ? b.getUint16(o, true) : b.getInt16(o, true) / 32767;
  };
  const count = j.accessors[pr.indices].count, t = nd.translation ?? [0, 0, 0], s = nd.scale ?? [1, 1, 1], out = new Float64Array(count * 3);
  for (let i = 0; i < count; i++) {
    const v = at(pr.indices, i);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = at(pr.attributes.POSITION, v * 3 + c) * s[c] + t[c];
  }
  return out;
}

/** Vertices (metres) of a node in the file's own order. */
function glbVertices(url: string, name: string): Float32Array {
  const raw = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)), b = new DataView(raw.buffer), n = b.getUint32(12, true);
  const j = JSON.parse(new TextDecoder().decode(raw.subarray(20, 20 + n))), nd = j.nodes.find((q: { name: string }) => q.name === name);
  const a = j.accessors[j.meshes[nd.mesh].primitives[0].attributes.POSITION], v = j.bufferViews[a.bufferView], s = a.componentType === 5126 ? 4 : 2;
  const t = nd.translation ?? [0, 0, 0], k = nd.scale ?? [1, 1, 1], out = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++)
    for (let c = 0; c < 3; c++) {
      const o = 28 + n + (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + i * (v.byteStride ?? 3 * s) + c * s;
      out[i * 3 + c] = (s === 4 ? b.getFloat32(o, true) : b.getInt16(o, true) / 32767) * k[c] + t[c];
    }
  return out;
}

/** Does the ray hit any triangle? */
function hit(t: ArrayLike<number>, o: number[], d: number[]): boolean {
  for (let i = 0; i < t.length; i += 9) {
    const ax = t[i], ay = t[i + 1], az = t[i + 2], e1x = t[i + 3] - ax, e1y = t[i + 4] - ay, e1z = t[i + 5] - az, e2x = t[i + 6] - ax, e2y = t[i + 7] - ay, e2z = t[i + 8] - az;
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v >= 0 && u + v <= 1 && (e2x * qx + e2y * qy + e2z * qz) / det > 0) return true;
  }
  return false;
}
const proto = (prefix: string): number[] => prototypeShapes().filter((s) => s.name.startsWith(prefix)).flatMap((s) => s.tris);

describe('the plain', () => {
  const spots = [[0, 0], [-9, 2.5], [-62.2, -8], [50.2, -13.5], [100, 60], [-70, -90], [RILLES[0].x, RILLES[0].z], [RILLES[1].x + 3, RILLES[1].z - 2]];
  it('stands within 2 cm of heightAt under Bolt, also on the edge of a rille and while he moves', () => {
    const f = new ClipField(drawnHeight(heightAt));
    let worst = 0;
    for (const [x0, z0] of spots)
      for (let s = 0; s < 6; s++) {
        const x = x0 + s * 1.37, z = z0 + s * 0.83;
        f.moveTo(x, z);
        for (let a = 0; a < 40; a++) {
          const r = 0.9 * Math.sqrt(a / 40), px = x + Math.cos(a * 2.4) * r, pz = z + Math.sin(a * 2.4) * r;
          worst = Math.max(worst, Math.abs(f.surface(px, pz) - heightAt(px, pz)));
        }
      }
    expect(worst).toBeLessThan(0.02);
  });
  it('updated strip by strip holds the same heights as built afresh', () => {
    const a = new ClipField(heightAt), b = new ClipField(heightAt);
    for (let i = 0; i <= 30; i++) a.moveTo(-20 + i * 0.9, 10 - i * 1.3);
    b.moveTo(-20 + 27, 10 - 39);
    for (let L = 0; L < LEVELS; L++)
      for (let k = -N / 2; k <= N / 2; k += 3)
        for (let i = -N / 2; i <= N / 2; i++) expect(a.vertexHeight(L, a.centre[L * 2] + i, a.centre[L * 2 + 1] + k)).toBe(b.vertexHeight(L, b.centre[L * 2] + i, b.centre[L * 2 + 1] + k));
  });
  it('has no cracks: the outer edge of each level lies on the next one', () => {
    const f = new ClipField(heightAt);
    for (const [x, z] of [[3.3, -7.1], [-61, -9.7]]) {
      f.moveTo(x, z);
      for (let L = 0; L < LEVELS - 1; L++)
        for (let q = -N / 2; q <= N / 2; q++)
          for (const [i, k] of [[q, -N / 2], [q, N / 2], [-N / 2, q], [N / 2, q]]) {
            const gi = f.centre[L * 2] + i, gk = f.centre[L * 2 + 1] + k, c = cellOf(L);
            if (Math.hypot(gi * c, gk * c) > PLAIN_EDGE - 9) continue; // under the rim landscape
            expect(Math.abs(f.vertexHeight(L, gi, gk) - f.surface(gi * c, gk * c, L + 1))).toBeLessThan(1e-3);
          }
    }
  });
  it('is drawn exactly as heightAt says wherever Bolt can go', () => {
    const h = drawnHeight(heightAt);
    for (let i = 0; i < 400; i++) {
      const r = WALK_EDGE * Math.sqrt(i / 400), x = r * Math.cos(i * 2.4), z = r * Math.sin(i * 2.4);
      expect(h(x, z)).toBe(heightAt(x, z));
    }
  });
  it('stays inside its triangle budget', () => {
    let near = 0, far = 0;
    for (let L = 0; L < LEVELS - 1; L++) L < 4 ? (near += levelTriangles(L).length / 6) : (far += levelTriangles(L).length / 6);
    const rim = glb(rimUrl, 'Rim').length / 9;
    // the last level is drawn only while the south is open, whose own budget is e2e ch2-land.mjs; a camera sees at most half of the compass in ordinary play
    expect(near + far / 2 + rim / 2).toBeLessThan(75_000);
    expect(near + far + rim).toBeLessThan(112_000);
  });
  it('draws the shortest arc that holds every visible sector', () => {
    const out = { start: 0, count: 0 };
    visibleArc(Uint8Array.from([1, 1, 0, 0, 0, 0, 1, 1]), out);
    expect(out).toEqual({ start: 6, count: 4 });
    visibleArc(Uint8Array.from([0, 0, 0, 0]), out);
    expect(out.count).toBe(0);
    visibleArc(new Uint8Array(6).fill(1), out);
    expect(out.count).toBe(6);
  });
});

describe('the rim landscape', () => {
  const t = glb(rimUrl, 'Rim');
  settleRim(t, drawnHeight(heightAt));
  /** Highest elevation (deg) of the rim within +-half deg of a bearing, seen from 1.2 m above x, z. */
  const skyline = (x: number, z: number, az: number, half: number): number => {
    const y = heightAt(x, z) + 1.2, fx = Math.sin(az * rad), fz = -Math.cos(az * rad), k = Math.tan(half * rad);
    let top = -90;
    for (let i = 0; i < t.length; i += 3) {
      const dx = t[i] - x, dz = t[i + 2] - z, along = dx * fx + dz * fz;
      if (along <= 0 || Math.abs(dx * fz - dz * fx) > along * k) continue;
      top = Math.max(top, Math.atan2(t[i + 1] - y, Math.hypot(dx, dz)) / rad);
    }
    return top;
  };
  /** The same for heightAt, the approved skyline. */
  const ground = (x: number, z: number, az: number, half: number): number => {
    const y = heightAt(x, z) + 1.2;
    let top = -90;
    for (let a = -half; a <= half; a += half / 4)
      for (let r = 20; r < 420; r += 4) top = Math.max(top, Math.atan2(heightAt(x + r * Math.sin((az + a) * rad), z - r * Math.cos((az + a) * rad)) - y, r) / rad);
    return top;
  };
  const walk: [number, number][] = [];
  for (let x = -120; x <= 120; x += 30) for (let z = -120; z <= 120; z += 30) if (Math.hypot(x, z) <= 128) walk.push([x, z]);
  it('hides neither Earth nor the dawn sun where the approved ground did not', () => {
    for (const [x, z] of walk) {
      // Earth: bearing 15, centre 10 deg up, radius 3; the sun at dawn: bearing 90, 7 deg up
      expect(skyline(x, z, 15, 3), `Earth from ${x},${z}`).toBeLessThan(Math.max(7, ground(x, z, 15, 3) + 0.6));
      expect(skyline(x, z, 90, 1), `sun from ${x},${z}`).toBeLessThan(Math.max(6.2, ground(x, z, 90, 1) + 0.6));
    }
  });
  it('shades itself: the foot of the eastern wall lies in the dawn shadow, the plain-facing west does not', () => {
    // a ring wall 30 m high at 200 m: 12 columns, 5 rings
    const p: number[] = [], R = [140, 180, 200, 220, 600];
    for (const h of [0, 1]) for (let c = 0; c <= 6; c++) for (const [k, r] of R.entries()) p.push(r * Math.sin((h + c / 6) * Math.PI), k === 2 ? 30 : 0, -r * Math.cos((h + c / 6) * Math.PI));
    const out = rimHorizon(p), at = (col: number, ring: number, dir: number): number => (out[(col * 5 + ring) * 4 + dir] / 255) * 1.5;
    expect(at(3, 1, 0)).toBeGreaterThan(0.8); // due east, just inside the wall, looking east
    expect(at(3, 1, 2)).toBe(0); // looking west, over the plain
    expect(at(7 + 3, 1, 2)).toBeGreaterThan(0.8); // due west, looking west
    expect(at(3, 3, 0)).toBe(0); // outside it
  });
  it('no stone hangs in the air out there, wherever Bolt looks from', () => {
    const grid = new ClipField(drawnHeight(heightAt)), rim = glbVertices(rimUrl, 'Rim');
    settleRim(rim, drawnHeight(heightAt));
    const top = rimHeight(rim), ground = seenHeight(heightAt, top);
    let n = 0;
    for (const [bx, bz] of [[0, 0], [20, -70], [-10, 95], [-62, -8], [60, 40]]) {
      grid.moveTo(bx, bz);
      for (let i = 0; i < 900; i++) {
        // the reach of the approved scatter in props.ts, all round
        const r = 131 + (46 * i) / 900, x = r * Math.cos(i * 2.4), z = r * Math.sin(i * 2.4), s = 0.08 + (i % 10) * 0.09, y = seat(ground, x, z);
        if (y === null) continue;
        n++;
        // its centre lies 0.22 s below y, its lowest point at least 0.35 s further down
        expect(y - 0.57 * s, `${x.toFixed(1)},${z.toFixed(1)} from ${bx},${bz}`).toBeLessThan(Math.max(grid.surface(x, z), r > 140 ? top(x, z) : -99) + 0.05);
      }
    }
    expect(n).toBeGreaterThan(1500);
  });
  it('starts below the plain, so that no edge floats', () => {
    let n = 0;
    const h = drawnHeight(heightAt);
    for (let i = 0; i < t.length; i += 3) {
      const r = Math.hypot(t[i], t[i + 2]);
      if (r > 140.4) continue;
      expect(t[i + 1]).toBeLessThan(h(t[i], t[i + 2]) - 0.5);
      n++;
    }
    expect(n).toBeGreaterThan(100);
  });
});

describe('the landmarks', () => {
  /** Share of a side view (rays along -z of the landmark's frame) where old and new shape differ. */
  const differ = (a: ArrayLike<number>, b: ArrayLike<number>, x0: number, x1: number, y1: number, step: number): number => {
    let both = 0, odd = 0;
    for (let x = x0; x <= x1; x += step)
      for (let y = 0.1; y <= y1; y += step) {
        const p = hit(a, [x, y, 20], [0, 0, -1]), q = hit(b, [x, y, 20], [0, 0, -1]);
        if (p || q) both++;
        if (p !== q) odd++;
      }
    return odd / both;
  };
  const rabbit = glb(marksUrl, 'Rabbit'), wall = glb(marksUrl, 'Wall');
  it('the rabbit rock keeps its silhouette and the tip of its ear', () => {
    expect(differ(proto('rabbit.'), rabbit, -9, 8.2, 14.2, 0.24)).toBeLessThan(0.08);
    let top = -9, at = 0;
    for (let i = 0; i < rabbit.length; i += 3) if (rabbit[i + 1] > top) [top, at] = [rabbit[i + 1], rabbit[i]];
    expect(Math.abs(top - 13.9)).toBeLessThan(0.15);
    expect(Math.abs(at + 5.6)).toBeLessThan(0.6);
  });
  it('the wall rock hides Earth exactly where it did', () => {
    const old = proto('wall.'), d = [0, Math.sin(10 * rad), -Math.cos(10 * rad)];
    let n = 0, odd = 0;
    for (let u = -WALL_HALF - 2; u <= WALL_HALF + 2; u += 0.5)
      for (let v = 3; v <= 40; v += 1.5) {
        const a = hit(old, [u, 1.2, v], d), b = hit(wall, [u, 1.2, v], d);
        n++;
        if (a !== b) odd++;
        // well inside the strip Earth is always covered (p4-words.ts earthHidden)
        if (Math.abs(u) < WALL_HALF - 0.8 && v < 32) expect(b || !a, `${u},${v}`).toBe(true);
      }
    expect(odd / n).toBeLessThan(0.03);
  });
  it('the ridge stones stay knee-high', () => {
    for (let k = 0; k < 5; k++) {
      const s = glb(marksUrl, `Ridge_${k}`), p = proto(`ridge.${k}`);
      const top = (q: ArrayLike<number>): number => Array.from(q).reduce((m, y, i) => (i % 3 === 1 ? Math.max(m, y) : m), -9);
      expect(Math.abs(top(s) - top(p))).toBeLessThan(0.12);
    }
  });
});

describe('what lies round the landmarks', () => {
  const BODY = 0.55; // MOVE.bodyRadius
  type Disc = { x: number; z: number; r: number };
  const turned = (p: { x: number; z: number }, u: number, r: number): Disc => ({ x: p.x + u * Math.cos(15 * rad), z: p.z + u * Math.sin(15 * rad), r });
  /** Most a set of banks rises above the soil where Bolt can stand, m. */
  const deepest = (banks: Bank[], discs: Disc[]): number => {
    const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    let worst = 0;
    for (const k of banks) {
      const m = bankMatrix(k), p: number[] = [];
      for (let i = 0; i < MOUND.pos.length; i += 3) v.fromArray(MOUND.pos, i).applyMatrix4(m).toArray(p, i);
      for (let i = 0; i < MOUND.idx.length; i += 3) {
        a.fromArray(p, MOUND.idx[i] * 3);
        b.fromArray(p, MOUND.idx[i + 1] * 3);
        c.fromArray(p, MOUND.idx[i + 2] * 3);
        for (let s = 0; s <= 6; s++)
          for (let t = 0; s + t <= 6; t++) {
            v.copy(a).multiplyScalar(1 - (s + t) / 6).addScaledVector(b, s / 6).addScaledVector(c, t / 6);
            if (discs.every((d) => Math.hypot(v.x - d.x, v.z - d.z) > d.r + BODY)) worst = Math.max(worst, v.y - heightAt(v.x, v.z));
          }
      }
    }
    return worst;
  };
  it('Bolt never wades in the banks: they run out where the colliders keep him', () => {
    expect(deepest(RABBIT_BANKS, RABBIT_COLLIDERS.map((k) => turned(RABBIT, k.x, k.r)))).toBeLessThan(0.05);
    const wall: Disc[] = [];
    for (let u: number = WALL_COLLIDERS.from; u <= WALL_COLLIDERS.to; u += WALL_COLLIDERS.step) wall.push(turned(WALL_C, u, WALL_COLLIDERS.r));
    expect(deepest(WALL_BANKS, wall)).toBeLessThan(0.05);
  });
  it('the scattered small stones leave the answers free and stay below his knees', () => {
    const list = clutter([]);
    expect(list.length).toBeGreaterThan(500);
    for (const p of [VIEW, T2, P4, SHADOW_TIP]) expect(Math.min(...list.map((q) => Math.hypot(q.x - p.x, q.z - p.z)))).toBeGreaterThan(2.5);
    // larger ones only where a collider keeps him away
    for (const q of list) if (q.s > 0.31) expect(Math.min(Math.hypot(q.x - RABBIT.x, q.z - RABBIT.z) - 6, Math.hypot(q.x - WALL_C.x, q.z - WALL_C.z) - 10)).toBeLessThan(0);
  });
});
