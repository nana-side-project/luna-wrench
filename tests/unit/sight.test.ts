// The rules of Bolt's sight in play and of the words above his head (ui/sight-rules.ts).
import { describe, expect, it } from 'vitest';
import { SIGHT } from '../../src/config/tuning';
import { circleSize, gapTo, meet, newLook, overHead, slideUp, stepLook, wordBox, wordSide, type Box, type Look } from '../../src/ui/sight-rules';

const DT = 0.05;
interface See { sees?: boolean; holds?: boolean; room?: boolean; stays?: boolean }
const run = (l: Look, secs: number, { sees = true, holds = sees, room = true, stays = false }: See = {}): number => {
  let on = 0;
  for (let t = 0; t < secs - 1e-6; t += DT) {
    stepLook(l, DT, sees, holds, room, stays);
    if (l.on) on += DT;
  }
  return on;
};

describe('a circle', () => {
  it('comes only after a moment in full view: a thing that flashes by gets none', () => {
    const l = newLook();
    run(l, SIGHT.sure * 0.6);
    run(l, 0.2, { sees: false });
    run(l, SIGHT.sure * 0.6);
    expect(l.on).toBe(false);
    run(l, SIGHT.sure);
    expect(l.on).toBe(true);
  });

  it('leaves when it has been read, and does not come back while the thing stays in view', () => {
    const l = newLook();
    expect(run(l, 30)).toBeCloseTo(SIGHT.show, 0);
    expect(l.on).toBe(false);
  });

  it('comes back when the thing was lost for a while and is found again, not after a glance away', () => {
    const l = newLook();
    run(l, 10);
    run(l, SIGHT.forget * 0.6, { sees: false });
    expect(run(l, 5)).toBe(0);
    run(l, SIGHT.forget + 0.5, { sees: false });
    expect(run(l, 5)).toBeGreaterThan(3);
  });

  it('stays long enough to be read, but goes at once when Bolt or a word would lie under it', () => {
    const l = newLook();
    run(l, SIGHT.sure + DT);
    run(l, 0.3, { sees: false, holds: true });
    expect(l.on).toBe(true);
    run(l, DT, { sees: false, holds: false });
    expect(l.on).toBe(false);
  });

  it('waits for room', () => {
    const l = newLook();
    run(l, 2, { room: false });
    expect(l.on).toBe(false);
    run(l, DT);
    expect(l.on).toBe(true);
  });

  it('a direction to follow does not leave by itself', () => {
    const l = newLook();
    run(l, 30, { stays: true });
    expect(l.on).toBe(true);
  });

  it('is never too small to see', () => {
    expect(circleSize(0.4, 200, 400, 390)).toBeGreaterThanOrEqual(SIGHT.minR.phone);
    expect(circleSize(0.4, 200, 700, 720)).toBeGreaterThanOrEqual(SIGHT.minR.pc);
    expect(circleSize(3, 10, 400, 390)).toBeGreaterThan(100);
  });
});

describe('its word', () => {
  it('stands at the right, else where there is room, and keeps its side', () => {
    expect(wordSide(0, () => true, 100, 100, 20, 60, 18)).toBe(1);
    const wall: Box = { x0: 120, y0: 0, x1: 400, y1: 400 }, free = (b: Box, pad: number): boolean => !meet(b, wall, pad);
    expect(wordSide(0, free, 100, 100, 20, 60, 18)).toBe(2);
    // a panel just above: beside the circle, but a little lower
    expect(wordSide(0, (b) => b.y0 > 95, 100, 100, 20, 60, 18)).toBe(5);
    expect(wordSide(3, () => true, 100, 100, 20, 60, 18)).toBe(3);
    expect(wordSide(1, () => false, 100, 100, 20, 60, 18)).toBe(0);
  });

  it('never lies on its own circle', () => {
    for (const s of [1, 2, 3, 4] as const) expect(gapTo(100, 100, wordBox(s, 100, 100, 20, 60, 18))).toBeGreaterThan(20);
  });
});

describe('the words above his head', () => {
  const H = 390, TALL = 28;
  it('stand in the upper middle, clear of his head', () => {
    const y = overHead(200, 60, H, TALL)!;
    expect(y).toBeCloseTo(H * SIGHT.headRest, 0);
    expect(y + TALL).toBeLessThan(200);
  });
  it('rise with him when he hops, and wait when there is no room', () => {
    expect(overHead(120, 60, H, TALL)).toBe(120 - SIGHT.headGap - TALL);
    expect(overHead(80, 60, H, TALL)).toBeNull();
  });
});

describe('the circle of a direction, with Bolt standing before it', () => {
  const body: Box = { x0: 390, y0: 190, x1: 452, y1: 298 }, tip: Box = { x0: 404, y0: 178, x1: 416, y1: 193 }, bolt = [body, tip];
  const on = (p: { x: number; y: number; r: number }, b: Box): boolean => gapTo(p.x, p.y, b) < p.r + 2;
  it('stays where it is while it is clear of him', () => {
    expect(slideUp(300, 170, 30, 13, bolt, null)).toEqual({ x: 300, y: 170, r: 30 });
  });
  it('slides up over his head from wherever it would touch him, and stays on the picture', () => {
    for (let x = 340; x <= 500; x += 5)
      for (let y = 60; y <= 290; y += 10) {
        const p = slideUp(x, y, 40, 13, bolt, null);
        expect(bolt.some((b) => on(p, b))).toBe(false);
        expect(p.x).toBe(x);
        expect(p.y - p.r).toBeGreaterThan(0);
        expect(p.r).toBeGreaterThanOrEqual(13);
      }
  });
  it('fits between his head and a panel over it', () => {
    const clock: Box = { x0: 340, y0: 68, x1: 504, y1: 98 };
    for (const y of [70, 95, 110, 140, 200]) {
      const p = slideUp(422, y, 45, 13, bolt, null, [clock]);
      expect(p.y - p.r).toBeGreaterThanOrEqual(98);
      expect(bolt.some((b) => on(p, b))).toBe(false);
      expect(p.r).toBeGreaterThan(25);
    }
  });
  it('does not leave a large panel for a place far below it', () => {
    const card: Box = { x0: 16, y0: 60, x1: 190, y1: 250 };
    expect(slideUp(100, 130, 30, 13, bolt, null, [card])).toEqual({ x: 100, y: 130, r: 30 });
  });
  it('goes over the words above his head, or beside them where it is too tight', () => {
    for (const y0 of [106, 60, 40]) {
      const words: Box = { x0: 355, y0, x1: 489, y1: y0 + 28 }, p = slideUp(422, 170, 30, 13, bolt, words);
      expect(gapTo(p.x, p.y, words)).toBeGreaterThanOrEqual(p.r);
      expect(bolt.some((b) => on(p, b))).toBe(false);
    }
  });
});
