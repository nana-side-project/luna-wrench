// What the gathering asks of the ground: where dark sand can be named, and that it is seen beside Bolt and past the ship.
import { describe, expect, it } from 'vitest';
import { GATHER_SIGHT, IRON } from '../../src/config/tuning';
import { ironAhead } from '../../src/world/iron-ahead';
import { STREAKS, ironAt } from '../../src/world/iron';
import { PORT, portFrom } from '../../src/world/port';
import { Vector3 } from 'three';

describe('the first iron', () => {
  it('lies in dark sand beside him, not behind the ship, from every place by the ship', () => {
    let found = 0;
    for (const [a] of STREAKS)
      for (const aside of [-0.5, 0, 0.5]) {
        // as at the start of the gathering time: he looks along a streak, the camera 8 m behind
        const at = { x: Math.cos(a) * 4.7, z: Math.sin(a) * 4.7 }, w = a + aside, eye = { x: at.x - Math.cos(w) * 8, z: at.z - Math.sin(w) * 8 };
        const p = ironAhead(at, eye, Math.cos(w), Math.sin(w));
        if (!p) continue;
        found++;
        expect(ironAt(p.x, p.z)).toBeGreaterThanOrEqual(IRON.dark);
        const off = Math.atan2(p.z - eye.z, p.x - eye.x) - w;
        expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeGreaterThanOrEqual(GATHER_SIGHT.beside - 1e-9);
      }
    expect(found).toBeGreaterThan(12);
  });
  it('is nowhere on pale ground', () => {
    expect(ironAhead({ x: 5000, z: 0 }, { x: 4992, z: 0 }, 1, 0)).toBe(null);
  });
});
describe('where the sand goes in', () => {
  it('is on the side he comes from', () => {
    const p = portFrom(0, 20, new Vector3());
    expect(p.x).toBeCloseTo(0);
    expect(p.z).toBeCloseTo(PORT.r);
    expect(Number.isFinite(portFrom(0, 0, new Vector3()).x)).toBe(true);
  });
});
