// The twelve windows as numbers (world/mira-panes.ts).
import { describe, expect, it } from 'vitest';
import { FIRST_WORD as F, MIRA_LIGHT as M, OPENING, TEST_FIRE as T } from '../../src/config/tuning';
import { brightness, litNow, litSet, nearest, newPanes, paneAz, setLit, stepPanes } from '../../src/world/mira-panes';

const DT = 1 / 60;
const step = (p: ReturnType<typeof newPanes>, secs: number): void => {
  for (let t = 0; t < secs; t += DT) stepPanes(p, DT);
};

describe('which windows are lit', () => {
  it('3, 6, 9 and 12 different ones, each set part of the next', () => {
    let before: number[] = [];
    for (const n of [3, 6, 9, 12]) {
      const s = litSet(n);
      expect(new Set(s).size).toBe(n);
      expect(s).toHaveLength(n);
      expect(before.every((i) => s.includes(i))).toBe(true);
      before = s;
    }
  });
  it('three stand round the whole ship: no gap over 120 degrees', () => {
    const a = litSet(3).map((i) => 15 + 30 * i), gaps = a.map((v, i) => (a[(i + 1) % 3] - v + 360) % 360);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(120);
  });
  it('finds the ones that face the camera', () => {
    expect(nearest(paneAz(0)).slice(0, 3).sort((a, b) => a - b)).toEqual([0, 1, 11]);
    expect(nearest(paneAz(5), [0, 4, 8])[0]).toBe(4);
  });
});

describe('how they come on', () => {
  it('new ones one after another, the others stay', () => {
    const p = newPanes();
    setLit(p, litSet(3), 0.01, 0);
    step(p, 0.1);
    setLit(p, litSet(6));
    step(p, M.paneIn);
    const fresh = [2, 6, 10].map((i) => p.on[i]);
    expect(p.on[0]).toBe(1);
    expect(fresh[0]).toBeGreaterThan(fresh[1]);
    expect(fresh[1]).toBeGreaterThan(fresh[2]);
    step(p, 0.3);
    expect(litNow(p).every((i) => p.on[i] === 1)).toBe(true);
  });
  it('all but one sink together, slowly, and come back one by one in the order of the list', () => {
    const p = newPanes();
    setLit(p, litSet(12), 0.01, 0);
    step(p, 0.1);
    setLit(p, [5], T.sink / 1000);
    step(p, T.sink / 2000);
    for (const i of litSet(12)) expect(p.on[i]).toBeCloseTo(i === 5 ? 1 : 0.5, 1);
    step(p, T.sink / 2000 + 0.1);
    expect(litSet(12).filter((i) => p.on[i] > 0)).toEqual([5]);
    const order = nearest(paneAz(5)), seen: number[] = [];
    setLit(p, order, M.paneIn, T.one / 1000);
    for (let t = 0; t < 6; t += DT) {
      stepPanes(p, DT);
      for (const i of order) if (p.on[i] > 0 && !seen.includes(i)) seen.push(i);
    }
    expect(seen).toEqual(order);
    expect(order[0]).toBe(5);
    // the last is lit before Mira speaks again
    expect(T.refill + 10 * T.one + 1000 * M.paneIn).toBeLessThan(T.burn + T.sputter);
  });
  it('a hesitation holds back one window for 0.4 s', () => {
    const p = newPanes();
    setLit(p, litSet(3), 0.01, 0);
    step(p, 0.1);
    p.late = 4;
    const full = M.speak[0] + M.speak[1], at = (t: number): number[] => litSet(3).map((i) => brightness(p, i, 1, t)[0]);
    expect(at(0.39)).toEqual([full, M.silent, full].map((v) => expect.closeTo(v, 5)));
    expect(at(0.6)).toEqual([full, full, full].map((v) => expect.closeTo(v, 5)));
  });
  it('coming on is a larger step than breathing: the glow is there when she only rests', () => {
    const p = newPanes();
    setLit(p, [0], 0.01, 0);
    step(p, 0.1);
    expect(brightness(p, 1, 1, 9)).toEqual([0, 0]);
    expect(brightness(p, 0, 0, 9)).toEqual([expect.closeTo(M.silent, 5), expect.closeTo(M.glowSilent, 5)]);
    expect(brightness(p, 0, 1, 9)[1]).toBeCloseTo(M.glowSpeak[0] + M.glowSpeak[1], 5);
  });
});

describe('the pace of the first word (FIRST_WORD)', () => {
  it('comes at most 2.6 s after the power, and makes the opening at most 2 s longer', () => {
    const before = F.easeMost + F.swellUp + F.swellDown + F.dark;
    expect(before).toBeLessThanOrEqual(2600);
    expect(before - 1300).toBeLessThanOrEqual(2000); // it waited 1.3 s before
    expect(F.breathe).toBeLessThan(OPENING.afterFirstWord); // the breath fits into the pause that was there
  });
});
