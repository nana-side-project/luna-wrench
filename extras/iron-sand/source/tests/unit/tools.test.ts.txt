// The tools of the workbench: the data against the plan's tables, what opens and what is shown, buying, the save, the
// clock of the faint reminder, the balls' grains, and the rake's part of the ground.
import { beforeEach, describe, expect, it } from 'vitest';
import { BENCH, REMIND, TOOLS, TOOL_IDS } from '../../src/config/tools';
import { newReminder, stepReminder } from '../../src/game/bench-reminder';
import { iron, kit, land, loadIron, onIron, pickUp, resetIron, room, saveIron, takeUp, toss } from '../../src/game/iron';
import { benchStage, canMakeAny, loadTools, madeCount, make, offers, onTools, raiseBench, resetTools, saveTools, shelfToCome, tools, valueOf, type Where } from '../../src/game/tools';
import { STREAKS } from '../../src/world/iron';
import { DUG_CELL, combedAt, decodeCombed, decodeDug, dug, dugAt, eachCombed, encodeCombed, encodeDug, rakeOut, resetDug, richAt } from '../../src/world/iron-dug';

const w = (parts: number, chapter = 1): Where => ({ chapter, parts });
const bank = (n: number): void => {
  iron.out += n;
  land(n);
};
const ready = (n: number): void => {
  bank(n);
  loadTools({ up: true });
};
const shown = (at: Where): string[] => offers(at).map((o) => `${o.id} ${o.state} ${o.price}`);
beforeEach(() => {
  resetTools();
  resetIron();
  resetDug();
});

describe('the data', () => {
  it('is table B: levels and sums by chapter', () => {
    const by = (ch: number): number[] => TOOL_IDS.flatMap((k) => TOOLS[k].levels.filter((l) => l.ch === ch).map((l) => l.price));
    const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
    expect([1, 2, 3, 5].map((c) => [by(c).length, sum(by(c))])).toEqual([[18, 10172], [4, 21000], [4, 27000], [3, 33000]]);
    expect(TOOL_IDS.flatMap((k) => TOOLS[k].levels.map((l) => l.price)).filter((p) => !p)).toHaveLength(2);
  });
  it('every level is better than the one before, dearer, and not earlier', () => {
    for (const k of TOOL_IDS) {
      let v = TOOLS[k].base, p = -1, when = 0;
      for (const l of TOOLS[k].levels) {
        expect(l.v, k).toBeGreaterThan(v);
        expect(l.price, k).toBeGreaterThan(p);
        const at = l.ch * 10 + (l.ch === 1 ? l.part : 0);
        expect(at, k).toBeGreaterThanOrEqual(when);
        v = l.v;
        p = l.price;
        when = at;
      }
    }
  });
});

describe('the bench', () => {
  it('a wreck after the first part, ready with the first iron, and it stands once he has put it together', () => {
    expect(benchStage(w(0))).toBe('none');
    expect(benchStage(w(1))).toBe('wreck');
    expect(raiseBench()).toBe(false);
    bank(BENCH.raiseAt - 1);
    expect(benchStage(w(1))).toBe('wreck');
    bank(1);
    expect(benchStage(w(1))).toBe('ready');
    expect(make('width', w(1))).toBe(false); // nothing is made at a wreck
    loadTools({ up: true });
    expect(benchStage(w(1))).toBe('up');
    iron.ship = 0; // spent or not, it stays
    expect(benchStage(w(1))).toBe('up');
  });
  it('shows three tools, and what he has made stays beside what is new', () => {
    ready(2000);
    expect(shown(w(1))).toEqual(['width can 12', 'basket can 90', 'throw can 150']);
    expect(shelfToCome(w(1))).toBe(TOOL_IDS.some((k) => TOOLS[k].ready && TOOLS[k].levels.some((l) => l.part > 1)));
    make('throw', w(1)); // any order
    make('basket', w(1));
    expect(shown(w(1)).some((t) => t.startsWith('pull'))).toBe(false);
    make('width', w(1));
    // the present comes to them; nothing he has bought is taken away
    expect(shown(w(1))).toEqual(['width can 260', 'basket can 520', 'throw can 700', 'pull can 0']);
    expect(shown(w(2))).toEqual(['width can 260', 'basket can 520', 'throw can 700', 'pull can 0']);
    expect(make('pull', w(1))).toBe(true);
    expect(shown(w(1))).toEqual(['width can 260', 'basket can 520', 'throw can 700', 'pull can 900']);
    expect(iron.ship).toBe(2000 - 12 - 90 - 150);
  });
  it('in the first iron there is one tool, once, and nothing is said of what comes later', () => {
    const line = { ...w(1), line: true };
    ready(500);
    expect(shown(line)).toEqual(['width can 12']);
    expect(shelfToCome(line)).toBe(false);
    expect(make('basket', line)).toBe(false);
    expect(make('width', line)).toBe(true);
    expect(iron.toolAt).toBe(500);
    bank(30);
    expect(make('width', line)).toBe(false);
    expect(make('basket', w(1))).toBe(true);
    expect(iron.toolAt).toBe(500); // the first one counts
    const i = JSON.parse(JSON.stringify(saveIron()));
    resetIron();
    loadIron(i);
    expect([iron.toolAt, iron.given]).toEqual([500, 530]);
  });
  it('says what is missing, and tells nothing of what comes later', () => {
    ready(80);
    expect(offers(w(1))[1]).toMatchObject({ id: 'basket', state: 'short', price: 90, missing: 10, from: 40, to: 100 });
    loadTools({ up: true, lv: { width: 3, basket: 4 } });
    const [a, b] = offers(w(2));
    expect(a).toMatchObject({ id: 'width', state: 'later', price: 0, from: 2.1, to: 2.1 });
    expect(b).toMatchObject({ id: 'basket', state: 'max' });
    expect(offers(w(4, 2)).find((o) => o.id === 'width')).toMatchObject({ state: 'short', price: 6000 });
  });
  it('never sells what is not in the game yet', () => {
    ready(1e6);
    for (const k of TOOL_IDS) if (!TOOLS[k].ready) expect(make(k, w(4)), k).toBe(false);
  });
  it('the values reach his kit at once, and one purchase is one price', () => {
    ready(12);
    const heard: unknown[] = [], off = onTools('made', (e) => heard.push(e));
    expect(kit).toMatchObject({ cap: 40, rake: 0, reach: 14, pull: 0, layers: 1, run: 1 });
    expect([make('width', w(1)), make('width', w(1))]).toEqual([true, false]);
    off();
    expect(heard).toEqual([{ id: 'width', lv: 1, price: 12, first: true }]);
    expect([kit.rake, iron.ship, iron.given, madeCount()]).toEqual([0.8, 0, 12, 1]);
    expect(valueOf('width', 99)).toBe(5.4);
    expect(canMakeAny(w(1))).toBe(false);
  });
});

describe('the save', () => {
  it('comes back the same, the back as full as the basket allows', () => {
    ready(500);
    make('basket', w(1));
    make('width', w(1));
    takeUp(100, 0, 0);
    const t = JSON.parse(JSON.stringify(saveTools())), i = JSON.parse(JSON.stringify(saveIron())), was = { ...tools.lv };
    resetTools();
    resetIron();
    expect(kit.cap).toBe(40);
    loadTools(t);
    loadIron(i);
    expect(tools.lv).toEqual(was);
    expect([kit.cap, iron.back, tools.up]).toEqual([100, 100, true]);
  });
  it('reads anything, and a save without tools has none', () => {
    expect(saveTools()).toBeUndefined();
    for (const bad of [null, 'x', 7, [], {}, { lv: 3 }, { lv: { width: -2, basket: 'a', other: 4 } }, { lv: { width: NaN }, up: 'yes' }]) {
      loadTools(bad);
      expect([madeCount(), tools.up, kit.cap], JSON.stringify(bad)).toEqual([0, false, 40]);
    }
    loadTools({ lv: { width: 99, basket: 1.7 } });
    expect([tools.lv.width, tools.lv.basket, tools.up]).toEqual([5, 1, true]); // whoever has a tool has a bench
  });
  it('tools that cannot be read cost him no sand: what his back no longer holds is the ship\'s', () => {
    loadTools({ up: true, lv: { basket: 3 } });
    takeUp(700, 0, 0);
    const i = JSON.parse(JSON.stringify(saveIron()));
    loadTools('broken');
    loadIron(i);
    expect([kit.cap, iron.back, iron.ship, iron.given]).toEqual([40, 40, 660, 660]);
  });
  it('sand of step 2 opens the bench at once', () => {
    loadIron({ v: 1, back: 8, ship: 60, given: 60, dug: 68, scoops: 17, pours: 2, old: 0, id: 'abc' });
    expect([benchStage(w(1)), iron.hits, iron.out]).toEqual(['ready', 0, 0]);
  });
});

describe('a ball', () => {
  it('keeps every grain: in, short and picked up, or on its way when he leaves', () => {
    takeUp(40, 0, 0);
    expect(toss()).toBe(40);
    expect(toss()).toBe(0);
    expect([iron.back, iron.out, iron.ship]).toEqual([0, 40, 0]);
    takeUp(30, 0, 0);
    expect(pickUp(40)).toBe(10); // no room for more: the rest stays a ball
    expect([iron.back, iron.out, room()]).toEqual([40, 30, 0]);
    const heard: unknown[] = [], off = onIron('land', (e) => heard.push(e));
    land(20, 6);
    land(99);
    land(5, 5); // nothing is out any more
    off();
    expect(heard).toEqual([{ n: 20, extra: 6, first: true }, { n: 10, extra: 0, first: false }]);
    expect([iron.out, iron.ship, iron.given]).toEqual([0, 36, 36]);
    toss();
    const s = JSON.parse(JSON.stringify(saveIron()));
    loadIron(s);
    expect([iron.back, iron.out, iron.ship, iron.given]).toEqual([0, 0, 76, 76]);
  });
});

describe('the reminder', () => {
  const run = (r: ReturnType<typeof newReminder>, secs: number, counts = true, can = true, clear = true): number => {
    let on = 0;
    for (let i = 0; i < secs * 10; i++) if (stepReminder(r, 0.1, counts, can, clear)) on += 0.1;
    return on;
  };
  it('shows after 90 s for 6 s, then every 3 minutes', () => {
    const r = newReminder();
    expect(run(r, REMIND.first - 1)).toBe(0);
    expect(run(r, 10)).toBeCloseTo(REMIND.shown, 0);
    expect(run(r, REMIND.again - 8)).toBe(0);
    expect(run(r, 14)).toBeCloseTo(REMIND.shown, 0);
  });
  it('time in movies and far from the ship does not count, but is not lost', () => {
    const r = newReminder();
    run(r, 80);
    expect(run(r, 500, false)).toBe(0);
    expect(run(r, 9)).toBe(0);
    expect(run(r, 3)).toBeGreaterThan(0);
    expect(run(r, 1, false)).toBe(0); // it goes at once
  });
  it('waits until it can be read, and is not spent by what covers it', () => {
    const r = newReminder();
    expect(run(r, REMIND.first + 20, true, true, false)).toBe(0);
    expect(run(r, 1)).toBeGreaterThan(0);
    expect(run(r, 5, true, true, false)).toBe(0); // she speaks: it was hardly there
    expect(run(r, REMIND.soon + 1)).toBeGreaterThan(0);
    run(r, REMIND.shown / 2);
    expect(run(r, 1, true, true, false)).toBe(0); // read by now
    expect(run(r, REMIND.again - 5)).toBe(0);
  });
  it('begins anew when nothing can be made', () => {
    const r = newReminder();
    run(r, 95);
    expect(run(r, 1, true, false)).toBe(0);
    expect(run(r, REMIND.first - 1)).toBe(0);
  });
});

describe('the rake', () => {
  /** Along the first streak, from 12 to 20 m. */
  const [a] = STREAKS[0]!, p = (d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d];
  const walk = (width: number, step: number, layers = 1, most = Infinity): number => {
    let m2 = 0;
    for (let d = 12; d < 20 - 1e-6; d += step) m2 += rakeOut(...p(d), ...p(d + step), width, layers, true, most - m2);
    return m2;
  };
  it('takes one layer, as much for short steps as for long ones, and only once', () => {
    const whole = walk(0.8, 8);
    resetDug();
    const small = walk(0.8, 0.05);
    expect(whole).toBeGreaterThan(8 * 0.8 * 0.7);
    expect(whole).toBeLessThanOrEqual(8 * 0.8 * 1.3);
    expect(Math.abs(small - whole)).toBeLessThan(1);
    expect(walk(0.8, 0.13)).toBeLessThan(1);
    expect(Math.max(...[13, 15, 17, 19].map((d) => dugAt(...p(d))))).toBe(1);
    expect(walk(0.8, 0.13, 3)).toBeGreaterThan(whole * 1.5); // longer teeth reach what is left
  });
  it('leaves in the ground what he cannot carry', () => {
    expect(walk(2, 0.2, 1, 3)).toBeLessThanOrEqual(3 + 1e-9);
    expect(richAt(...p(19))).toBeGreaterThan(0.9);
  });
  it('its lines are kept with their direction, small, and apart from what was dug', () => {
    const n = dug.version;
    rakeOut(60, 40, 80, 40, 0.8); // pale soil: lines all the same
    expect([combedAt(70, 40), combedAt(70, 50)]).toEqual([0, null]);
    expect([dug.version, dug.dirty]).toEqual([n, true]);
    rakeOut(0, -30, 0, -40, 0.8);
    expect(Math.abs(combedAt(0, -35)! - Math.PI / 2)).toBeLessThan(Math.PI / 15);
    walk(1.3, 0.2);
    const lines = encodeCombed(), holes = encodeDug(), all: number[] = [];
    eachCombed((x, z, dir) => all.push(x, z, dir));
    expect(lines.length).toBeLessThan(2000);
    resetDug();
    expect(combedAt(70, 40)).toBeNull();
    const loads = dug.loads;
    expect([decodeDug(holes), decodeCombed(lines)]).toEqual([true, true]);
    expect(dug.loads).toBeGreaterThan(loads);
    const again: number[] = [];
    eachCombed((x, z, dir) => again.push(x, z, dir));
    expect(again).toEqual(all);
    expect(decodeCombed('%%')).toBe(false);
    expect(combedAt(70, 40)).toBeNull();
    expect(encodeDug()).toBe(holes);
    expect(DUG_CELL).toBe(0.5);
  });
});
