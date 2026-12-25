// The rules of Bolt's sight in play and of the words above his head (ui/sight-rules.ts).
import { describe, expect, it } from 'vitest';
import { SIGHT } from '../../src/config/tuning';
import { circleSize, gapTo, meet, newLook, overHead, stepLook, wordBox, wordSide, type Box, type Look } from '../../src/ui/sight-rules';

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
