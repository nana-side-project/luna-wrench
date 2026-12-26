// What the gathering asks of the ground: where dark sand can be named, and that it is seen beside Bolt and past the ship.
import { describe, expect, it } from 'vitest';
import { GATHER_SIGHT, IRON } from '../../src/config/tuning';
import { firstLook, ironAhead } from '../../src/world/iron-ahead';
import { STREAKS, ironAt } from '../../src/world/iron';

describe('the first iron', () => {
  it('lies in dark sand beside him, not behind the ship, wherever he stood when the last part went on', () => {
    for (let i = 0; i < 48; i++)
      for (const r of [3.5, 4.6, 5.5, 6.4]) {
        const at = { x: Math.cos((i / 24) * Math.PI) * r, z: Math.sin((i / 24) * Math.PI) * r }, { face, look } = firstLook(at);
        const dx = Math.cos(look), dz = Math.sin(look), eye = { x: at.x - dx * 7.8, z: at.z - dz * 7.8 }; // where rig.ts puts the camera
        const p = ironAhead(at, eye, dx, dz);
        if (!p) throw new Error(`nothing to see from ${at.x}, ${at.z}`);
        expect(ironAt(p.x, p.z)).toBeGreaterThanOrEqual(IRON.dark);
        expect(Math.hypot(p.x - at.x, p.z - at.z)).toBeLessThan(9);
        const off = Math.atan2(p.z - eye.z, p.x - eye.x) - look;
        expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeGreaterThanOrEqual(GATHER_SIGHT.beside - 1e-9);
        expect(Math.min(...STREAKS.map(([a]) => Math.abs(a - face)))).toBe(0);
      }
  });
  it('is nowhere on pale ground', () => {
    expect(ironAhead({ x: 5000, z: 0 }, { x: 4992, z: 0 }, 1, 0)).toBe(null);
  });
});
