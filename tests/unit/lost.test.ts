// The clock of a player who is lost (game/lost.ts), and the spacing of chapter 1's hints that goes with it.
import { beforeEach, describe, expect, it } from 'vitest';
import { HINTS, LOST } from '../../src/config/tuning';
import { goingOn, headingThere, longestAgo, lostFor, lostOut, type LostWay } from '../../src/game/lost';
import { S, resetState, type HintSpeed } from '../../src/game/state';

const DT = 1 / 20;
/** Lets secs pass; where(t): how far he is t s from the start. The times it was due. */
function pass(secs: number, wait: number, where?: (t: number) => LostWay, speed: HintSpeed = 'normal'): number[] {
  const due: number[] = [];
  for (let i = 1; i <= Math.round(secs / DT); i++) if (lostFor(DT, wait, where?.(i * DT), speed)) due.push(Math.round(i * DT));
  return due;
}
const still = (far: number) => (): LostWay => ({ far });
beforeEach(() => {
  resetState();
  goingOn();
  lostOut.free = lostOut.quiet = () => true;
  lostOut.speaking = lostOut.gathering = () => false;
});

describe('the clock of a lost player', () => {
  it('is due after the wait, once, and starts again by itself', () => {
    expect(pass(100, 40, still(60))).toEqual([40, 80]);
  });
  it('stands still while he is not free to search', () => {
    lostOut.free = () => false;
    expect(pass(300, 40)).toEqual([]);
    expect(S.lost).toBe(0);
    lostOut.free = () => true;
    expect(pass(41, 40)).toEqual([40]);
  });
  it('stands still while she speaks, but not for what is to come soon in any case; it never cuts in', () => {
    lostOut.speaking = () => true;
    expect(pass(30, 20, still(60))).toEqual([]);
    expect(S.lost).toBe(0);
    expect(pass(30, 20, () => ({ far: 60, counts: false }))).toEqual([]);
    lostOut.speaking = () => false;
    expect(pass(1, 20, () => ({ far: 60, counts: false }))).toEqual([0]);
  });
  it('stands still while he gathers, but whoever only walks over dark sand is told in time that jumping helps', () => {
    lostOut.gathering = () => true;
    expect(pass(30, 20, still(60))).toEqual([]);
    expect(pass(21, 20, () => ({ far: 60, counts: false }))).toEqual([20]);
  });
  it('waits for a quiet moment and comes then', () => {
    lostOut.quiet = () => false;
    expect(pass(60, 40)).toEqual([]);
    lostOut.quiet = () => true;
    expect(pass(1, 40)).toEqual([0]);
  });
  it('すぐ: in half the time; なし: never, and nothing has piled up when it is switched on again', () => {
    expect(pass(21, 40, undefined, 'soon')).toEqual([20]);
    goingOn();
    expect(pass(1000, 40, undefined, 'off')).toEqual([]);
    expect(pass(39, 40)).toEqual([]);
  });
  it('starts again when he moves on', () => {
    pass(39, 40);
    goingOn();
    expect(pass(39, 40)).toEqual([]);
  });
  it('starts again when he has come clearly nearer than ever, not for a few steps', () => {
    pass(39, 40, still(60));
    expect(pass(39, 40, still(60 - LOST.record))).toEqual([]);
    goingOn();
    pass(39, 40, still(60));
    expect(pass(5, 40, still(60 - LOST.record + 1)).length).toBe(1);
  });
  it('coming nearer does not put off what has nothing to do with the way', () => {
    pass(15, 20, still(60));
    expect(pass(6, 20, () => ({ far: 45, counts: false }))).toEqual([5]);
  });
  it('whoever walks there steadily hears nothing, also slowly and from far away again', () => {
    expect(pass(30, 20, (t) => ({ far: 66 - 2.1 * t }))).toEqual([]);
    goingOn();
    pass(1, 40, still(20)); // he has been near
    pass(34, 40, (t) => ({ far: 20 + 2 * t })); // and has gone off the wrong way
    expect(pass(20, 40, (t) => ({ far: 88 - 3.5 * t, counts: false }))).toEqual([]);
    expect(headingThere()).toBe(true);
    expect(pass(4, 40, still(18)).length).toBe(1); // he stops, and is as lost as before
  });
  it('whoever runs about without a plan is helped all the same', () => {
    const about = (t: number): LostWay => ({ far: 60 + 25 * Math.sin(t / 3) });
    const due = pass(200, 40, about);
    expect(due.length).toBeGreaterThanOrEqual(3);
  });
  it('says again what was said longest ago, and never the same twice in a row', () => {
    const from = ['a', 'b', 'c'], said: string[] = [];
    const out = Array.from({ length: 9 }, () => {
      const l = longestAgo(from, said);
      said.splice(0, said.length, l, ...said.filter((x) => x !== l));
      return l;
    });
    expect(out.join('')).toBe('abcabcabc');
    expect(longestAgo(from, ['x', 'c', 'a', 'b'])).toBe('b');
  });
});

describe('the spacing of the hints in chapter 1', () => {
  it('puzzle 2: the first after 21 s, then 30 to 45 s apart', () => {
    const { jump, echo, again, way, rille, lamp, near } = HINTS.p2;
    expect(jump).toBe(21);
    for (const w of [echo, again, way, rille, lamp, near]) expect(w >= 30 && w <= 45).toBe(true);
  });
  it('no puzzle leaves a lost player alone for longer than a minute between two of its steps', () => {
    const { p1, p3, p4 } = HINTS;
    for (const steps of [[0, p1.pulse, p1.rabbitEars, p1.lamp, p1.west], [0, p3.waitHint, p3.pulse, p3.shadowTurns, p3.lamp], [0, p4.compare, p4.cold, p4.wall, p4.lamp], [0, p1.afterMatch], [0, p3.afterMatch], [0, p4.afterMatch]])
      steps.forEach((s, i) => i && expect(s - steps[i - 1]!).toBeLessThanOrEqual(60));
  });
});
