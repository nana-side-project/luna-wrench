// The first iron, in line: which step follows from which amounts, what becomes of every save, how many plates are on the
// ship, and how long the button is held (docs/design/healing-ship/build.md, sections 2.3, 3 and 5).
import { beforeEach, describe, expect, it } from 'vitest';
import { HOLDS, LINE, PLATE_AT } from '../../src/config/line';
import { PLATES } from '../../src/config/ship';
import { mendCh1 } from '../../src/game/ch1-save';
import { fit, fitClear, fitFrom, fitPress, fitRest, fitTo, giveSecs, needOf, newPress, scooped } from '../../src/game/holds';
import { iron, loadIron, notSpent } from '../../src/game/iron';
import { countBits, fillPlates, lineStep, linedOf, plateCount, sealLack, tearPlates, type Amounts } from '../../src/game/line-rules';
import type { SaveData } from '../../src/game/puzzle';
import { fresh } from '../../src/game/state';
import { canMakeAny, loadTools, make, resetTools } from '../../src/game/tools';

const a = (o: Partial<Amounts> = {}): Amounts => ({ given: 0, toolAt: 0, back: 0, up: false, made: 0, ...o });
const tool = (o: Partial<Amounts> = {}): Amounts => a({ given: 12, toolAt: 12, up: true, made: 1, ...o });

describe('the step', () => {
  it('follows from the amounts, one after the other', () => {
    expect(lineStep(a())).toBe('dig');
    expect(lineStep(a({ back: 11 }))).toBe('dig');
    expect(lineStep(a({ back: 12 }))).toBe('bring');
    expect(lineStep(a({ given: 5, back: 3 }))).toBe('dig');
    expect(lineStep(a({ given: 5, back: 7 }))).toBe('bring');
    expect(lineStep(a({ given: 12 }))).toBe('raise');
    expect(lineStep(a({ given: 12, back: 40 }))).toBe('raise');
    expect(lineStep(a({ given: 12, up: true }))).toBe('open');
    expect(lineStep(tool())).toBe('comb');
    expect(lineStep(tool({ back: 35 }))).toBe('comb');
    expect(lineStep(tool({ back: 36 }))).toBe('seal');
    expect(lineStep(tool({ given: 35, back: 1 }))).toBe('seal');
    expect(lineStep(tool({ given: 36 }))).toBeNull();
  });
  it('lets him bring it in parts: once some is given it is due again as soon as he has the rest', () => {
    const t = tool({ given: 22, back: 13 });
    expect(sealLack(t)).toBe(14);
    expect(lineStep(t)).toBe('comb');
    expect(lineStep({ ...t, back: 14 })).toBe('seal');
  });
  it('asks no more than his first back holds', () => {
    expect(LINE.comb).toBeLessThanOrEqual(40);
    expect(LINE.comb - LINE.seal).toBeGreaterThanOrEqual(12); // for the first throw
    expect(LINE.plates.at(-1)).toBe(LINE.seal);
  });
  it('never sends him back while he pours', () => {
    let last = 'seal';
    for (let n = 0; n <= 24; n++) last = lineStep(tool({ given: 12 + n, back: 36 - n })) ?? 'done';
    expect(last).toBe('done');
    for (let n = 1; n < 24; n++) expect(lineStep(tool({ given: 12 + n, back: 36 - n }))).toBe('seal');
  });
});

/** As they come out of the storage. */
const save = (o: Partial<SaveData>, knows = true): SaveData => {
  const { lined: _l, ...s } = fresh();
  return mendCh1(JSON.parse(JSON.stringify({ ...s, phase: 'play', opened: true, ...(knows ? { lined: 0 } : {}), ...o })) as SaveData);
};
describe('what becomes of a save', () => {
  it('a new one', () => {
    expect(linedOf(save({ p: 1 }), 0)).toBe(0);
    expect(linedOf(save({ p: 1, rw: true, phase: 'reward' }), 0)).toBe(0);
    expect(linedOf(save({ p: 2, gather: true }), 0)).toBe(0);
    expect(linedOf(save({ p: 2, gather: true }), 1)).toBe(0); // the tool is made, the tear still open
    expect(linedOf(save({ p: 2, gather: true, lined: 1 }), 1)).toBe(1); // closed in the last view: puzzle 2 at once
    expect(linedOf(save({ p: 2, lined: 1 }), 1)).toBe(1);
    expect(linedOf(save({ p: 4, lined: 1 }), 5)).toBe(1);
    expect(linedOf(save({ p: 3, lined: 2 }), 0)).toBe(2);
  });
  it('one from before the line', () => {
    expect(linedOf(save({ p: 1 }, false), 0)).toBe(0);
    expect(linedOf(save({ p: 2, gather: true }, false), 0)).toBe(0); // enters it at its step
    expect(linedOf(save({ p: 2, gather: true }, false), 1)).toBe(2);
    expect(linedOf(save({ p: 2 }, false), 0)).toBe(2);
    expect(linedOf(save({ p: 2, rw: true }, false), 0)).toBe(2);
    expect(linedOf(save({ p: 3, gather: true }, false), 0)).toBe(2);
    expect(linedOf(save({ p: 4, gather: true }, false), 4)).toBe(2);
    expect(linedOf(save({ p: 4, done: true }, false), 0)).toBe(2);
  });
  it('one that cannot be read is an older one', () => {
    expect(linedOf(save({ p: 3, lined: 'x' as unknown as number }), 0)).toBe(2);
    expect(linedOf(save({ p: 3, lined: 0 }), 0)).toBe(2); // past the place all the same
  });
});

describe('a save whose tools cannot be read', () => {
  it('leaves him the price of the first one', () => {
    loadTools('x');
    loadIron({ given: 36, ship: 0, back: 8, toolAt: 12 });
    const w = { chapter: 1, parts: 1, line: true };
    notSpent();
    expect(iron.ship).toBe(36);
    loadTools({ up: true });
    expect(canMakeAny(w) && make('width', w)).toBe(true);
    expect(iron.toolAt).toBe(36);
    resetTools();
  });
});

describe('the plates', () => {
  it('close the tear in the line: the first with the bench, the others at 8, 16 and 24', () => {
    expect(tearPlates(a({ given: 11 }))).toBe(0);
    expect(tearPlates(a({ given: 12 }))).toBe(1);
    expect([12, 19, 20, 28, 35, 36].map((given) => tearPlates(tool({ given })))).toEqual([1, 1, 2, 3, 3, 4]);
    expect(PLATES.each).toBe(1 + LINE.plates.length);
  });
  it('after it: by the iron, or by the first four good hand-ins, whichever are more', () => {
    expect(plateCount(0, 0)).toBe(4);
    expect([36, 59, 60, 199, 200, 499, 500, 1000, 1700, 2600, 3800, 5200, 6800, 8600, 10500, 1e6].map((n) => plateCount(n, 0))).toEqual([4, 4, 5, 5, 6, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 15]);
    expect([1, 2, 3, 4, 5, 90].map((g) => plateCount(36, g))).toEqual([5, 6, 7, 8, 8, 8]);
    expect(plateCount(200, 3)).toBe(7); // not both together
    expect(plateCount(1000, 3)).toBe(8);
    expect(PLATE_AT.given.every((n, i) => !i || n > PLATE_AT.given[i - 1]!)).toBe(true);
  });
  it('are one number of 24 bits: filled in the order of the table, and none is taken away', () => {
    expect(fillPlates(0, 4)).toBe(0b1111);
    expect(fillPlates(0b1111 | (1 << 9), 6)).toBe(0b11111 | (1 << 9));
    expect(fillPlates(0b111111, 2)).toBe(0b111111);
    expect(fillPlates(0, 99)).toBe(2 ** 24 - 1);
    expect(countBits(2 ** 24 - 1)).toBe(24);
    for (const bad of [undefined, null, 'x', -1, 1.5, NaN, {}]) expect(fillPlates(bad, 5)).toBe(0b11111);
    expect(fillPlates(2 ** 30 + 1, 0)).toBe(1);
  });
});

describe('the holds', () => {
  beforeEach(() => {
    resetTools();
    newPress();
    fitClear();
  });
  it('dark sand: he gets into it, and every press begins anew', () => {
    const secs = [0, 1, 2, 3, 4, 5].map(() => {
      const s = needOf('dig', true);
      scooped();
      return s;
    });
    expect(secs).toEqual([0.7, 0.7, 0.6, 0.55, 0.55, 0.55]);
    newPress();
    expect(needOf('dig', true)).toBe(0.7);
    expect(needOf('dig')).toBe(0.85);
  });
  it('the teeth are felt on both, and not on a part', () => {
    for (const [lv, k] of [[1, 0.8], [2, 0.65], [3, 0.5]] as const) {
      loadTools({ up: true, lv: { teeth: lv } });
      expect(needOf('dig')).toBeCloseTo(0.85 * k);
      expect(needOf('dig', true)).toBeCloseTo(0.7 * k);
      expect(needOf('install')).toBe(2.4);
    }
  });
  it('handing in: a little is quick, a full back takes its time, and in the line both do', () => {
    expect(giveSecs(1, 40)).toBeCloseTo(1, 1);
    expect(giveSecs(20, 40)).toBeCloseTo(1.3);
    expect(giveSecs(40, 40)).toBeCloseTo(1.6);
    expect(giveSecs(1e4, 40)).toBeCloseTo(1.6);
    expect(giveSecs(12, 40, true)).toBeCloseTo(1.6);
  });
  it('a part: it sits, three fastenings hold and stay, then the last turn', () => {
    const heard: (number | null)[] = [];
    for (let t = 0.1; t < 1.5; t += 0.1) heard.push(fitTo(t));
    expect(heard.filter((n) => n !== null)).toEqual([0, 1, 2]);
    expect(fit).toMatchObject({ marks: 2, on: true });
    fitRest(); // he lets go
    expect(fit).toEqual({ marks: 2, on: false, t: 1.4 });
    expect(fitFrom()).toBe(1.4);
    expect(fitTo(1.5)).toBeNull(); // he goes on from there
    expect(fitTo(2)).toBe(3);
    expect(fitTo(HOLDS.fit.all)).toBeNull();
    fitClear();
    expect([fit.marks, fitFrom()]).toEqual([0, 0]);
    // he leans into it as it sits, with every fastening and at the end, and not between
    expect([0.5, 0.9, 1.4, 1.9, 2.4].map(fitPress)).toEqual([1, 1, 1, 1, 1]);
    expect([0, 0.3, 1.15].map(fitPress)).toEqual([0, 0, 0]);
    // a slow frame passes two of them
    expect(fitTo(1.45)).toBe(2);
  });
});
