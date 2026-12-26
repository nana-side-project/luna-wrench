import { describe, expect, it } from 'vitest';
import { HOLES, PLATES } from '../../src/config/ship';
import { SPACE_SHOTS } from '../../src/config/space';
import { needOf } from '../../src/game/holds';
import { carriesInArms } from '../../src/game/carry';
import { S } from '../../src/game/state';

describe('what the healing ship is built on', () => {
  it('has a hole for every plate, within the 24 bits of the save', () => {
    expect(HOLES.length * PLATES.each).toBe(PLATES.all);
    expect(PLATES.all).toBeLessThanOrEqual(24);
    for (const [a0, a1, y0, y1] of HOLES) {
      expect(a1).toBeGreaterThan(a0);
      expect(y1).toBeGreaterThan(y0);
    }
  });
  it('gives every shot in space a time', () => {
    for (const s of Object.values(SPACE_SHOTS)) expect(s.secs).toBeGreaterThan(1);
  });
  it('asks one place for a hold and for his arms', () => {
    expect(needOf('dig')).toBeGreaterThan(0);
    expect(needOf('install')).toBeGreaterThan(needOf('dig'));
    S.carry = true;
    expect(carriesInArms()).toBe(true);
    S.carry = false;
    expect(carriesInArms()).toBe(false);
  });
});
