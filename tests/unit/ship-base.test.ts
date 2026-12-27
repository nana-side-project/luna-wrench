import { describe, expect, it } from 'vitest';
import { HOLES, PLATES } from '../../src/config/ship';
import { SPACE_SHOTS } from '../../src/config/space';
import { carriesInArms, strapped, work } from '../../src/game/carry';
import { S } from '../../src/game/state';
import { tools } from '../../src/game/tools';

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
  it('asks one place for his arms', () => {
    S.carry = true;
    expect(carriesInArms()).toBe(true);
    S.carry = false;
    expect(carriesInArms()).toBe(false);
  });
  it('straps the part on the basket, but while he mends her', () => {
    tools.lv.basket = 1;
    expect(strapped()).toBe(false);
    S.carry = true;
    expect([strapped(), carriesInArms()]).toEqual([true, false]);
    work.at = true;
    expect([strapped(), carriesInArms()]).toEqual([false, true]);
    work.at = S.carry = false;
    tools.lv.basket = 0;
  });
});
