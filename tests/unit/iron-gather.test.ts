// The iron Bolt gathers (game/iron.ts) and the coarse map of the dug ground (world/iron-dug.ts).
import { beforeEach, describe, expect, it } from 'vitest';
import { IRON } from '../../src/config/tuning';
import { beginPour, endPour, iron, kit, known, loadIron, onIron, pour, pourShare, resetIron, saveIron, spend, stepPour, takeUp } from '../../src/game/iron';
import { STREAKS, ironAt } from '../../src/world/iron';
import { darkUnder, decodeDug, digOut, dugAt, encodeDug, ironLeft, resetDug, richAt } from '../../src/world/iron-dug';

/** A place well inside dark sand, on the first streak. */
const dark = ((): { x: number; z: number } => {
  for (const [a] of STREAKS)
    for (let d = 7; d < 30; d += 0.25) {
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (richAt(x, z) === 1) return { x, z };
    }
  throw new Error('no dark sand');
})();
beforeEach(() => {
  resetIron();
  resetDug();
  kit.cap = IRON.cap;
});

describe('amounts', () => {
  it('the back takes what it has room for, and no more', () => {
    expect(known()).toBe(false);
    expect(takeUp(4, 0, 0)).toBe(4);
    expect(known()).toBe(true);
    expect(takeUp(100, 0, 0)).toBe(kit.cap - 4);
    expect(takeUp(4, 0, 0)).toBe(0);
    expect(iron.back).toBe(kit.cap);
    kit.cap = 100; // a larger basket
    expect(takeUp(4, 0, 0)).toBe(4);
  });
  it('any amount pours in the time it is given, faster and faster, and no grain is lost', () => {
    for (const load of [1, 7, 40, 1900])
      for (const [dt, secs] of [[1 / 60, 1], [0.05, 1.6], [0.25, 1.3]] as const) {
        resetIron();
        kit.cap = 2000;
        takeUp(load, 0, 0);
        let t = 0;
        expect(beginPour(secs)).toBe(true);
        while (pour.on && t < 5) {
          stepPour(dt);
          t += dt;
          expect(iron.back + iron.ship).toBe(load);
          expect(Number.isInteger(iron.back)).toBe(true);
        }
        expect(t).toBeLessThanOrEqual(secs + dt + 1e-9);
        expect(t).toBeGreaterThan(secs - dt - 1e-9);
        expect([iron.back, iron.ship, iron.given]).toEqual([0, load, load]);
      }
    expect(pourShare(0.6, 1) - pourShare(0.5, 1)).toBeGreaterThan(pourShare(0.4, 1) - pourShare(0.3, 1));
  });
  it('ends by itself after as many grains as are wanted: the rest stays his', () => {
    takeUp(38, 0, 0);
    beginPour(1.6, 24);
    while (pour.on) stepPour(0.05);
    expect([iron.back, iron.ship, iron.pours]).toEqual([14, 24, 1]);
  });
  it('letting go stops it there; the next hold begins with what is left', () => {
    takeUp(40, 0, 0);
    const ends: { n: number; all: boolean; first: boolean }[] = [];
    const off = onIron('pourEnd', (e) => ends.push(e));
    beginPour();
    for (let i = 0; i < 10; i++) stepPour(0.06);
    endPour();
    const left = iron.back;
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(40);
    expect(stepPour(0.5)).toBe(0);
    expect(iron.back).toBe(left);
    beginPour();
    expect(pour.whole).toBe(left);
    while (pour.on) stepPour(0.1);
    expect(iron.ship).toBe(40);
    expect(ends).toEqual([{ n: 40 - left, all: false, first: true }, { n: left, all: true, first: false }]);
    expect(beginPour()).toBe(false);
    off();
  });
  it('the ship pays a price only when it has it', () => {
    takeUp(20, 0, 0);
    beginPour();
    stepPour(9);
    expect(spend(21)).toBe(false);
    expect(spend(NaN)).toBe(false);
    expect(spend(12)).toBe(true);
    expect([iron.ship, iron.given]).toEqual([8, 20]);
  });
  it('saves, and reads anything', () => {
    takeUp(30, 0, 0);
    beginPour();
    stepPour(9);
    takeUp(5, 0, 0);
    const s = JSON.parse(JSON.stringify(saveIron())), was = { ...iron };
    resetIron();
    loadIron(s);
    expect({ ...iron }).toEqual(was);
    for (const bad of [null, 'x', 7, [], {}, { back: -4, ship: null, given: 'a' }, { back: Infinity, ship: NaN }]) {
      loadIron(bad);
      expect([iron.back, iron.ship, iron.given]).toEqual([0, 0, 0]);
      expect(iron.id).not.toBe('');
    }
    loadIron({ back: 1e6, ship: 3.7 });
    expect([iron.back, iron.ship, iron.given]).toEqual([kit.cap, 3, 3]);
  });
});

describe('dug ground', () => {
  it('a place gives a few scoops, then it is empty; pale soil gives nothing', () => {
    for (let i = 0; i < IRON.layers; i++) expect(digOut(dark.x, dark.z)).toBe(1);
    expect(digOut(dark.x, dark.z)).toBe(0);
    expect(ironLeft(dark.x, dark.z)).toBe(false);
    expect(darkUnder(dark.x, dark.z)).toBe(true); // still dark: still no miss
    let pale = 0;
    for (let x = 20; x < 90 && !pale; x += 3) if (ironAt(x, 33) === 0 && richAt(x, 33) === 0) pale = x;
    expect(digOut(pale, 33)).toBe(0);
    expect(darkUnder(pale, 33)).toBe(false);
    expect(digOut(5000, 0)).toBe(0);
  });
  it('comes back from its text the same, and small', () => {
    expect(encodeDug()).toBe('');
    for (const [a] of STREAKS) for (let d = 6; d < 40; d += 0.4) digOut(Math.cos(a) * d, Math.sin(a) * d);
    const t = encodeDug(), probe = (): number[] => STREAKS.flatMap(([a]) => Array.from({ length: 90 }, (_, i) => dugAt(Math.cos(a) * i * 0.45, Math.sin(a) * i * 0.45)));
    const was = probe();
    expect(was.some((v) => v > 0)).toBe(true);
    expect(t.length).toBeLessThan(8000);
    resetDug();
    expect(decodeDug(t)).toBe(true);
    expect(probe()).toEqual(was);
    expect(encodeDug()).toBe(t);
  });
  it('a damaged map is untouched ground', () => {
    digOut(dark.x, dark.z);
    const t = encodeDug();
    for (const bad of ['%%%', '////////', t.slice(0, 1), btoa('\x80'), btoa('\xff\xff\xff\x7f')]) {
      decodeDug(bad);
      expect(dugAt(dark.x, dark.z), bad).toBe(0);
    }
  });
});
