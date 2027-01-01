// The rules of throwing a ball of sand, and the fine lines of the rake.
import { beforeEach, describe, expect, it } from 'vitest';
import { RAKE, THROW as T } from '../../src/config/throwing';
import { along, arcOf, clearSpot, homeward, judge, thanksFor, type P3 } from '../../src/game/throw-rules';
import { COMB_CELL, COMB_LAT, COMB_SIDE, combClean, combCover, combDirty, combStroke, combTexels, redrawLines, rollTrack, uncomb, type Bar } from '../../src/world/comb-lines';
import { iron, isFull, kit, resetIron, sift, siftRoom } from '../../src/game/iron';
import { IRON_HALF, STREAKS } from '../../src/world/iron';
import { DUG_CELL, STAIN, eachCombed, ironNow, rakeOut, resetDug } from '../../src/world/iron-dug';

const deg = Math.PI / 180, flat = (): number => 0;
/** A throw from d m north of the ship, so many degrees beside her. */
const from = (d: number, off: number, reach = 14, aid = 0) => judge(0, d, homeward(0, d) + off * deg, reach, aid);

describe('a throw', () => {
  it('goes in when it points at the ship, and up to 4.5 m beside her', () => {
    expect(from(12, 0)).toMatchObject({ kind: 'in', centre: true });
    expect(from(12, 21).kind).toBe('in');
    expect(from(12, 23).kind).toBe('wide');
    expect(from(30, 8, 34).kind).toBe('in');
    expect(from(30, 9, 34).kind).toBe('wide');
    expect(from(12, 180).kind).toBe('wide');
  });
  it('falls short beyond his reach, on the way he faced', () => {
    expect(from(14 + T.mouth, 0).kind).toBe('in');
    const s = from(30, 10);
    expect(s).toMatchObject({ kind: 'short', centre: false, len: 14 });
    expect(Math.cos(s.dir - (homeward(0, 30) + 10 * deg))).toBeCloseTo(1, 9);
  });
  it('is paid for the middle, but not from right beside her', () => {
    expect(from(12, 5).centre).toBe(true); // 1.05 m
    expect(from(12, 6.5).centre).toBe(false);
    expect(from(60, 2.9, 70).centre).toBe(true);
    expect(from(60, 3.2, 70).centre).toBe(false);
    expect(from(6, 0)).toMatchObject({ kind: 'in', centre: false });
    expect([thanksFor(40, true), thanksFor(40, false), thanksFor(3, true), thanksFor(10, true)]).toEqual([12, 0, 0, 3]);
  });
  it('the later aid takes degrees off, and still pays only for his own aim', () => {
    expect(from(12, 30).kind).toBe('wide');
    expect(from(12, 30, 14, 12)).toMatchObject({ kind: 'in', centre: false });
  });
});

describe('its way', () => {
  const p: P3 = { x: 0, y: 0, z: 0 };
  it('begins in his hand, sets off as he faces, and ends at the hatch from the front', () => {
    const a = { x: 0, y: 1.5, z: 14 }, h = { x: 1.6, y: 4.5, z: 1 }, out = { x: 0.85, z: 0.53 }, w = arcOf(a, homeward(0, 14), h, out, flat);
    expect(along(w, 0, p)).toMatchObject(a);
    along(w, 1, p);
    expect([p.x, p.y, p.z].map((v) => v.toFixed(6))).toEqual(['1.600000', '4.500000', '1.000000']);
    along(w, 0.02, p);
    expect(Math.abs(p.x)).toBeLessThan(0.05); // straight ahead
    // never through the hull on its way, whichever hatch it is drawn to
    for (let k = 0; k < 0.97; k += 0.01) expect(Math.hypot(along(w, k, p).x, p.z)).toBeGreaterThan(1.85);
    expect(w.secs).toBeGreaterThan(2.6);
    expect(w.secs).toBeLessThan(3.2);
  });
  it('comes round to a hatch on her side without touching the hull', () => {
    for (const side of [40, 55, 66, -40, -66]) for (const d of [8, 14, 34]) {
      const s = Math.sin(side * deg), c = Math.cos(side * deg), w = arcOf({ x: 0, y: 1.5, z: d }, homeward(0, d), { x: 1.93 * s, y: 4.5, z: 1.93 * c }, { x: s, z: c }, flat);
      for (let k = 0; k < 0.97; k += 0.01) expect(Math.hypot(along(w, k, p).x, p.z), `${side} ${d} ${k}`).toBeGreaterThan(1.8);
    }
  });
  it('goes higher where the land is in the way, and never through it', () => {
    const hill = (x: number, z: number): number => 4 * Math.exp(-((x * x + (z - 7) ** 2) / 6)), to = { x: 0, y: 0, z: 0 }, a = { x: 0, y: 1.5, z: 14 };
    const low = arcOf(a, Math.PI, to, null, flat), high = arcOf(a, Math.PI, to, null, hill);
    expect(high.secs).toBeGreaterThan(low.secs);
    for (let k = 0.08; k < 0.94; k += 0.02) expect(along(high, k, p).y).toBeGreaterThan(hill(p.x, p.z));
  });
  it('comes down beside what stands about, and on the plain', () => {
    const c = clearSpot(5, 5, [{ x: 5.2, z: 5, r: 2 }]);
    expect(Math.hypot(c.x - 5.2, c.z - 5)).toBeCloseTo(2.75, 6);
    const e = clearSpot(200, 0, []);
    expect(e.x).toBeCloseTo(T.edge, 6);
  });
});

describe('the lines of the rake', () => {
  beforeEach(() => {
    resetDug();
    redrawLines(eachCombed, DUG_CELL);
    combClean();
  });
  const bar = (x: number, z: number, a: number): Bar => ({ x, z, hx: Math.cos(a), hz: Math.sin(a) });
  const place = (x: number, z: number): number => combTexels[(Math.floor((z + IRON_HALF) / COMB_CELL) * COMB_SIDE + Math.floor((x + IRON_HALF) / COMB_CELL)) * 2 + 1]!;
  it('a straight pull covers its width and no more, and only that is sent on', () => {
    for (let x = 20; x < 24 - 1e-6; x += 0.13) combStroke(bar(x, 30, 0), bar(Math.min(24, x + 0.13), 30, 0), 1.3);
    for (let x = 20.1; x < 23.9; x += 0.1) for (const s of [-0.5, 0, 0.5]) expect(combCover(x, 30 + s)).toBeGreaterThan(0.5);
    for (let x = 20.1; x < 23.9; x += 0.1) for (const s of [-1.1, 1.1]) expect(combCover(x, 30 + s)).toBe(0);
    expect(place(22, 30.4)).not.toBe(place(22, 29.6));
    expect((combDirty.x1 - combDirty.x0) * COMB_CELL).toBeLessThan(6);
    expect((combDirty.z1 - combDirty.z0) * COMB_CELL).toBeLessThan(3);
  });
  it('a curved pull leaves no gap, at the outer edge either', () => {
    // a circle of 3 m, a rake of 2.1 m
    const on = (a: number): Bar => bar(40 + 3 * Math.cos(a), 40 + 3 * Math.sin(a), a + Math.PI / 2);
    for (let a = 0; a < 6.3; a += 0.13) combStroke(on(a), on(a + 0.13), 2.1);
    for (let a = 0; a < 6.28; a += 0.02) for (const r of [2.1, 2.5, 3, 3.5, 3.9]) expect(combCover(40 + r * Math.cos(a), 40 + r * Math.sin(a)), `${a} ${r}`).toBeGreaterThan(0.4);
    expect(combCover(40, 40)).toBe(0);
  });
  it('raked dark sand loses its dark at once, as the ground shows it', () => {
    const [a] = STREAKS[0]!, x = Math.cos(a) * 16, z = Math.sin(a) * 16, was = ironNow(x, z);
    expect(was).toBeGreaterThan(0.5);
    combStroke(bar(x - Math.cos(a), z - Math.sin(a), a), bar(x + Math.cos(a), z + Math.sin(a), a), 0.8);
    expect(ironNow(x, z)).toBeCloseTo(was * STAIN, 1);
  });
  it('fill his back to the last grain, whatever it holds, and leave the rest in the ground', () => {
    const [a] = STREAKS[0]!, c = Math.cos(a), d = Math.sin(a), step = 0.13;
    for (const cap of [40, 41, 100]) for (const layers of [1, 2, 3]) {
      resetDug();
      resetIron();
      kit.cap = cap;
      let took = 0;
      for (let lane = -1; lane <= 1; lane++)
        for (let r = 9; r < 38; r += step) {
          const at = (q: number): [number, number] => [c * q - d * lane * 0.8, d * q + c * lane * 0.8];
          const m2 = rakeOut(...at(r), ...at(r + step), 0.8, layers, true, isFull() ? 0 : siftRoom() / RAKE.perM2);
          took += m2;
          if (m2) sift(m2 * RAKE.perM2, 0, 0);
        }
      expect(iron.back, `${cap} ${layers}`).toBe(cap);
      expect(took * RAKE.perM2).toBeLessThan(cap + DUG_CELL * DUG_CELL * layers * RAKE.perM2 + 1e-6);
    }
    kit.cap = 40;
    resetIron();
  });
  it('come back from a save where they were, run on from cell to cell, and go where he digs', () => {
    for (let x = 20; x < 26; x += 0.25) rakeOut(x, 30.25, x + 0.25, 30.25, 1.3);
    redrawLines(eachCombed, DUG_CELL);
    expect(combCover(23, 30.25)).toBe(1);
    expect(combCover(23, 32.5)).toBe(0);
    for (let x = 20.1; x < 25; x += 0.25) expect(place(x, 30.1)).toBe(place(20.1, 30.1));
    uncomb(23, 30.25, 0.6);
    expect(combCover(23, 30.25)).toBe(0);
    expect(combCover(24.5, 30.25)).toBe(1);
  });
  it('a ball that rolls leaves a faint track, and nothing falls off the edge of the map', () => {
    rollTrack(30, -30);
    expect(combCover(30, -30)).toBeGreaterThan(0.3);
    expect(combCover(30, -30)).toBeLessThan(0.5);
    combStroke(bar(IRON_HALF - 0.2, 0, 0), bar(IRON_HALF + 3, 0, 0), 2 * COMB_LAT - 0.5);
    rollTrack(500, 0);
    expect(combCover(500, 0)).toBe(0);
  });
});
