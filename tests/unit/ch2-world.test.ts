// The chapter-2 world data: named places, the relay's sight lines (docs/design/chapter2.md 10 test 1) and the line-of-sight function itself.
import { describe, expect, it, vi } from 'vitest';
import { COMMS, RELAY } from '../../src/config/tuning';
import { ANCHORS, COLLIDERS, F, FLOOR_Y, MIRRORS, PROPS, RELAY_HILL, relayTargets } from '../../src/areas/south';
import { LosCellCache, losClear, losHit, losTest } from '../../src/game/los';
import { ORIGIN, PLAN, worldGround } from '../../src/world/dark/plan';
import { Wp, type GP } from '../../src/world/macro';
import { heightAt, heightCh1Ref } from '../../src/world/terrain';

// the scans below take a few seconds each (more when the files run in parallel)
vi.setConfig({ testTimeout: 60_000 });

const L = F.L, h = heightAt;
const near = (a: GP, x: number, n: number): void => {
  expect(a.x).toBeCloseTo(x, 6);
  expect(-a.z).toBeCloseTo(n, 6);
};

describe('places', () => {
  it('local L(u, v) <-> world W(x, n)', () => {
    near(L(0, 0), -25, -262);
    near(L(0, 26), -25, -236);
    near(MIRRORS.A, -19, -239.2);
    expect(F.toLocal(Wp(-19, -239.2)).u).toBeCloseTo(6, 6);
    expect(F.toLocal(Wp(-19, -239.2)).v).toBeCloseTo(22.8, 6);
  });
  it('the relay hill stands +9 over the plain of chapter 1', () => {
    expect(h(RELAY_HILL.x, RELAY_HILL.z) - heightCh1Ref(RELAY_HILL.x, RELAY_HILL.z)).toBeCloseTo(RELAY_HILL.top, 6);
    for (const c of COLLIDERS) expect(c.h).toBeGreaterThan(0);
  });
  it("the strip along the rim is the crater's own ground, to 5 cm", () => {
    const b = PLAN.rimBand;
    let worst = 0;
    for (let u = b.u0; u <= b.u1; u += 0.25) for (let v = b.v0; v <= b.v1; v += 0.25) worst = Math.max(worst, Math.abs(h(ORIGIN.x + u, ORIGIN.z - v) - worldGround(ORIGIN.x + u, ORIGIN.z - v)));
    expect(worst).toBeLessThan(0.05);
    expect(h(-22, 238)).toBeGreaterThan(1.8);
    expect(h(-23.5, 243)).toBeLessThan(-1); // and there it breaks off
    expect(h(-25, 262) - FLOOR_Y).toBeLessThan(0.2);
  });
  it('the stray stone stands on level ground, with room for its two rings', () => {
    const e = 0.25, slope = (x: number, z: number): number => (Math.atan(Math.hypot((h(x + e, z) - h(x - e, z)) / (2 * e), (h(x, z + e) - h(x, z - e)) / (2 * e))) * 180) / Math.PI, st = PROPS.strayStone;
    let worst = 0;
    for (let a = 0; a < 64; a++) for (const r of [st.r + 0.5, 3, 4, 5]) worst = Math.max(worst, slope(st.x + r * Math.cos(a / 10.2), st.z + r * Math.sin(a / 10.2)));
    expect(worst).toBeLessThanOrEqual(10);
    expect(Math.abs(h(st.x, st.z) - h(ANCHORS.fork.x, ANCHORS.fork.z))).toBeLessThan(1);
  });
});

describe('test 1: relay 1 sees both the beacon and the valley pin only from the hill top', () => {
  const { beacon, pin } = relayTargets(h, RELAY.beaconUp, RELAY.pinUp);
  /** Every 2 m point of the plain inside the rocket's comms disc (Bolt cannot carry relay 1 further) and of the valley. */
  function passing(): { x: number; n: number; d: number; g: number }[] {
    const out: { x: number; n: number; d: number; g: number }[] = [];
    const hit = losHit();
    for (let x = -120; x <= 110; x += 2)
      for (let n = -240; n <= 0; n += 2) {
        const z = -n;
        if (Math.hypot(x, z) > COMMS.rocket) continue;
        if (COLLIDERS.some((c) => c.kind === 'capsule' && c.id === 'frontRidge' && z >= c.az - c.r - 0.7 && z <= c.az + c.r + 0.7 && x >= c.ax - c.r - 0.7 && x <= c.bx + c.r + 0.7)) continue;
        const y = h(x, z) + RELAY.headH;
        if (!losTest(x, y, z, beacon.x, beacon.y, beacon.z, hit).clear) continue;
        if (!losTest(x, y, z, pin.x, pin.y, pin.z, hit).clear) continue;
        out.push({ x, n, d: Math.hypot(x - RELAY_HILL.x, z - RELAY_HILL.z), g: h(x, z) });
      }
    return out;
  }
  const pts = passing();

  it('the hill top passes both', () => {
    const y = h(RELAY_HILL.x, RELAY_HILL.z) + RELAY.headH;
    expect(losTest(RELAY_HILL.x, y, RELAY_HILL.z, beacon.x, beacon.y, beacon.z).clear).toBe(true);
    expect(losTest(RELAY_HILL.x, y, RELAY_HILL.z, pin.x, pin.y, pin.z).clear).toBe(true);
    expect(pts.some((p) => p.d < 3)).toBe(true);
  });

  it('every passing 2 m point is within 6 m of the top (the rocky crown hides the beacon from lower down)', () => {
    console.log(`test 1: ${pts.length} passing 2 m points, furthest ${Math.max(...pts.map((p) => p.d)).toFixed(1)} m from the top`);
    for (const p of pts) expect(p.d, `(${p.x}, ${p.n})`).toBeLessThanOrEqual(6);
  });

  it('on a 0.5 m grid round the hill: nothing further than 7.5 m (standing on the crown rocks reaches about 7)', () => {
    const hit = losHit();
    let far = 0;
    for (let x = 0; x <= 36; x += 0.5)
      for (let z = 90; z <= 126; z += 0.5) {
        if (z >= 116.5 && z <= 121.5 && x <= 5) continue; // the front ridge (not walkable)
        const y = h(x, z) + RELAY.headH;
        if (!losTest(x, y, z, beacon.x, beacon.y, beacon.z, hit).clear || !losTest(x, y, z, pin.x, pin.y, pin.z, hit).clear) continue;
        far = Math.max(far, Math.hypot(x - RELAY_HILL.x, z - RELAY_HILL.z));
      }
    console.log(`test 1 (0.5 m): furthest passing point ${far.toFixed(1)} m from the top`);
    expect(far).toBeLessThanOrEqual(7.5);
  });
});

describe('line of sight (game/los.ts)', () => {
  const flat = (): number => 0;
  const wall = (x: number): number => (x > 4 && x < 6.5 ? 3 : 0);

  it('flat ground: clear; a wall in the way: blocked at the wall', () => {
    expect(losClear(0, 1.2, 0, 10, 1.2, 0, flat)).toBe(true);
    const r = losTest(0, 1.2, 0, 10, 1.2, 0, losHit(), wall, 1);
    expect(r.clear).toBe(false);
    expect(r.x).toBeCloseTo(5, 6);
    expect(r.t).toBeCloseTo(0.5, 6);
    expect(r.minClear).toBeCloseTo(-1.8, 6);
  });

  it('blocked only when the ground is 0.3 m or more above the line', () => {
    const bump = (k: number) => (x: number): number => (Math.abs(x - 5) < 0.6 ? 1.2 + k : 0);
    expect(losTest(0, 1.2, 0, 10, 1.2, 0, losHit(), bump(0.29), 1).clear).toBe(true);
    expect(losTest(0, 1.2, 0, 10, 1.2, 0, losHit(), bump(0.3), 1).clear).toBe(false);
  });

  it('samples every 2 m and never the end points', () => {
    const calls: number[] = [];
    losTest(0, 1, 0, 10, 1, 0, losHit(), (x) => (calls.push(x), 0));
    expect(calls).toEqual([2, 4, 6, 8]);
    const ends = (x: number): number => (x < 0.5 || x > 9.5 ? 50 : 0);
    expect(losClear(0, 1, 0, 10, 1, 0, ends)).toBe(true);
  });

  it('the cell cache answers per 1 m cell from its centre, and re-targets', () => {
    let n = 0;
    const counted = (x: number, z: number): number => (n++, wall(x) + 0 * z);
    const c = new LosCellCache(10, 1.2, 0.5, 1.2, counted);
    const a = c.test(0.1, 0.2);
    const calls = n;
    expect(c.test(0.9, 0.7)).toBe(a);
    expect(n).toBe(calls);
    expect(a.clear).toBe(false);
    c.test(6.2, 0.5);
    expect(c.hit.clear).toBe(true);
    c.setTarget(20, 1.2, 0.5);
    expect(c.test(6.2, 0.5).clear).toBe(true);
    expect(c.test(0.2, 0.5).clear).toBe(false);
  });
});
