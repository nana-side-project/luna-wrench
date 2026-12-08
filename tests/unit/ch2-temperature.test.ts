// Section 10 test 6 (temperature on the crater floor) and the chapter-1 readout staying as it was.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CH2, THERMAL_CH2 } from '../../src/config/tuning';
import { F, FLOOR_A, FLOOR_B, FLOOR_Y, PIT, PROPS } from '../../src/areas/south';
import { P4, RABBIT, SHADOWZ, T2, VIEW, WALL_C } from '../../src/world/layout';
import { readTemp, sunlitTemp, tempAt } from '../../src/world/temperature';
import { heightAt, inShadow } from '../../src/world/terrain';
import { loadBake, thermalViewFactor as viewFactor } from '../../src/world/terrain/bake';
import { sunAzEl } from '../../src/world/terrain/sun';

// the scans below take a few seconds each (more when the files run in parallel)
vi.setConfig({ testTimeout: 60_000 });

beforeAll(async () => {
  await loadBake();
});

const L = F.L;
/** On the crater floor proper (inside the ellipse and down on it, not up the ramp), or in the pit. */
function onFloor(u: number, v: number): boolean {
  const p = L(u, v);
  if (Math.hypot(u + 6, v + 12) < PIT.r + 0.5) return true;
  return (u / FLOOR_A) ** 2 + (v / FLOOR_B) ** 2 <= 1 && heightAt(p.x, p.z) <= FLOOR_Y + 0.5;
}
const T = (u: number, v: number): number => {
  const p = L(u, v);
  return tempAt(p.x, p.z, CH2.tau);
};

describe('crater temperatures (2-5, test 6)', () => {
  it('reads the formula on the floor', () => {
    const p = L(0, 0), r = readTemp(p.x, p.z, CH2.tau);
    expect(r.kind).toBe('crater');
    const d = Math.hypot(p.x - PIT.x, p.z - PIT.z);
    expect(r.c).toBeCloseTo(THERMAL_CH2.base + THERMAL_CH2.wK * viewFactor(p.x, p.z) + THERMAL_CH2.dK * d, 6);
  });

  it('the pit is the coldest place on the floor (-247 +- 1)', () => {
    const pit = T(-6, -12);
    expect(Math.abs(pit - -247)).toBeLessThanOrEqual(1);
    let min = Infinity;
    for (let u = -22; u <= 22; u += 0.5) for (let v = -15; v <= 15; v += 0.5) if (onFloor(u, v)) min = Math.min(min, T(u, v));
    expect(pit).toBeLessThanOrEqual(min + 1e-9);
  });

  it('the frost pocket looks brightest but is warmer than -225', () => {
    const f = PROPS.frostPocket;
    expect(tempAt(f.x, f.z, CH2.tau)).toBeGreaterThan(-225);
  });

  it('the frost pocket, its edge and just outside: no cold spot; it warms toward the sunlit east wall', () => {
    const f = PROPS.frostPocket, pit = T(-6, -12), c = tempAt(f.x, f.z, CH2.tau);
    let lo = Infinity, hi = -Infinity;
    const ring: string[] = [];
    for (const r of [1, 2, f.r, f.r + 1]) {
      let rlo = Infinity, rhi = -Infinity;
      for (let a = 0; a < 360; a += 15) {
        const x = f.x + r * Math.sin((a * Math.PI) / 180), z = f.z - r * Math.cos((a * Math.PI) / 180), t = tempAt(x, z, CH2.tau);
        rlo = Math.min(rlo, t);
        rhi = Math.max(rhi, t);
        // smooth: within 1.3 C per metre of the centre's reading
        expect(Math.abs(t - c), `r ${r} az ${a}`).toBeLessThanOrEqual(1.3 * r + 0.1);
      }
      if (r <= f.r) [lo, hi] = [Math.min(lo, rlo), Math.max(hi, rhi)];
      ring.push(`r ${r}: ${rlo.toFixed(1)}..${rhi.toFixed(1)}`);
    }
    console.log(`frost pocket: centre ${c.toFixed(1)}; ${ring.join(', ')} (2-5 table: -220)`);
    // a wrong answer to 2-5 everywhere: far warmer than the pit, and its east half (toward the lit wall) warmer than -225
    expect(lo).toBeGreaterThan(pit + 15);
    const east = L(F.toLocal(f).u + 2.5, F.toLocal(f).v);
    expect(tempAt(east.x, east.z, CH2.tau)).toBeGreaterThan(-225);
    expect(tempAt(east.x, east.z, CH2.tau)).toBeGreaterThan(c);
  });

  it('from 50 random floor points, stepping 1 m toward the cold always ends within 3 m of the pit centre', () => {
    let seed = 20261208;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ends: string[] = [];
    for (let k = 0; k < 50; k++) {
      let u = 0, v = 0;
      do {
        u = (rnd() * 2 - 1) * FLOOR_A;
        v = (rnd() * 2 - 1) * FLOOR_B;
      } while (!onFloor(u, v));
      for (let step = 0; step < 300; step++) {
        let best = T(u, v), bu = u, bv = v;
        for (let a = 0; a < 16; a++) {
          const nu = u + Math.cos((a * Math.PI) / 8), nv = v + Math.sin((a * Math.PI) / 8);
          if (!onFloor(nu, nv)) continue;
          const c = T(nu, nv);
          if (c < best - 1e-9) {
            best = c;
            bu = nu;
            bv = nv;
          }
        }
        if (bu === u && bv === v) break;
        u = bu;
        v = bv;
      }
      const d = Math.hypot(u + 6, v + 12);
      if (d > 3) ends.push(`L(${u.toFixed(1)}, ${v.toFixed(1)}) ${d.toFixed(1)} m away, ${T(u, v).toFixed(1)}`);
    }
    expect(ends).toEqual([]);
  });

  it('prints the named temperatures (3.3 / 2-5 table)', () => {
    const rows = { pit: T(-6, -12), frostPocket: T(-2, 8), floorCentre: T(0, 0), mirrorB: T(6, 0), westEdge: T(-21, 0) };
    const w = { pit: viewFactor(L(-6, -12).x, L(-6, -12).z), frost: viewFactor(L(-2, 8).x, L(-2, 8).z), mirrorB: viewFactor(L(6, 0).x, L(6, 0).z), centre: viewFactor(L(0, 0).x, L(0, 0).z) };
    console.log('crater temperatures', JSON.stringify(rows), 'w', JSON.stringify(w));
    expect(rows.mirrorB).toBeGreaterThan(rows.floorCentre);
  });
});

describe('outside the crater', () => {
  it('in the sun: the prototype formula (about -2 at tau 0.73)', () => {
    const el = sunAzEl(CH2.tau).el;
    expect(sunlitTemp(el)).toBe(-2);
    const top = L(0, 25);
    expect(readTemp(top.x, top.z, CH2.tau)).toEqual({ c: -2, kind: 'sun' });
  });

  it('the valley shade reads 日かげ -150, not a permanent shadow', () => {
    const r = readTemp(-27, 165, CH2.tau);
    expect(r).toEqual({ c: THERMAL_CH2.shade, kind: 'shade' });
  });

  it("chapter 1's readout is unchanged (ui/hud.ts: -231 in the permanent shadows, else the sun formula)", () => {
    for (const tau of [0, 0.1, 0.25, 0.4, 0.6, 0.79, 0.9]) {
      const el = sunAzEl(tau).el, want = el < -2 ? -170 : Math.round(-40 + Math.max(0, el - 7) * 4.2);
      for (const p of [RABBIT, VIEW, T2, WALL_C, P4, { x: 0, z: 0 }, { x: 40, z: -40 }]) {
        const r = readTemp(p.x, p.z, tau);
        expect(r.c).toBe(inShadow(p.x, p.z) ? -231 : want);
      }
    }
    for (const z of SHADOWZ) expect(tempAt(z.x, z.z, 0.2)).toBe(-231);
  });
});
