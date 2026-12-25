// Bolt's sight (ui/robot-view-timing.ts): the eyes, the lens, the self-check and where the lines may go.
import { describe, expect, it } from 'vitest';
import { OPENING as O } from '../../src/config/tuning';
import { BLUR, WAKE, checkRow, eyeRect, labelX, sightRect, sleepEyes, wakeBlur, wakeEyes } from '../../src/ui/robot-view-timing';

const NO = { l: 0, r: 0, t: 0, b: 0 };
/** Press to sitting up, and to the camera leaving his eyes (story/opening.ts). */
const SIT = O.peek + O.peekGap + O.lidsOpen + O.afterEyes, LEAVE = SIT + O.afterSitUp + O.tilt;

describe("Bolt's sight", () => {
  it('makes the opening at most 1.5 s longer', () => {
    expect(LEAVE - 9230).toBeLessThanOrEqual(1500);
  });
  it('wakes from black: closed, a sleepy look, closed again, then open for good', () => {
    expect(wakeEyes(0)).toEqual({ line: 0, open: [0, 0], grow: 0 });
    expect(wakeEyes(900).open[0]).toBeGreaterThan(0.25);
    expect(wakeEyes(1250).open).toEqual([0, 0]);
    const two = wakeEyes(1900);
    expect(two.open).toEqual([1, 1]);
    expect(two.grow).toBe(0);
    expect(wakeEyes(3000)).toEqual({ line: 1, open: [1, 1], grow: 1 });
  });
  it('the lens hunts once and ends sharp before the first line passes', () => {
    expect(wakeBlur(0)).toBe(BLUR.asleep);
    expect(wakeBlur(WAKE.focus[1])).toBeCloseTo(BLUR.near);
    expect(wakeBlur(WAKE.focus[2])).toBeCloseTo(BLUR.over);
    expect(wakeBlur(WAKE.focus[3])).toBe(0);
    expect(checkRow(WAKE.focus[3], 0, 2).ok).toBe(0);
  });
  it('every line passes; the shy one last of all, and still before he has sat up', () => {
    const when = (i: number): number => {
      let t = 0;
      while (checkRow(t, i, 2).ok < 1) t += 10;
      return t;
    };
    const all = [0, 1, 2, 3].map(when);
    expect(Math.max(...all)).toBe(all[2]);
    expect(all[2]).toBeLessThan(SIT + 1000);
    expect(checkRow(9e3, 2, 2)).toEqual({ show: 1, ok: 1, shy: true });
  });
  it('sleep ends black, the left eye going out before the right', () => {
    expect(sleepEyes(0)).toEqual({ grow: 1, open: [1, 1], line: 1 });
    const e = sleepEyes(0.7);
    expect(e.open[0]).toBe(0);
    expect(e.open[1]).toBeGreaterThan(0.1);
    expect(sleepEyes(1)).toEqual({ grow: 0, open: [0, 0], line: 0 });
  });
  it('two separate eyes grow into the whole screen on every screen', () => {
    for (const [W, H] of [[844, 390], [667, 375], [1280, 720], [390, 844]] as const) {
      const l = eyeRect(-1, 1, 0, W, H), r = eyeRect(1, 1, 0, W, H);
      expect(l.x).toBeGreaterThan(0);
      expect(l.x + l.w).toBeLessThan(r.x);
      expect(l.x + l.w / 2 + r.x + r.w / 2).toBeCloseTo(W);
      for (const s of [-1, 1]) expect(eyeRect(s, 1, 1, W, H)).toMatchObject({ x: 0, y: 0, w: W, h: H });
    }
  });
  it('the corners keep inside the notch and outside the HUD boxes', () => {
    expect(sightRect(844, 390, NO)).toMatchObject({ x: 8, y: 7, w: 828, h: 376 });
    const n = sightRect(844, 390, { l: 47, r: 47, t: 0, b: 21 });
    expect(n.x).toBe(39);
    expect(n.y + n.h).toBe(390 - 16);
    // the rounded corner passes outside a button at 16 / 12 px
    const d = 16 * (1 - Math.SQRT1_2);
    expect(8 + d < 16 || 7 + d < 12).toBe(true);
  });
  it('a label goes to the left when there is no room on the right', () => {
    expect(labelX(400, 20, 60, 800)).toEqual({ x: 432, side: 1 });
    expect(labelX(760, 20, 60, 800)).toEqual({ x: 728, side: -1 });
  });
});
