// Bolt at his iron plates: where he can hang (canHang), the lists of blows (story/plate-score.ts) and how the sums of
// story/mend-score.ts play them.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HOLES, LOOSE, PLATES, TEAR_ORDER } from '../../src/config/ship';
import { boltAt, decide, heldClock, heldSecs, isBlow, newClock, passed, place, platesOf, prepare, viewAt, type Clock, type Course, type Finger, type Play } from '../../src/story/mend-score';
import { canHang, hangAt, plateScore, viewOn, wingBetween } from '../../src/story/plate-score';
import { plateAt, plateBox, quarter } from '../../src/world/plate-grid';
import { OUTER, STANDING, hullR } from '../../src/world/ship-stance';
import { heightAt } from '../../src/world/terrain';

const DT = 1 / 60;
const work = (plates: number[], later = false, stage = 1): Play => {
  const { az } = hangAt(plates), at = [az, 4.6] as const;
  return prepare((stage + 1) as 2, plateScore({ plates, later, from: at, down: at, wide: { eye: [az - 30, 12.5, 1.5], look: [az, 1, 4] } }));
};
const blows = (p: Play): number[] => p.score.beats.flatMap((b, i) => (isBlow(b.do) ? [i] : []));
const did = (p: Play): string => p.score.beats.map((b) => b.do).join(' ');
/** The works of the line, and later ones; how long each may take. */
const WORKS: [string, Play, number[], [number, number]][] = [
  ['the first plate', work([0]), [0], [3.5, 6]],
  ['two of the tear', work([2, 1]), [2, 1], [5, 7.5]],
  ['the last two', work([1, 3]), [1, 3], [4.5, 7.5]],
  ['the last three', work([2, 1, 3]), [2, 1, 3], [6, 8]],
  ['a later one', work([20], true), [20], [3.5, 6.5]],
  ['two later ones', work([5, 7], true, 3), [5, 7], [4, 7]],
];
/** From the world to her own frame. */
const shipFrame = (): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(OUTER).setPosition(0, heightAt(0, 0), 0).multiply(STANDING).invert();

describe('where he can hang', () => {
  // hole by hole, the plates (0, 1 below, 2, 3 above; 1, 3 on the right) at stage 0, 1, 2 and 3: tried on her in the running game
  const TABLE = [
    ['0123', '0123', '', ''],
    ['', '01', '1', '13'],
    ['', '0123', '', ''],
    ['', '', '', ''],
    ['', '0', '0', '0123'],
    ['', '0123', '0123', '0123'],
  ];
  it.each(TABLE.map((row, hole) => ({ hole, row })))('hole $hole', ({ hole, row }) => {
    row.forEach((want, stage) => expect([0, 1, 2, 3].filter((i) => canHang(hole * PLATES.each + i, stage)).join(''), `stage ${stage}`).toBe(want));
  });
  it('holds for all of the tear while the tear is open, and for nothing that is no plate', () => {
    expect(TEAR_ORDER.every((n) => canHang(n, 1))).toBe(true);
    expect(canHang(-1, 1) || canHang(PLATES.all, 1)).toBe(false);
  });
  it('leaves him room: no wing within 20 degrees of the place where he hangs, unless he is above it', () => {
    for (let stage = 1; stage < 4; stage++) for (let n = 0; n < PLATES.all; n++) {
      if (!canHang(n, stage)) continue;
      const { az } = hangAt([n]), wings = stage > 1 ? [222, 110, -42] : [222];
      for (const w of wings) expect(Math.abs(((((az - w) % 360) + 540) % 360) - 180), `plate ${n}, stage ${stage}, wing ${w}`).toBeGreaterThan(20);
    }
  });
  it('knows which wings stand between him and his place', () => {
    expect(wingBetween(90, 140, 1)).toBe(false);
    expect(wingBetween(90, 140, 2)).toBe(true);
    expect(wingBetween(140, 90, 2)).toBe(true);
    expect(wingBetween(210, -130, 1)).toBe(true);
    expect(wingBetween(-60, -20, 3)).toBe(true);
    expect(wingBetween(-20, 40, 3)).toBe(false);
  });
});

describe('the plates on their holes', () => {
  it('cover each hole and lap over its edge', () => {
    HOLES.forEach(([a0, a1, y0, y1], h) => {
      const b = [0, 1, 2, 3].map((i) => plateBox(h * 4 + i));
      expect(Math.min(...b.map((x) => x.a0))).toBeLessThan(a0);
      expect(Math.max(...b.map((x) => x.a1))).toBeGreaterThan(a1);
      expect(Math.min(...b.map((x) => x.y0))).toBeLessThan(y0);
      expect(Math.max(...b.map((x) => x.y1))).toBeGreaterThan(y1);
      expect(b[0]!.a1).toBeGreaterThan(b[1]!.a0);
      expect(b[0]!.y1).toBeGreaterThan(b[2]!.y0);
    });
  });
});

describe('the blows', () => {
  it('are ton ten kan for one, and close every one of several with a kan', () => {
    expect(did(work([0]))).toBe('go go ton ten kan');
    expect(did(work([2, 1, 3]))).toBe('go go ton kan go kan ton ten kan');
    expect(did(work([1, 3]))).toBe('go go ton kan ton ten kan');
    expect(did(work([20, 22], true)).replace(/^(go )+/, '')).toBe('ton ten kan kan');
  });
  it('end home: the last note is the one it began under', () => {
    for (const [, p] of WORKS) {
      const notes = blows(p).map((i) => p.score.beats[i]!.note);
      expect(notes.every(Boolean)).toBe(true);
      expect(notes.length > 4 ? notes.at(-1) : 'D5').toBe('D5');
    }
  });

  describe.each(WORKS)('%s', (_, p, plates, [least, most]) => {
    const c = heldClock(p), last = c.at.at(-1)!;
    it('takes its time, and no longer', () => {
      expect(heldSecs(p)).toBeGreaterThan(least);
      expect(heldSecs(p)).toBeLessThan(most);
    });
    it('moves its plates only by his blows, each from where the one before has left it, and home for good', () => {
      expect([...platesOf(p, c, 0).entries()]).toEqual(plates.map((n) => [n, { k: 1, bolts: 0, since: Infinity }]));
      for (const i of blows(p)) {
        const { n, to } = p.score.beats[i]!.plate!, was = platesOf(p, c, c.at[i]! - 1e-6).get(n)!, is = platesOf(p, c, c.at[i]! + 0.4).get(n)!;
        expect(was.k).toBeGreaterThan(to + 0.1);
        expect(is.k).toBeCloseTo(to, 3);
        expect(is.bolts).toBeGreaterThan(was.bolts);
      }
      for (const still of [false, true]) for (const x of platesOf(p, c, last + 1, still).values()) expect(x).toMatchObject({ k: 0, bolts: 6 });
    });
    it('is played the same whether the button is held or not: these are his own blows', () => {
      const go = (held: boolean): Clock => {
        const k = newClock(p), o: Course = { n: 0, alone: false, hurried: -1 }, f: Finger = { held, taps: 0, let: 0 };
        for (let t = 0; t < 30 && o.n < k.at.length; t += DT) while (o.n < k.at.length && (decide(p, k, o, f, t), k.at[o.n]! <= t)) passed(p, k, o, f);
        return k;
      };
      for (const held of [true, false]) go(held).at.forEach((t, i) => expect(t).toBeCloseTo(c.at[i]!, 6));
    });
    it('never jumps, and he stays out of her hull and over the ground', () => {
      const toShip = shipFrame(), q = new THREE.Vector3();
      for (const left of [Infinity, 0.9, c.at[2]! + 0.1, last + 0.2]) {
        // as the runner leaves it: the next beat is decided, those after it are not
        const next = c.at.findIndex((t) => t > left), open = (_: number, i: number): number => (next >= 0 && i > next ? Infinity : _), k: Clock = { ...c, at: c.at.map(open), from: c.from.map(open), left };
        let b = boltAt(p, k, 0), v = viewAt(p, k, 0);
        for (let t = DT; t < (left < Infinity ? left + 1.5 : last + 3); t += DT) {
          const b1 = boltAt(p, k, t), v1 = viewAt(p, k, t);
          expect(b1.at.distanceTo(b.at), `he at ${t}`).toBeLessThan(0.3);
          expect(v1.pos.distanceTo(v.pos), `the view at ${t}`).toBeLessThan(0.45);
          expect(b1.at.y - heightAt(b1.at.x, b1.at.z)).toBeGreaterThan(-0.02);
          if (b1.turn) {
            q.set(0, 0.7, 0).applyQuaternion(b1.turn).add(b1.at).applyMatrix4(toShip);
            expect(Math.hypot(q.x, q.z), `his hips at ${t}`).toBeGreaterThan(hullR(q.y) + 0.38);
          }
          q.copy(v1.pos).applyMatrix4(toShip);
          expect(Math.hypot(q.x, q.z)).toBeGreaterThan(hullR(Math.max(0, Math.min(9.9, q.y))) + 0.5);
          b = b1;
          v = v1;
        }
        expect(b.at.y - heightAt(b.at.x, b.at.z), 'on the ground at the end').toBeLessThan(0.02);
      }
    });
    it('has the wrench down at every blow and up between them', () => {
      const all = blows(p);
      all.forEach((i, j) => {
        expect(boltAt(p, c, c.at[i]!).raise).toBeLessThan(0.05);
        if (j) expect(Math.max(...[0.3, 0.5, 0.7].map((u) => boltAt(p, c, c.at[all[j - 1]!]! + u * (c.at[i]! - c.at[all[j - 1]!]!)).raise))).toBeGreaterThan(0.6);
      });
    });
  });
});

it('hangs at the right edge of the plates he strikes, and the view looks past his other side', () => {
  for (let n = 0; n < PLATES.all; n++) {
    const { az } = hangAt([n]);
    expect(az).toBeGreaterThan(plateBox(n).a1);
    expect(viewOn(n).eye[0]).toBeLessThan(plateAt[n]!.az);
    expect(quarter(n).hole).toBe(Math.floor(n / 4));
  }
  expect(LOOSE.fly).toBeLessThan(PLATES.fly); // up there before he is
  expect(place(0, 4).y).toBeCloseTo(heightAt(0, 0), 6);
});
