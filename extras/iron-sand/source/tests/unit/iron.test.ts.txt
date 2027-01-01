import { describe, expect, it } from 'vitest';
import { FILINGS, P1 } from '../../src/config/tuning';
import { FILING_LIFE, REPLY_EVERY, replyLevel, risen } from '../../src/fx/beats';
import { IRON_HALF, OTHER_SCARS, PATCHES, PUMP_SCARS, STREAKS, ironAt, ironOld, mayBeIron } from '../../src/world/iron';
import { P4, PHOTO_DIR, RABBIT, SHADOWZ, T2, VIEW, type GP } from '../../src/world/layout';

const P3 = { x: -55.64, z: -33.87 };
/** The most dark sand within r of a place, by a half-metre grid. */
const most = (p: GP, r: number, at = ironAt): number => {
  let m = 0;
  for (let x = -r; x <= r; x += 0.5) for (let z = -r; z <= r; z += 0.5) if (Math.hypot(x, z) <= r) m = Math.max(m, at(p.x + x, p.z + z));
  return m;
};

describe('dark iron sand', () => {
  it('is always the same, between 0 and 1, and nowhere outside its bounds', () => {
    for (let i = 0; i < 4000; i++) {
      const x = ((i * 37.7) % 240) - 120, z = ((i * 91.3) % 240) - 120, a = ironAt(x, z);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
      expect(ironAt(x, z)).toBe(a);
      if (!mayBeIron(x, z) || Math.abs(x) > IRON_HALF || Math.abs(z) > IRON_HALF) expect(a).toBe(0);
    }
  });
  it('lies in the streaks and the patches', () => {
    for (const [a, len] of STREAKS) expect(most({ x: Math.cos(a) * len * 0.5, z: Math.sin(a) * len * 0.5 }, 2)).toBeGreaterThan(0.8);
    for (const [x, z] of PATCHES) expect(most({ x, z }, 2, ironOld)).toBeGreaterThan(0.8);
  });
  it('does not lie beside an answer', () => {
    for (const p of [T2, P3, P4]) expect(most(p, 13)).toBeLessThan(0.05);
  });
  it('does not lie where it is cold and glitters, but for the hollow of the pump', () => {
    SHADOWZ.forEach((z, i) => {
      if (i !== 3) expect(most(z, z.r)).toBe(0);
    });
  });
  it("leaves the line of puzzle 1's photo to the pump's own scars", () => {
    for (let al = 8; al < 45; al += 1) {
      const p = { x: RABBIT.x + PHOTO_DIR.x * al, z: RABBIT.z + PHOTO_DIR.z * al };
      if (PUMP_SCARS.every((s) => Math.hypot(s.x - p.x, s.z - p.z) > 4)) expect(most(p, 1)).toBeLessThan(0.05);
    }
  });
});

describe('the scars where the pump bounced', () => {
  it('are three, dark, on the line of the photo, within reach from wherever it matches', () => {
    expect(PUMP_SCARS).toHaveLength(3);
    for (const s of PUMP_SCARS) {
      const dx = s.x - RABBIT.x, dz = s.z - RABBIT.z, al = dx * PHOTO_DIR.x + dz * PHOTO_DIR.z;
      expect(Math.abs(dx * PHOTO_DIR.z - dz * PHOTO_DIR.x)).toBeLessThan(1);
      expect(al).toBeGreaterThan(16);
      expect(al).toBeLessThan(36);
      expect(most(s, 0.6)).toBeGreaterThan(0.7);
    }
    expect(Math.min(...PUMP_SCARS.map((s) => Math.hypot(s.x - VIEW.x, s.z - VIEW.z)))).toBeLessThan(2);
  });
  it('lie so close that digging on the spot still finds the pump when the photo matched at its own place', () => {
    const d = PUMP_SCARS.map((s) => Math.hypot(s.x - VIEW.x, s.z - VIEW.z)).filter((m) => m >= P1.scarMin);
    expect(d).toHaveLength(2);
    for (const m of d) expect(m).toBeLessThan(6.5); // the pump's `hit`
  });
  it('do not give the place away: scars like them lie elsewhere, too', () => {
    expect(OTHER_SCARS.length).toBeGreaterThanOrEqual(4 * PUMP_SCARS.length);
    for (const s of OTHER_SCARS) expect(Math.min(...PUMP_SCARS.map((p) => Math.hypot(p.x - s.x, p.z - s.z)))).toBeGreaterThan(20);
  });
});

describe('small beats', () => {
  it('grains stand up and lie down again', () => {
    expect([risen(0), risen(FILING_LIFE)]).toEqual([0, 0]);
    expect(risen(FILINGS.up + FILINGS.stand / 2)).toBe(1);
  });
  it('the answer never goes out between its beats, and never flickers', () => {
    let last = replyLevel(0);
    for (let u = 0; u < 3 * REPLY_EVERY; u += 1 / 60) {
      const l = replyLevel(u);
      expect(l).toBeGreaterThan(0.3);
      expect(l).toBeLessThanOrEqual(1);
      expect(Math.abs(l - last)).toBeLessThan(0.2);
      last = l;
    }
  });
});
