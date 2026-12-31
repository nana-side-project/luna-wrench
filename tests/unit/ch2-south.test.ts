// 2-4 as numbers: what the relay sees from where, that the button never promises what the press does not do, the looks to the far end and
// back, and that her words are the script's (docs/design/ch2-parts/south.md 11).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLLIDERS as SOUTH } from '../../src/areas/south';
import * as L from '../../src/chapters/ch2/south/lines';
import { SPOTS, SPOT_ORDER, kept, loadRelay, loadTrail, resetKept, saveRelay, saveTrail, standOf, TOP } from '../../src/chapters/ch2/south/kept';
import { MOVE } from '../../src/config/tuning';
import { losTest } from '../../src/game/los';
import { allThree, relaySees } from '../../src/game/relay-sees';
import { heightAt } from '../../src/world/terrain';
import { rowWays } from '../../src/world/valley-rows';

const sees = (x: number, z: number, up = 0): string => relaySees(x, z, up).hit.map((h) => +h.clear).join('');
const way = rowWays('out')[0]!;
const at = (s: number) => way.find((p) => p.s >= s)!;
/** The crest of the front ridge sees all three too, but its collider keeps him off it. */
const barred = (x: number, z: number): boolean => SOUTH.some((c) => {
  if (c.id !== 'frontRidge' || c.kind !== 'capsule') return false;
  const dx = c.bx - c.ax, dz = c.bz - c.az, t = Math.min(1, Math.max(0, ((x - c.ax) * dx + (z - c.az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - c.ax - dx * t, z - c.az - dz * t) < c.r + MOVE.bodyRadius;
});

describe('what the relay sees', () => {
  it('at five places: ship, valley, far end', () => {
    expect(sees(0, 40)).toBe('100');
    expect(sees(18, 103)).toBe('101');
    expect(sees(20, 115)).toBe('011');
    expect(sees(18, 108)).toBe('111');
    expect(sees(-8, 128)).toBe('010');
  });
  it('all three only on top of the hill', () => {
    let n = 0, far = 0;
    // every metre round the hill and the ridge, every seventh elsewhere
    for (let x = -127; x <= 127; x++) for (let z = -127; z <= 127; z++) {
      if (!(x > -14 && x < 42 && z > 88) && (x % 7 || z % 7)) continue;
      if (Math.hypot(x, z) > 127.5 || !allThree(relaySees(x, z)) || barred(x, z)) continue;
      n++;
      far = Math.max(far, Math.hypot(x - 18, z - 109));
    }
    expect(n).toBeGreaterThanOrEqual(50);
    expect(n).toBeLessThanOrEqual(90);
    expect(far).toBeLessThanOrEqual(10);
  }, 60000);
  it('in the saddle neither ship nor valley, and from a jump there all three', () => {
    for (const s of [114, 115, 116]) expect(sees(at(s).x, at(s).z).slice(0, 2), String(s)).toBe('00');
    for (const s of [118, 119, 120]) expect(sees(at(s).x, at(s).z, 2.25), String(s)).toBe('111');
  });
  it('the word on the button, the press and the save ask the same question', () => {
    let seed = 7, solved = 0;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2000; i++) {
      const top = i % 2 === 0, x = top ? 18 + (rnd() - 0.5) * 34 : (rnd() - 0.5) * 240, z = top ? 109 + (rnd() - 0.5) * 34 : (rnd() - 0.5) * 240;
      const offer = relaySees(x, z), word = allThree(offer) ? L.ACT.set : L.ACT.try;
      expect(standOf({ x: offer.x, z: offer.z, yaw: 0 }) !== null).toBe(word === L.ACT.set);
      if (word === L.ACT.set) solved++;
    }
    expect(solved).toBeGreaterThan(50);
  });
});

describe('far looks', () => {
  const free = (a: [number, number, number], b: [number, number, number]) => losTest(...a, ...b, undefined, undefined, 1, 0);
  it('the glint of the old mirror is seen from beside the relay', () => {
    for (const [x, z] of [[17, 109], [14, 107], [20, 110], [18, 112]] as const) expect(free([x, heightAt(x, z) + 2.4, z], [-19, 4, 239.2]).clear, `${x},${z}`).toBe(true);
  });
  it('her windows are seen from the last picture', () => {
    const hit = free([-21, 7.2, 246], [-0.3, 8.4, 1.2]);
    expect(hit.clear).toBe(true);
  });
});

describe('saves', () => {
  it('come back as they were', () => {
    resetKept();
    Object.assign(kept, { mast: true, line: 3, tries: 4, kinds: [1, 5], best: 2, jumped: true });
    const r = JSON.parse(JSON.stringify(saveRelay())) as unknown, t = JSON.parse(JSON.stringify(saveTrail())) as unknown, was = JSON.stringify(kept);
    loadRelay(r);
    loadTrail(t);
    expect(JSON.stringify(kept)).toBe(was);
    Object.assign(kept, { relay: { ...TOP }, line: 5, spot: 'trench', far: 70 });
    const r2 = saveRelay(), t2 = saveTrail(), w2 = JSON.stringify(kept);
    loadRelay(r2);
    loadTrail(t2);
    expect(JSON.stringify(kept)).toBe(w2);
  });
  it('nonsense is the beginning', () => {
    for (const d of [null, 5, 'x', [], { relay: { x: 0, z: 0 }, line: 99, kinds: 'a', mast: 1 }, { relay: { x: 'a' } }]) {
      loadRelay(d);
      loadTrail({ spot: 'moon', far: -3 });
      expect(kept).toMatchObject({ relay: null, mast: false, line: 0, spot: 'hill', far: 0 });
    }
    loadTrail({ spot: 'rim' }); // no relay, no valley
    expect(kept.spot).toBe('hill');
  });
  it('the places where he comes back can be stood on', () => {
    for (const k of SPOT_ORDER) {
      const s = SPOTS[k];
      if (!s) continue;
      const e = 0.6, slope = Math.max(Math.abs(heightAt(s.x + e, s.z) - heightAt(s.x - e, s.z)), Math.abs(heightAt(s.x, s.z + e) - heightAt(s.x, s.z - e))) / (2 * e);
      expect(slope, k).toBeLessThan(0.45);
    }
    expect(standOf(TOP)).not.toBeNull();
  });
});

it('her words are the script, letter for letter', () => {
  const script = readFileSync('docs/design/story-script.md', 'utf8');
  for (const w of [...L.WAY, L.REACHED, L.SMALL_STEPS, L.DARK_IS_FINE]) expect(script, w).toContain(w);
});
