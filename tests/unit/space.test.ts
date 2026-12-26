// The space set of the movies: the map of its Moon, and the numbers of its shots.
import { describe, expect, it } from 'vitest';
import { SPACE_SHOTS, STONE, fallFrom, type SpaceShot } from '../../src/config/space';
import { moonMap } from '../../src/world/moon-map';

const run = (n: number, enoughAfter = Infinity): { map: Uint8Array; slices: number } => {
  const job = { enough: false }, it = moonMap(n, job);
  for (let i = 1; ; i++) {
    const r = it.next();
    if (r.done) return { map: r.value, slices: i };
    if (i >= enoughAfter) job.enough = true;
  }
};
describe('the map of the Moon', () => {
  const full = run(128);
  it('is the same every time, opaque and neither flat nor empty', () => {
    expect(full.map).toHaveLength(128 * 128 * 4);
    expect(run(128).map).toEqual(full.map);
    let lo = 255, hi = 0;
    for (let i = 0; i < full.map.length; i += 4) {
      lo = Math.min(lo, full.map[i]!);
      hi = Math.max(hi, full.map[i]!);
      if (full.map[i + 3] !== 255) throw new Error('not opaque at ' + i);
    }
    expect(hi - lo).toBeGreaterThan(80);
  });
  it('can be ended early, and is then a whole map with fewer craters', () => {
    const early = run(128, 20);
    expect(early.slices).toBeLessThan(full.slices);
    expect(early.map).toHaveLength(full.map.length);
    expect(early.map).not.toEqual(full.map);
  });
});
describe('the shots in space', () => {
  it('have a still that lies within them', () => {
    for (const [n, s] of Object.entries(SPACE_SHOTS) as [string, SpaceShot][]) expect(s.still >= 0 && s.still <= s.secs, n).toBe(true);
  });
  it('the stone touches in the middle of its shot; the last shot of the memory ends where the fall ends', () => {
    expect(STONE.touch).toBeLessThan(STONE.still);
    expect(STONE.still).toBeLessThan(SPACE_SHOTS.B2.secs);
    expect(SPACE_SHOTS.B2.still).toBeLessThan(STONE.touch);
    expect(fallFrom + SPACE_SHOTS.B7.secs).toBe(SPACE_SHOTS.O2.secs);
  });
});
