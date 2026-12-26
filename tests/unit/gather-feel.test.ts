import { afterEach, describe, expect, it } from 'vitest';
import { heaved } from '../../src/actors/bolt-anim';
import { lampHz, pourRun } from '../../src/audio/gather';
import { SCALE, note } from '../../src/audio/synth';
import { IRON, IRON_FEEL } from '../../src/config/tuning';
import { ironAt } from '../../src/world/iron';
import { DUG_SIDE, STAIN, digOut, dugBytes, goneAt, ironNow, resetDug } from '../../src/world/iron-dug';

afterEach(resetDug);
/** A place in the middle of dark sand. */
function dark(): [number, number] {
  for (let x = -60; x < 60; x += 0.5) for (let z = -60; z < 60; z += 0.5) if ([0, 1, -1].every((d) => ironAt(x + d, z) > 0.8 && ironAt(x, z + d) > 0.8)) return [x, z];
  throw new Error('no dark sand');
}

describe('the notes', () => {
  it('the lamps climb the scale from D4', () => {
    expect(lampHz(1)).toBe(note('D4'));
    for (let n = 2; n < 10; n++) expect(lampHz(n)).toBeGreaterThan(lampHz(n - 1));
  });
  it('a hand-in climbs to one step over home, with fewer notes for less sand', () => {
    let last = 0;
    for (const s of [0.05, 0.3, 0.6, 1, 2]) {
      const r = pourRun(s);
      expect(r.length).toBeGreaterThanOrEqual(Math.max(2, last));
      expect(r.length).toBeLessThanOrEqual(7);
      expect(r.at(-1)).toBe(note('E5'));
      r.forEach((hz, i) => (expect(SCALE).toContain(hz), i && expect(hz).toBeGreaterThan(r[i - 1]!)));
      last = r.length;
    }
    expect(pourRun(1)[0]).toBe(note('D4'));
  });
});
describe('the throw over his shoulder', () => {
  it('starts and ends at rest and is over before the next scoop', () => {
    expect(heaved(0)).toBeCloseTo(0, 5);
    expect(heaved(IRON_FEEL.heave)).toBeCloseTo(0, 5);
    let top = 0;
    for (let t = 0; t <= IRON_FEEL.heave; t += 0.01) top = Math.max(top, heaved(t));
    expect(top).toBeGreaterThan(0.9);
    expect(IRON_FEEL.heave).toBeLessThan(0.45);
  });
});
describe('dug ground', () => {
  it('loses its colour layer by layer, and never all of it', () => {
    const [x, z] = dark(), k = ironAt(x, z);
    expect(ironNow(x, z)).toBe(k);
    let last = k;
    for (let i = 0; i < IRON.layers; i++) {
      digOut(x, z);
      expect(ironNow(x, z)).toBeLessThan(last);
      last = ironNow(x, z);
    }
    expect(goneAt(x, z)).toBe(1);
    expect(last).toBeCloseTo(k * STAIN, 5);
    const b = new Uint8Array(DUG_SIDE * DUG_SIDE);
    dugBytes(b);
    expect(b.includes(255)).toBe(true);
    resetDug();
    dugBytes(b);
    expect(b.some((v) => v)).toBe(false);
  });
});
