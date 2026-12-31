// The temperature in the valley, and the chapter-1 readout staying as it was.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CH2, THERMAL_CH2 } from '../../src/config/tuning';
import { F } from '../../src/areas/south';
import { P4, RABBIT, SHADOWZ, T2, VIEW, WALL_C } from '../../src/world/layout';
import { readTemp, sunlitTemp, tempAt } from '../../src/world/temperature';
import { inShadow } from '../../src/world/terrain';
import { loadBake } from '../../src/world/terrain/bake';
import { sunAzEl } from '../../src/world/terrain/sun';

// the scans below take a few seconds each (more when the files run in parallel)
vi.setConfig({ testTimeout: 60_000 });

beforeAll(async () => {
  await loadBake();
});

const L = F.L;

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
