// chapter2.md 10 test 12 (third part): Bolt's trail written and read back is the same; every 2 m, int16
// decimetre deltas in base64 (~4 bytes a point); breaks survive; the たどる graph links points within 3 m.
import { describe, expect, it } from 'vitest';
import { breakTrail, buildTrailGraph, decodeTrail, encodeTrail, recordTrail, trailLength, trailPath, type Trail } from '../../src/game/trail';

const fresh = (): Trail => ({ pts: [], breaks: [] });

/** walk a wobbly path in small steps */
function walk(t: Trail, from: [number, number], to: [number, number], stepM = 0.05): void {
  const d = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.ceil(d / stepM);
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    recordTrail(from[0] + (to[0] - from[0]) * k + Math.sin(i * 0.37) * 0.3, from[1] + (to[1] - from[1]) * k, t);
  }
}

describe('recording', () => {
  it('adds a point every 2 m of travel', () => {
    const t = fresh();
    walk(t, [0, 0], [100, 0]);
    expect(trailLength(t)).toBeGreaterThan(45);
    expect(trailLength(t)).toBeLessThan(52);
    for (let i = 1; i < trailLength(t); i++) {
      const d = Math.hypot(t.pts[i * 2] - t.pts[i * 2 - 2], t.pts[i * 2 + 1] - t.pts[i * 2 - 1]);
      expect(d).toBeGreaterThanOrEqual(1.95);
      expect(d).toBeLessThan(2.3);
    }
  });

  it('a jump far beyond a stride (a teleport) starts a new run', () => {
    const t = fresh();
    walk(t, [0, 0], [10, 0]);
    const n = trailLength(t);
    recordTrail(300, 300, t);
    expect(t.breaks).toEqual([n]);
  });
});

describe('encode / decode', () => {
  it('round-trips exactly (to the decimetre), with breaks and long jumps, at about 4 bytes a point', () => {
    const t = fresh();
    walk(t, [0, 0], [-80, 35]);
    breakTrail(t);
    walk(t, [500, -1200], [520, -1180]);
    recordTrail(-3000, 3000, t); // > 3276.7 m away from the last point: needs an absolute restart
    walk(t, [-3000, 3000], [-2990, 3010]);
    const s = encodeTrail(t);
    const back = decodeTrail(s);
    expect(back.pts.length).toBe(t.pts.length);
    for (let i = 0; i < t.pts.length; i++) expect(back.pts[i]).toBeCloseTo(t.pts[i], 6);
    expect(back.breaks).toEqual(t.breaks);
    // twice through gives the same string
    expect(encodeTrail(back)).toBe(s);
    const bytes = (s.length * 3) / 4;
    expect(bytes / trailLength(t)).toBeLessThan(4.6);
  });

  it('an empty or garbage string gives an empty trail', () => {
    expect(decodeTrail('').pts).toEqual([]);
    expect(encodeTrail(fresh())).toBe('');
    expect(() => decodeTrail('!!!not base64')).not.toThrow();
  });

  it('a whole game of walking stays around 20 KB', () => {
    const t = fresh();
    let x = 0, z = 0;
    for (let leg = 0; leg < 60; leg++) {
      const nx = x + Math.cos(leg) * 160, nz = z + Math.sin(leg * 1.3) * 160;
      walk(t, [x, z], [nx, nz], 0.5);
      x = nx;
      z = nz;
    }
    expect(encodeTrail(t).length).toBeLessThan(30000);
  });
});

describe('the たどる graph', () => {
  it('links points within 3 m only, and finds a way back along the trail', () => {
    const t = fresh();
    walk(t, [0, 0], [40, 0]); // out along x
    walk(t, [40, 0], [40, 40]); // then north
    const g = buildTrailGraph(t, 3);
    for (let i = 0; i < g.adj.length; i++)
      for (const j of g.adj[i]) expect(Math.hypot(g.pts[i * 2] - g.pts[j * 2], g.pts[i * 2 + 1] - g.pts[j * 2 + 1])).toBeLessThanOrEqual(3);
    const path = trailPath(g, 40, 40, 0, 0);
    expect(path.length).toBeGreaterThan(30);
    const first = path[0], last = path[path.length - 1];
    expect(Math.hypot(g.pts[first * 2] - 40, g.pts[first * 2 + 1] - 40)).toBeLessThan(2.5);
    expect(Math.hypot(g.pts[last * 2], g.pts[last * 2 + 1])).toBeLessThan(2.5);
    for (let k = 1; k < path.length; k++) expect(g.adj[path[k - 1]]).toContain(path[k]);
  });

  it('no way across a gap wider than 3 m', () => {
    const t = fresh();
    walk(t, [0, 0], [10, 0]);
    breakTrail(t);
    walk(t, [20, 0], [30, 0]);
    const g = buildTrailGraph(t, 3);
    expect(trailPath(g, 0, 0, 30, 0)).toEqual([]);
  });
});
