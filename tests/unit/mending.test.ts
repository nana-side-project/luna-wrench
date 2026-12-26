// The mending of the ship: the clock, the finger and the sums (story/mend-score.ts) for every part that has a list in config/mend.ts.
import { describe, expect, it } from 'vitest';
import { BLOW, LEAVE, MENDS, WIDE } from '../../src/config/mend';
import { boltAt, decide, heldClock, heldSecs, isBlow, newClock, onShip, passed, prepare, setsOut, struck, valuesAt, valuesOf, viewAt, type Clock, type Course, type Finger, type Play, type Values } from '../../src/story/mend-score';
import { hullR } from '../../src/world/ship-stance';
import { heightAt } from '../../src/world/terrain';

const parts = ([1, 2, 3, 4] as const).filter((n) => MENDS[n]), DT = 1 / 60;
const play = (n: 1 | 2 | 3 | 4): Play => prepare(n, MENDS[n]!);
/** Plays it with a finger: f(t, state) may press and let go. Gives the clock and how often a sound was ordered, and when. */
function hands(p: Play, f: (t: number, f: Finger, o: Course) => void, held = false, dt = DT): { c: Clock; sounds: number[]; early: number[]; seen: number[] } {
  const c = newClock(p), o: Course = { n: 0, alone: false, hurried: -1 }, finger: Finger = { held, taps: 0, let: 0 }, sounds: number[] = [], early: number[] = [], seen: number[] = [];
  let ordered = -1;
  for (let t = 0; t < 60 && o.n < c.at.length; t += dt) {
    f(t, finger, o);
    while (o.n < c.at.length) {
      const i = o.n;
      if (decide(p, c, o, finger, t) && ordered < i) (ordered = i), sounds.push(i), early.push(c.at[i]! - t);
      if (c.at[i]! > t) break;
      seen.push(t);
      passed(p, c, o, finger);
    }
  }
  return { c, sounds, early, seen };
}
const blows = (p: Play): number[] => p.score.beats.flatMap((b, i) => (isBlow(b.do) ? [i] : []));
const near = (a: Values, b: Values, eps = 1e-9): void => { for (const k of Object.keys(a) as (keyof Values)[]) expect(Math.abs(a[k] - b[k]), k).toBeLessThan(eps); };

describe.each(parts)('repair %i', (n) => {
  const p = play(n), held = heldClock(p), last = held.at.length - 1;

  it('begins as the part before has left her and ends as she stands with this one', () => {
    near(valuesOf(p, held, 0), { ...valuesAt((n - 1) as 0, 1) });
    near(valuesOf(p, held, held.at[last]! + 3), { ...valuesAt(n, 0) });
    near(valuesOf(p, held, held.at[last]! + 3, true), { ...valuesAt(n, 0) });
  });

  it('is played by a held button exactly as heldClock says, and lasts as long as the specification allows', () => {
    const { c, sounds } = hands(p, () => {}, true);
    c.at.forEach((t, i) => expect(t).toBeCloseTo(held.at[i]!, 6));
    expect(sounds).toEqual(held.at.map((_, i) => i));
    if (n === 1) {
      expect(heldSecs(p)).toBeGreaterThan(6.8);
      expect(heldSecs(p)).toBeLessThan(7.5);
    }
  });

  it('keeps every blow apart, and every way possible', () => {
    held.at.forEach((t, i) => {
      if (i) expect(t - held.at[i - 1]!).toBeGreaterThan(0.2);
      const b = p.score.beats[i]!;
      if (b.way) {
        expect(setsOut(b, t, i ? held.at[i - 1]! : 0)).toBeGreaterThanOrEqual((i ? held.at[i - 1]! : 0) - 1e-9);
        if (isBlow(b.do)) expect(BLOW.step + b.way.secs).toBeLessThanOrEqual(b.gap - BLOW.fall + 1e-9);
      }
    });
  });

  it('answers a tap within the fall of the wrench: one tap, one blow', () => {
    let next = 0.8, pressed: number[] = [];
    const { c, early } = hands(p, (t, f, o) => {
      if (t < next || !isBlow(p.score.beats[o.n]!.do)) return;
      f.taps++;
      pressed.push(t);
      next = t + 0.7;
    });
    const hit = blows(p).map((i) => c.at[i]!);
    expect(pressed.length).toBe(hit.length);
    hit.forEach((t, i) => expect(t - pressed[i]!).toBeLessThanOrEqual(Math.max(BLOW.fall, BLOW.first.set) + DT + 1e-6));
    for (const x of early) expect(x).toBeLessThanOrEqual(BLOW.fall + 1e-6);
  });

  it('takes a storm of taps without losing its shape: never faster than BLOW.least', () => {
    const { c } = hands(p, (_t, f) => void f.taps++);
    for (let i = 1; i <= last; i++) if (isBlow(p.score.beats[i]!.do) && isBlow(p.score.beats[i - 1]!.do)) expect(c.at[i]! - c.at[i - 1]!).toBeGreaterThanOrEqual(BLOW.least - 1e-6);
    expect(c.at[last]!).toBeLessThan(held.at[last]!);
  });

  it('works on alone when nobody touches anything', () => {
    const { c } = hands(p, () => {}), b = blows(p);
    expect(c.at[b[0]!]! - c.at[b[0]! - 1]!).toBeCloseTo(BLOW.wait, 1);
    for (const i of b.slice(1)) if (isBlow(p.score.beats[i - 1]!.do)) expect(c.at[i]! - c.at[i - 1]!).toBeCloseTo(BLOW.alone, 5);
  });

  it('goes on in his rhythm when a finger lets go or comes back in the middle', () => {
    for (const cut of [0.3, 0.9, 1.4, 2.2, 3.1, 3.5]) {
      const a = hands(p, (t, f) => { if (f.held && t >= cut) (f.held = false), (f.let = t); }, true), b = hands(p, (t, f) => { if (t >= cut && !f.held) (f.held = true), f.taps++; });
      for (const { c, sounds } of [a, b]) {
        expect(sounds).toEqual(held.at.map((_, i) => i)); // every blow is heard once
        for (let i = 1; i <= last; i++) expect(c.at[i]!).toBeGreaterThan(c.at[i - 1]! + 0.1);
      }
      expect(a.c.at[last]! - held.at[last]!).toBeLessThan(blows(p).length * 0.9);
    }
  });

  it('plays the same on a machine with one frame a second (and with the longest frame there is)', () => {
    const { c } = hands(p, () => {}, true, 0.25);
    c.at.forEach((t, i) => expect(Math.abs(t - held.at[i]!)).toBeLessThan(0.75));
  });

  it('comes home from anywhere when the player leaves', () => {
    for (let t = 0.1; t < held.at[last]!; t += 0.37) {
      const c: Clock = { ...held, at: held.at.map((x) => (x <= t ? x : Infinity)), left: t }, a = valuesOf(p, { ...c, left: Infinity }, t);
      near(valuesOf(p, c, t), a);
      near(valuesOf(p, c, t + LEAVE.ease + 0.01), valuesAt(n, 0), 1e-6);
    }
  });

  it('never jumps: she, he and the camera go from picture to picture', () => {
    let a = boltAt(p, held, 0), va = viewAt(p, held, 0), sa = valuesOf(p, held, 0);
    for (let t = DT; t < heldSecs(p); t += DT) {
      const b = boltAt(p, held, t), vb = viewAt(p, held, t), sb = valuesOf(p, held, t);
      expect(b.at.distanceTo(a.at) / DT, `Bolt at ${t}`).toBeLessThan(12);
      expect(vb.pos.distanceTo(va.pos) / DT, `camera at ${t}`).toBeLessThan(13);
      expect(Math.abs(b.raise - a.raise), `wrench at ${t}`).toBeLessThan(0.3);
      for (const k of Object.keys(sa) as (keyof Values)[]) expect(Math.abs(sb[k] - sa[k]), `${k} at ${t}`).toBeLessThan(0.5);
      [a, va, sa] = [b, vb, sb];
    }
  });

  it('keeps his feet on or over the ground and him out of her, and the camera out of both', () => {
    for (let t = 0; t < heldSecs(p); t += DT) {
      const b = boltAt(p, held, t), v = viewAt(p, held, t);
      expect(b.at.y - heightAt(b.at.x, b.at.z)).toBeGreaterThan(-1e-6);
      expect(Math.hypot(b.at.x, b.at.z), `at ${t}`).toBeGreaterThan(hullR(2) + 0.35);
      expect(v.pos.distanceTo(b.at), `camera at ${t}`).toBeGreaterThan(2);
      expect(v.pos.y - heightAt(v.pos.x, v.pos.z)).toBeGreaterThan(0.45);
    }
  });

  it('has the wrench on the metal at every blow and raised between them', () => {
    for (const i of blows(p)) {
      expect(boltAt(p, held, held.at[i]! + 1e-6).raise).toBeLessThan(0.01);
      expect(boltAt(p, held, held.at[i]! - 1e-6).raise).toBeLessThan(0.01);
      expect(boltAt(p, held, held.at[i]! - BLOW.fall).raise).toBeGreaterThan(0.95);
      expect(boltAt(p, held, held.at[i]!).work).toBe(1);
    }
  });

  it('puts every blow within reach of his arm', () => {
    p.score.beats.forEach((b, i) => {
      if (!isBlow(b.do) || !b.aim) return;
      const at = onShip(b.aim.at, b.aim.joint, p.after[i]!), s = p.spots[i + 1]!;
      expect(Math.hypot(at.x - s.x, at.z - s.z)).toBeLessThan(1.45);
      expect(at.y - s.y).toBeGreaterThan(0.1);
      expect(at.y - s.y).toBeLessThan(2.6);
    });
  });
});

describe('the numbers behind it', () => {
  it('strikes: there at once, a little too far, and exactly home', () => {
    let top = 0;
    for (let s = 0; s < 1; s += 0.001) top = Math.max(top, struck(s, 0.3, 0.1));
    expect(struck(0, 0.3, 0.1)).toBe(0);
    expect(top).toBeCloseTo(1.1, 2);
    expect(struck(0.5, 0.3, 0.1)).toBe(1);
  });
  it('has a tap in the wide picture only after the picture has been seen', () => expect(WIDE.tap).toBeGreaterThanOrEqual(1.2));
});
