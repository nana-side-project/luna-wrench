// The space set of the movies: the map of its Moon, and the numbers of its shots.
import { describe, expect, it } from 'vitest';
import { BRAKE, SPACE_SHOTS, STONE, type SpaceShot } from '../../src/config/space';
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
  it('the stone touches in the middle of its shot; the breaths of gas come one after another and leave her standing still', () => {
    expect(STONE.touch).toBeLessThan(STONE.still);
    expect(STONE.still).toBeLessThan(SPACE_SHOTS.B2.secs);
    expect(SPACE_SHOTS.B2.still).toBeLessThan(STONE.touch);
    BRAKE.at.forEach((t, i) => i && expect(t).toBeGreaterThan(BRAKE.at[i - 1]! + BRAKE.secs));
    expect(BRAKE.at.at(-1)! + BRAKE.secs).toBeLessThan(SPACE_SHOTS.B5.secs);
    expect(BRAKE.off.reduce((a, b) => a + b, 0)).toBe(BRAKE.turn);
    expect(BRAKE.off.slice(0, 3).reduce((a, b) => a + b, 0)).toBeGreaterThan(BRAKE.turn); // a little too much, and the last puts it right
  });
});
