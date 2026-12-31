// The chapter-2 terrain: the chapter-1 ground is bit-identical through the spatial hashes, every authored feature is
// exactly zero outside its footprint, and the chapter-1 places keep their heights (docs/design/chapter2.md 10 test 9).
import { worldGround } from '../../src/world/dark/plan';
import { describe, expect, it, vi } from 'vitest';
import { AREAS } from '../../src/areas';
import { compileFeature } from '../../src/world/macro';
import { P4, RABBIT, SHADOWZ, T2, VIEW, WALL_C } from '../../src/world/layout';
import { featureStats, getFeature, heightAt, heightCh1, heightCh1Ref } from '../../src/world/terrain';
import { knobMaxSlope, knobProfile, type CraterFeature, type KnobSpec, type ValleyFeature } from '../../src/world/terrain/features';
import { valleyDist } from '../../src/world/terrain/valley-walk';
import { GROOVE, HILL_CROWN, RELAY_HILL, RUIN_KEEP } from '../../src/areas/south';
import { SpatialHash } from '../../src/world/terrain/hash';

// the scans below take a few seconds each (more when the files run in parallel)
vi.setConfig({ testTimeout: 60_000 });

const FEATURES = AREAS.flatMap((a) => a.features.map(compileFeature));

describe('chapter-1 ground through the 32 m grid', () => {
  it('heightCh1 is bit-identical to the prototype loop (2 m grid over the whole mesh, +-220 m)', () => {
    let diff = 0, n = 0;
    for (let x = -220; x <= 220; x += 2)
      for (let z = -220; z <= 220; z += 2) {
        n++;
        if (heightCh1(x, z) !== heightCh1Ref(x, z)) diff++;
      }
    expect(n).toBe(221 * 221);
    expect(diff).toBe(0);
  });

  it('and at off-grid points round every chapter-1 shape edge', () => {
    let seed = 99;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 20000; k++) {
      const x = (rnd() * 2 - 1) * 260, z = (rnd() * 2 - 1) * 260;
      expect(heightCh1(x, z)).toBe(heightCh1Ref(x, z));
    }
  });
});

describe('authored features', () => {
  it('every feature has an id, bounds, and no effect outside its bounds circles', () => {
    let seed = 7;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const f of FEATURES) {
      expect(f.id).toMatch(/^(south|east)\./);
      expect(f.bounds.length).toBeGreaterThan(0);
      const outside = (x: number, z: number): boolean => f.bounds.every((b) => Math.hypot(x - b.x, z - b.z) > b.r);
      let tried = 0;
      for (const b of f.bounds)
        for (let k = 0; k < 400; k++) {
          const a = rnd() * 2 * Math.PI, r = b.r * (1.0005 + rnd() * 0.6), x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r;
          if (!outside(x, z)) continue;
          tried++;
          for (const h0 of [-20, -3.3, 0, 4.7, 30]) expect(f.apply(x, z, h0)).toBe(h0);
        }
      expect(tried).toBeGreaterThan(100);
    }
  });

  it('heightAt = chapter-1 ground wherever no feature footprint reaches (whole mesh, 2 m)', () => {
    let changed = 0, outsideChanged = 0, minR = Infinity;
    for (let x = -220; x <= 220; x += 2)
      for (let z = -220; z <= 300; z += 2) {
        const a = heightAt(x, z), b = heightCh1Ref(x, z);
        if (a === b) continue;
        changed++;
        minR = Math.min(minR, Math.hypot(x, z));
        if (!FEATURES.some((f) => f.bounds.some((c) => Math.hypot(x - c.x, z - c.z) <= c.r))) outsideChanged++;
      }
    console.log(`features change ${changed} of the 2 m samples; nearest to the rocket at r ${minR.toFixed(1)} m`);
    expect(outsideChanged).toBe(0);
    // the chapter-1 play area round the rocket is untouched (the relay hill starts at about 70 m, 13 #16)
    expect(minR).toBeGreaterThan(70);
  });

  it('test 9: the chapter-1 places keep their heights (within 2 cm; in fact exactly)', () => {
    const places = { RABBIT, VIEW, T2, WALL_C, P4 };
    for (const [name, p] of Object.entries(places)) {
      const d = Math.abs(heightAt(p.x, p.z) - heightCh1Ref(p.x, p.z));
      expect(d, name).toBeLessThanOrEqual(0.02);
      expect(heightAt(p.x, p.z), name).toBe(heightCh1Ref(p.x, p.z));
    }
    for (const s of SHADOWZ)
      for (let a = 0; a < 8; a++) {
        const x = s.x + Math.cos(a) * s.r * 0.7, z = s.z + Math.sin(a) * s.r * 0.7;
        expect(heightAt(x, z)).toBe(heightCh1Ref(x, z));
      }
  });

  it('the relay hill: top +9, at most 20 deg below the knee, footprint radius 36', () => {
    const k = { id: 'south.relayHill', ...RELAY_HILL }, y = (d: number): number => k.top * knobProfile(k, d);
    expect(knobMaxSlope(k)).toBe(20);
    let maxDeg = 0;
    for (let d = 0; d < k.radius; d += 0.1) maxDeg = Math.max(maxDeg, (Math.atan((y(d) - y(d + 0.1)) / 0.1) * 180) / Math.PI);
    expect(maxDeg).toBeLessThanOrEqual(20.01);
    expect(y(0)).toBe(9);
    expect(y(k.flatR)).toBe(9);
    expect(y(k.radius)).toBe(0);
    // on the ground: the flat top stands 9 m above the plain round it
    expect(heightAt(18, 108) - heightCh1Ref(18, 108)).toBeCloseTo(9, 6);
  });

  it("the relay hill on the ground (2-D gradient): at most 20 deg, 32 deg where the ruin's keep-out cone steepens it; walkable over chapter 1's ground", () => {
    const H = RELAY_HILL, f = getFeature('south.relayHill');
    if (!f) throw new Error('no hill');
    const spec: KnobSpec = { id: 'full', ...H };
    const add = (x: number, z: number): number => f.apply(x, z, 0);
    const full = (x: number, z: number): number => H.top * knobProfile(spec, Math.hypot(x - H.x, z - H.z));
    const onCh1 = (x: number, z: number): number => f.apply(x, z, heightCh1Ref(x, z));
    const e = 0.25, deg = (g: (x: number, z: number) => number, x: number, z: number): number =>
      (Math.atan(Math.hypot((g(x + e, z) - g(x - e, z)) / (2 * e), (g(x, z + e) - g(x, z - e)) / (2 * e))) * 180) / Math.PI;
    const crownD = (x: number, z: number): number => {
      let m = Infinity;
      for (const p of HILL_CROWN.pts) m = Math.min(m, Math.hypot(x - p.x, z - p.z));
      return m;
    };
    let free = 0, cone = 0, steep = 0, n = 0;
    for (let x = H.x - H.radius; x <= H.x + H.radius; x += 0.5)
      for (let z = H.z - H.radius; z <= H.z + H.radius; z += 0.5) {
        if (Math.hypot(x - H.x, z - H.z) > H.radius) continue;
        n++;
        const lowered = [[0, 0], [e, 0], [-e, 0], [0, e], [0, -e]].some(([a, b]) => add(x + a, z + b) < full(x + a, z + b) - 1e-9);
        const s = deg(add, x, z);
        if (lowered) cone = Math.max(cone, s);
        else free = Math.max(free, s);
        // the hill as walked: on chapter 1's own ground (the crown rocks and the front ridge are rocks, the valley
        // is checked apart); a chapter-1 crater under the north-east skirt, W(27, -85) r 4.6, 1.3 m deep, has 35 deg
        // walls of its own and the hill's slope adds to them on its hill side (up to 45.5 deg, logged)
        if (Math.hypot(x - 27, z - 85) <= 6 || crownD(x, z) < 2) continue;
        if (deg(onCh1, x, z) > 40) steep++;
      }
    for (let a = 0; a < 64; a++)
      for (const r of [0, 2, 4, RUIN_KEEP.rIn - 0.01]) {
        const x = RUIN_KEEP.x + r * Math.cos(a / 10.2), z = RUIN_KEEP.z + r * Math.sin(a / 10.2);
        expect(add(x, z), 'the ruin keeps its ground').toBe(0);
      }
    console.log(`relay hill: ${n} points; steepest ${free.toFixed(2)} deg off the ruin cone, ${cone.toFixed(2)} deg in it; ${steep} over 40 deg on chapter-1 ground`);
    expect(free).toBeLessThanOrEqual(20.5);
    expect(cone).toBeLessThanOrEqual(32.5);
    expect(steep).toBe(0);
  });

  it('the crater: the dark crater\'s own ground along the edge, floor -13 beyond it, rim heights from the authored table', () => {
    const c = getFeature<CraterFeature>('south.crater');
    expect(c).toBeDefined();
    if (!c) return;
    for (const z of [240, 244, 250, 256, 260]) expect(heightAt(-25, z), `z ${z}`).toBeCloseTo(worldGround(-25, z), 3);
    expect(Math.abs(heightAt(-25, 274) - -13)).toBeLessThan(0.1);
    for (const [az, rim] of [[0, 15], [180, 48], [75, 24]] as const) expect(c.rimAt(az)).toBeCloseTo(rim, 6);
  });

  it('spatial hash: insertion order, exact cell cover', () => {
    const h = new SpatialHash<string>();
    h.insert('a', 0, 0, 10);
    h.insert('b', 5, 5, 40);
    expect(h.query(1, 1)).toEqual(['a', 'b']);
    expect(h.query(-1, -1)).toEqual(['a', 'b']);
    expect(h.query(100, 100)).toEqual([]);
    expect(h.query(40, 40)).toEqual(['b']);
  });

  it('cost: heightAt stays fast (logged, loose bound)', () => {
    const st = featureStats();
    expect(st.features).toBe(FEATURES.length);
    const bench = (name: string, f: (x: number, z: number) => number, x0: number, z0: number): number => {
      let s = 0;
      const t0 = performance.now();
      for (let i = 0; i < 200000; i++) s += f(x0 + (i % 400) * 0.37, z0 + ((i / 400) | 0) * 0.29);
      const ms = performance.now() - t0;
      console.log(`${name}: ${((200000 / ms) | 0)} calls/ms (${s.toFixed(0)})`);
      return 200000 / ms;
    };
    bench('heightCh1Ref plain', heightCh1Ref, -70, -70);
    bench('heightAt plain', heightAt, -70, -70);
    bench('heightAt south (crater)', heightAt, -70, 220);
    const valley = bench('heightAt valley', heightAt, -60, 120);
    console.log('feature hash', JSON.stringify(st));
    expect(valley).toBeGreaterThan(100);
  });
});

describe('walking (9 #11: ground steeper than 40 deg cannot be walked up)', () => {
  /** heightAt on a 0.25 m grid over a box and each cell's walkability (its gradient at most 40 deg). */
  function walkGrid(x0: number, z0: number, x1: number, z1: number) {
    const St = 0.25, nx = Math.round((x1 - x0) / St) + 1, nz = Math.round((z1 - z0) / St) + 1, t = Math.tan((40 * Math.PI) / 180);
    const H = new Float64Array(nx * nz), ok = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = heightAt(x0 + i * St, z0 + j * St);
    for (let j = 1; j < nz - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const k = j * nx + i, gx = (H[k + 1] - H[k - 1]) / (2 * St), gz = (H[k + nx] - H[k - nx]) / (2 * St);
        ok[k] = Math.hypot(gx, gz) <= t && valleyDist(x0 + i * St, z0 + j * St) > -1 ? 1 : 0; // beyond the valley's floor the rules of the place hold him
      }
    const cell = (x: number, z: number): number => Math.round((z - z0) / St) * nx + Math.round((x - x0) / St);
    /** Everything reachable from (x, z): onto walkable cells, or (with `drops`) down onto any lower cell. */
    const flood = (x: number, z: number, drops: boolean): ((x: number, z: number) => boolean) => {
      const seen = new Uint8Array(nx * nz), q = [cell(x, z)];
      seen[q[0]] = 1;
      while (q.length) {
        const k = q.pop() as number, i = k % nx, j = (k / nx) | 0;
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const a = i + di, b = j + dj, kk = b * nx + a;
            if (a < 1 || b < 1 || a >= nx - 1 || b >= nz - 1 || seen[kk]) continue;
            if (!ok[kk] && !(drops && H[kk] < H[k] && valleyDist(x0 + a * St, z0 + b * St) > -1)) continue;
            seen[kk] = 1;
            q.push(kk);
          }
      }
      return (px, pz) => seen[cell(px, pz)] === 1;
    };
    return { flood };
  }

  it('the groove: from anywhere on its bottom a 30 deg slope leads out (to the north floor), and nothing gets round it', () => {
    const g = walkGrid(-90, 140, 40, 240), zc = -GROOVE.n, north = { x: -30, z: 186 }, south = { x: -30, z: 206 };
    for (let x = GROOVE.exitTops[0] - 2; x <= GROOVE.exitTops[1] + 1; x += 4) {
      const f = g.flood(x, zc + 1.5, false);
      expect(f(north.x, north.z), `out of the groove from x ${x}`).toBe(true);
      expect(f(south.x, south.z), `from x ${x} the far side is a jump`).toBe(false);
    }
    // from the north floor, walking and dropping anywhere (into the groove too): the south floor is out of reach
    expect(g.flood(north.x, north.z, true)(south.x, south.z)).toBe(false);
    // the way home: from the south floor, down into the groove and up its exit slopes
    expect(g.flood(south.x, south.z, true)(north.x, north.z)).toBe(true);
  });

  it('the valley walls: measured face heights per stretch (3.2 asks 12-25 m; the lower stretches are for sunlight and sight lines)', () => {
    const v = getFeature<ValleyFeature>('south.valley');
    if (!v) throw new Error('no valley');
    // the highest ground within 40 m beyond each floor edge, above the floor at the centre line
    const rows: string[] = [], got: Record<number, { W: number; E: number }> = {};
    for (let s = 0; s <= 110; s += 5) {
      let i = 0;
      while (i < v.lineS.length - 2 && v.lineS[i + 1] < s) i++;
      const p = v.line[i], q = v.line[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z), ux = (q.x - p.x) / l, uz = (q.z - p.z) / l;
      const hw = v.paramsAt(s).hw, floor = heightAt(p.x, p.z);
      const side = (sx: number, sz: number): number => {
        let m = -Infinity;
        for (let d = hw; d <= hw + 40; d += 0.5) m = Math.max(m, heightAt(p.x + sx * d, p.z + sz * d));
        return m - floor;
      };
      got[s] = { W: side(-uz, ux), E: side(uz, -ux) };
      rows.push(`${s}:${got[s].W.toFixed(1)}/${got[s].E.toFixed(1)}`);
    }
    console.log(`valley walls (s m: west/east m) ${rows.join(' ')}`);
    // [from s, to s, west at least, east at least]
    const stretches: [number, number, number, number][] = [
      [5, 5, 12, 8], // mouth to fork: the west side is a low face and a back slope under the evening sun
      [20, 20, 12, 8], // between them the wide bright way opens to the east
      [30, 45, 9.5, 7.5], // the last look back passes over the east side; the shadow path: the west cliff's north half is cut for the fork's sun (test 5)
      [50, 60, 17.5, 7.5], // the corner (east: the inside of the bend)
      [65, 95, 11.5, 4], // the groove: the east wall is cut down under relay 1's sight line from the rim band
      [100, 110, 9, 5.5], // tapering into the north rim (the rim station has no walls)
    ];
    for (const [a, b, w, e] of stretches)
      for (let s = a; s <= b; s += 5) {
        expect(got[s].W, `west at s ${s}`).toBeGreaterThanOrEqual(w);
        expect(got[s].E, `east at s ${s}`).toBeGreaterThanOrEqual(e);
      }
  });
});
