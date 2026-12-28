// The signs that he was awake before the game begins (docs/design/second-waking.md): the days they speak of, and the seconds they take.
import { describe, expect, it } from 'vitest';
import { FALL_TAU } from '../../src/config/landing';
import { NIGHT, OPENING as O } from '../../src/config/tuning';

/** The Moon's clock as the game shows it: day 6:00 to 18:00 in 0..0.8 of tau, night in the rest; 24 of its hours are 29.5 days. */
const hours = (tau: number): number => (tau < 0.8 ? 6 + (tau / 0.8) * 12 : 18 + ((tau - 0.8) / 0.2) * 12), days = (h: number): number => (h * 29.5) / 24;

describe('the days before', () => {
  it('he worked for five and a half days, and lay still for the fourteen his sight tells of', () => {
    const landed = hours(FALL_TAU), stopped = 18 + 37 / 60, woke = 24 + 6;
    expect(landed).toBeCloseTo(14.1, 1);
    expect(days(stopped - landed)).toBeCloseTo(5.56, 1);
    expect(Math.round(days(woke - stopped))).toBe(14);
    expect(days(woke - stopped)).toBeCloseTo(14, 1);
  });
});
describe('the night after the crash', () => {
  const total = NIGHT.dark[0] + NIGHT.secs * 1000 + NIGHT.dark[1];
  it('is 5.8 s from the blow to the first press, its night no shorter than 1.6 s', () => {
    expect(total).toBeCloseTo(5800);
    expect(NIGHT.night[1] - NIGHT.night[0]).toBeGreaterThanOrEqual(1.6 - 1e-9);
    expect(NIGHT.dawn[1]).toBeLessThan(NIGHT.secs - 0.4); // it stands still at the end
  });
  it('its three stills lie in the evening, the night and the morning', () => {
    const [a, b, c] = NIGHT.stills;
    expect(a).toBeLessThan(NIGHT.dusk[0]);
    expect(b).toBeGreaterThan(NIGHT.night[0]);
    expect(b).toBeLessThan(NIGHT.night[1]);
    expect(c).toBeGreaterThan(NIGHT.dawn[1]);
  });
  it('makes the opening half a second longer, and no more', () => {
    // 2600 of black after the blow, and 3500, 1500, 3000 and 800 of standing still, before there was a night
    expect(total - 2600 + (O.afterSitUp - 3500) + (O.afterTitle - 1500) + (O.afterLook + O.end - 3800)).toBeLessThanOrEqual(500);
  });
});
