// What the gathering asks of the ground: where dark sand can be named, and that it is seen beside Bolt and past the ship.
import { describe, expect, it } from 'vitest';
import { GATHER_SIGHT, IRON } from '../../src/config/tuning';
import { firstLook, inReach, ironAhead } from '../../src/world/iron-ahead';
import { STREAKS, ironAt } from '../../src/world/iron';
import { ironLeft } from '../../src/world/iron-dug';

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
        // along the streak, or turned from it as far as his hand is over dark sand
        if (Math.min(...STREAKS.map(([a]) => Math.abs(a - face))) > 1e-9) expect(ironLeft(at.x + Math.cos(face) * 0.8, at.z + Math.sin(face) * 0.8)).toBe(true);
      }
  });
  it('can be dug by whoever walks straight up to it, from wherever he sees it: the button is not for her there', () => {
    let seen = 0;
    for (let i = 0; i < 36; i++)
      for (let r = 3.5; r < 20; r += 1.5)
        for (let k = 0; k < 24; k++) {
          const a = (i / 18) * Math.PI, look = (k / 12) * Math.PI, at = { x: Math.cos(a) * r, z: Math.sin(a) * r }, dx = Math.cos(look), dz = Math.sin(look);
          const p = ironAhead(at, { x: at.x - dx * 7.8, z: at.z - dz * 7.8 }, dx, dz);
          if (!p) continue;
          seen++;
          const d = Math.hypot(p.x - at.x, p.z - at.z), s = { x: p.x + ((at.x - p.x) / d) * 0.8, z: p.z + ((at.z - p.z) / d) * 0.8 };
          expect(Math.hypot(s.x, s.z)).toBeGreaterThan(IRON.askR);
          expect(ironLeft(p.x, p.z)).toBe(true);
        }
    expect(seen).toBeGreaterThan(5000);
    expect(inReach({ x: 9, z: 0 }, { x: 2, z: 0 })).toBe(false);
  });
  it('is nowhere on pale ground', () => {
    expect(ironAhead({ x: 5000, z: 0 }, { x: 4992, z: 0 }, 1, 0)).toBe(null);
  });
});
