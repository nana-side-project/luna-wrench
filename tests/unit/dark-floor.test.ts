// The dark crater in numbers: its ground, the light that goes through it at the speed of light, and what his hands do with it.
// Whether the crater as a whole keeps its promises (one way or five to each step, no light where none may be) is tools/dark-solve.mjs.
import { describe, expect, it } from 'vitest';
import { besideGlobe, clearOfIce, firstWay, fits, putAt, shadowView } from '../../src/chapters/ch2/dark/carry';
import { STANCE, placeOf, ringOf, stanceAt, stepStance } from '../../src/chapters/ch2/dark/stance';
import { RAISE, raiseSite } from '../../src/chapters/ch2/dark/raise-score';
import { GOAL, HINTS, HOW, MENU, SAY, TITLE } from '../../src/chapters/ch2/dark/lines';
import { clockOf, isBlow, prepare, secsOf, viewAt } from '../../src/story/mend-score';
import { normalOf } from '../../src/world/dark/beams';
import { HAND, START, at, solveLight, targets, turned, turnedRim, type LightState } from '../../src/world/dark/light';
import { BLADES, DOWN, PLAN as P, RAD, apart, azOf, faceOf, azOfFace, flat, fromWorld, goesDown, groundAt, isDown, keepByGlass, keepFeet, keepIn, slips, stand, toWorld, type Spot } from '../../src/world/dark/plan';
import { heightAt } from '../../src/world/terrain';

const put = (o: Partial<{ A: LightState['A']; B: number; C: Spot & { az?: number }; G: Spot; him: Spot }>): LightState => {
  const s = START();
  s.A = o.A ?? { az: azOf(P.A, P.B), slope: (P.B.h - P.A.h) / flat(P.A, P.B) };
  if (o.B !== undefined) s.B.az = o.B;
  if (o.C) Object.assign(s.C, o.C, { free: true });
  if (o.G) Object.assign(s.G, at(o.G));
  if (o.him) s.him = { ...o.him, h: groundAt(o.him.u, o.him.v) };
  return s;
};
const toB = put({}).A, F = P.flower, TOOTH = azOf(P.T, { u: P.rocks.end[0], v: P.rocks.end[1] });
/** the level light of the ice tooth in the bowl, m from its mouth */
const bowl = (t: number): Spot => ({ u: P.T.u + Math.sin(TOOTH * RAD) * t, v: P.T.v + Math.cos(TOOTH * RAD) * t });
/** where a mirror in it can see the globe through the mouth of the ring */
const gate = (() => {
  for (let t = 4; t < 26; t += 0.5) {
    const c = bowl(t);
    if (stand(c.u, c.v, 0.5) && solveLight(put({ B: azOf(P.B, P.M), C: { ...c, az: azOf(c, F) }, G: F })).all) return { ...c, az: azOf(c, F) };
  }
  throw new Error('no place for the mirror');
})();

describe('the ground', () => {
  it('goes over into the world and back, places and directions', () => {
    const p = toWorld({ u: 3, v: -7, h: 2 }), q = fromWorld(p.x, p.z);
    expect([q.u, q.v]).toEqual([3, -7].map((x) => expect.closeTo(x, 9)));
    for (const a of [0, 45, 200, 330]) expect(Math.abs(apart(azOfFace(faceOf(a)), a))).toBeLessThan(1e-9);
  });
  it('is a deep and wide hole: 34 m from the rim to the floor, and 14 more in the bowl', () => {
    expect(groundAt(P.start.u, P.start.v)).toBeGreaterThan(32);
    expect(groundAt(0, 10)).toBeCloseTo(0, 0);
    expect(groundAt(F.u, F.v)).toBeCloseTo(DOWN, 0);
  });
  it('lets him stand at everything he has to reach', () => {
    for (const p of [P.start, P.C, P.G, F, gate]) expect(stand(p.u, p.v), JSON.stringify(p)).toBe(true);
    for (const p of [P.A, P.B, P.M]) expect(Array.from({ length: 24 }, (_, i) => ({ u: p.u + 1.7 * Math.sin(i * 0.26), v: p.v + 1.7 * Math.cos(i * 0.26) })).some((q) => stand(q.u, q.v)), JSON.stringify(p)).toBe(true);
  });
  it('keeps him in the crater from wherever he tries to leave it', () => {
    for (let a = 0; a < 360; a += 5) {
      const [u, v] = keepIn(Math.sin(a * RAD) * 90, Math.cos(a * RAD) * 90);
      const again = keepIn(u, v);
      expect(Math.hypot(again[0] - u, again[1] - v), `${a}: ${u.toFixed(1)}, ${v.toFixed(1)}`).toBeLessThan(0.05);
    }
  });
  it('knows where he has come down', () => {
    expect(isDown(F.u, F.v, 'slide')).toBe(true);
    expect(goesDown(0, 10)).toBeNull();
    // with a hand on the glass of the rim no step round it is one over the lip, nor is the first one after he lets go
    for (let a = 0; a < 360; a += 5) {
      const [u, v] = keepByGlass(P.A.u + 1.35 * Math.sin(a * RAD), P.A.v + 1.35 * Math.cos(a * RAD));
      expect(goesDown(u, v)).toBeNull();
    }
    expect(goesDown(12, P.rimBand.v0 - 0.4)).toBe('chute');
  });
});

describe('the smooth ice from below', () => {
  it('lets him a few steps up and takes him down again; nothing can be put there', () => {
    const [a, b] = [P.slide.pts[0]!, P.slide.pts[1]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]), on = (t: number): [number, number] => [a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l];
    expect(keepFeet(...on(21.2))).toEqual(on(21.2));
    expect(goesDown(...on(21.2))).toBeNull();
    expect([slips(...on(23), false), slips(...on(21.2), false), slips(...on(23), true), slips(...on(24), true)]).toEqual([false, true, true, false]);
    expect(stand(...on(21.2))).toBe(false);
  });
});

describe('the light', () => {
  it('lies on the dust a few metres beside the great mirror when he comes; on the mirror it goes on at once', () => {
    const l = solveLight(START()), s = put({}), lit = solveLight(s);
    expect(l.legs.map((x) => `${x.self}>${x.on}`)).toEqual(['A>ground']);
    expect(flat(l.legs[0]!.at!, P.B)).toBeGreaterThan(6);
    expect(flat(l.legs[0]!.at!, P.B)).toBeLessThan(11);
    expect(lit.legs.map((x) => `${x.self}>${x.on}`)).toEqual(['A>B', 'B>wall']);
    expect(lit.blades.size).toBe(0);
    expect(lit.legs[0]!.t).toBeCloseTo(flat(P.A, P.B), -0.5);
  });
  it('from the rim reaches the near half alone, wherever the mirror up there is turned: no ice, no knob, not the mirror in the snow', () => {
    for (let az = 100; az < 300; az += 2.1) for (let e = HAND.rim.down; e <= HAND.rim.up; e += 1.7) {
      const h = solveLight({ ...START(), A: { az, slope: Math.tan(e * RAD) } }).legs[0]!;
      expect(['blade', 'M', 'T', 'C'], `${az}, ${e}`).not.toContain(h.on);
    }
  });
  it('is one light: turned away above, everything below is dark in the same moment', () => {
    const l = solveLight(put({ A: { az: toB.az + 9, slope: toB.slope }, B: azOf(P.B, P.M) }));
    expect([...l.on]).toEqual([]);
    expect(l.legs).toHaveLength(1);
  });
  it('leaves a glass as light does: the same angle in and out', () => {
    for (const a of [10, 90, 200]) {
      const d = (az: number, s: number): { x: number; y: number; z: number } => { const l = Math.hypot(1, s); return { x: Math.sin(az * RAD) / l, y: s / l, z: -Math.cos(az * RAD) / l }; };
      const i = d(toB.az, toB.slope), o = d(a, 0), n = normalOf(i, o), dot = (p: typeof i, q: typeof i): number => p.x * q.x + p.y * q.y + p.z * q.z;
      expect(dot(i, n)).toBeCloseTo(-dot(o, n), 6);
    }
  });
  it('goes into the ice at the knob and comes out at the tooth, level, into the bowl', () => {
    const l = solveLight(put({ B: azOf(P.B, P.M) }));
    expect([...l.on]).toEqual(['B', 'M']);
    expect(l.legs.at(-1)).toMatchObject({ self: 'T', slope: 0 });
    expect(l.legs.at(-1)!.t).toBeGreaterThan(20);
    expect(l.blades.size).toBe(0);
  });
  it('from the globe goes to all sides: in the middle of the ring to all seven, outside it to none', () => {
    const s = put({ B: azOf(P.B, P.M), C: gate, G: F }), l = solveLight(s);
    expect(l.all).toBe(true);
    expect(l.blades.size).toBe(7);
    expect(solveLight(put({ B: azOf(P.B, P.M), C: gate, G: { u: 20, v: 5 } })).all).toBe(false);
  });
  it('wakes one blade at a time from a mirror, never the ring', () => {
    const c = { ...gate }, n = new Set<number>();
    for (let a = 0; a < 360; a += 1) {
      const l = solveLight(put({ B: azOf(P.B, P.M), C: { ...c, az: a } }));
      expect(l.blades.size).toBeLessThan(2);
      for (const i of l.blades.keys()) n.add(i);
    }
    expect(n.size).toBeGreaterThan(1);
  });
  it('stops at him, and goes on when he steps out of it', () => {
    const one = put({ B: azOf(P.B, P.G) }), l = solveLight(one).legs[1]!, him = { u: P.B.u + Math.sin(l.az * RAD) * 5, v: P.B.v + Math.cos(l.az * RAD) * 5 };
    expect(solveLight({ ...one, him: { ...him, h: 0 } }).legs.at(-1)!.on).toBe('him');
    expect(solveLight({ ...one, him: { u: him.u + 1.5, v: him.v + 1.5, h: 0 } }).on.has('G')).toBe(true);
  });
  it('warms the mirror in the snow: light straight on it, and the lit globe that looks at it; nothing else', () => {
    expect(solveLight(put({ B: azOf(P.B, P.C) })).thaw).toBe(true);
    expect(solveLight(put({ B: azOf(P.B, { u: -22, v: 2 }), G: { u: -22, v: 2 } })).thaw).toBe(true);
    for (const s of [START(), put({}), put({ B: azOf(P.B, P.M) }), put({ B: azOf(P.B, P.C) + 12 })]) expect(solveLight(s).thaw).toBe(false);
  });
});

describe('where he stands with his hand on a glass', () => {
  /** Turned round twice with frames of 8 to 34 ms: how he moves. */
  const FRAMES = [16, 8, 17, 34, 16, 11, 25, 8, 33, 16, 16, 9, 28, 17, 12, 34, 8, 22];
  const run = (m: Spot, from: Spot, ok: (u: number, v: number) => boolean, dir: number, light: (az: number) => number[] = () => []): { fast: number; back: number; bad: number; way: number } => {
    const ring = ringOf(m, 1.12, 0.96, ok), s = stanceAt(m, from, ring)!, o = { fast: 0, back: 0, bad: 0, way: 0 };
    let p = placeOf(m, s), was: number[] | null = null, az = azOf(from, m);
    for (let i = 0; i < 900; i++) {
      const dt = FRAMES[(i * 7 + (i >> 3)) % FRAMES.length]! / 1000;
      az = (az + dir * 45 * dt + 360) % 360;
      stepStance(s, (az + 180) % 360, light(az), dt);
      const q = placeOf(m, s), d = [q.u - p.u, q.v - p.v], l = Math.hypot(d[0]!, d[1]!);
      o.fast = Math.max(o.fast, l / dt);
      o.way += l;
      if (!ok(q.u, q.v) && !ok(m.u + (q.u - m.u) * 1.04, m.v + (q.v - m.v) * 1.04) && !ok(m.u + (q.u - m.u) * 0.96, m.v + (q.v - m.v) * 0.96)) o.bad++;
      if (l > 0.002) {
        if (was && was[0]! * d[0]! + was[1]! * d[1]! < 0) o.back++;
        was = d;
      }
      p = q;
    }
    return o;
  };
  it('goes round in the open, softly, and never faster than a walk', () => {
    for (const dir of [1, -1]) {
      const o = run({ u: 0, v: 10 }, { u: 0, v: 11.2 }, () => true, dir);
      expect(o.bad).toBe(0);
      expect(o.back).toBeLessThan(2); // once at most, when he sets off
      expect(o.fast).toBeLessThan(STANCE.most * 1.1);
      expect(o.way).toBeGreaterThan(8);
    }
  });
  it('beside a wall goes only where there is ground, rests where there is no better place, and never trembles', () => {
    for (const w of [0.2, 0.5, 0.8]) for (let side = 0; side < 360; side += 45) for (const dir of [1, -1]) {
      const m = { u: 0, v: 0 }, n = [Math.sin(side * RAD), Math.cos(side * RAD)], ok = (u: number, v: number): boolean => u * n[0]! + v * n[1]! < w;
      const o = run(m, { u: -n[0]! * 1.1, v: -n[1]! * 1.1 }, ok, dir);
      expect(o.bad, `${w} ${side} ${dir}`).toBe(0);
      expect(o.back, `${w} ${side} ${dir}`).toBeLessThan(6); // twice round: a few times he changes his way, 45 times a second is the trembling
      expect(o.fast).toBeLessThan(STANCE.most * 1.25);
    }
  });
  it('steps out of the light, where there is room to', () => {
    const ring = ringOf({ u: 0, v: 0 }, 1.12, 0.96, (u) => u < 0.5), s = stanceAt({ u: 0, v: 0 }, { u: -1, v: 0 }, ring)!;
    for (let i = 0; i < 200; i++) stepStance(s, 90, [270, 200], 1 / 60); // behind it is the wall; light from the west and the south-south-west
    for (const l of [270, 200]) expect(Math.abs(apart(s.a, l))).toBeGreaterThan(STANCE.light - 6);
  });
  it('has nowhere to go on a ring without ground', () => expect(stanceAt({ u: 0, v: 0 }, { u: 1, v: 0 }, ringOf({ u: 0, v: 0 }, 1.1, 1, () => false))).toBeNull());
});

describe('a hand on a mirror', () => {
  const hold = (az: number, stick: number, secs: number, near: { az: number }[] = [], fps = 60): number => { for (let t = 0; t < secs; t += 1 / fps) az = turned(az, stick, 1 / fps, near); return az; };
  it('goes all the way round, both ways, whatever stands there', () => {
    const s = START(), near = targets(P.B, s, 'B');
    for (const dir of [1, -1]) {
      let az = 0, way = 0;
      for (let t = 0; t < 30; t += 1 / 20) { const to = turned(az, dir, 1 / 20, near); way += apart(to, az) * dir; az = to; }
      expect(way).toBeGreaterThan(720);
    }
  });
  it('is slow near whatever can answer, the useless as the useful, and never stops there', () => {
    const v = (az: number): number => Math.abs(apart(turned(az, 1, 1 / 60, [{ az: 100 }]), az)) * 60;
    expect(v(100)).toBeCloseTo(15, 0);
    expect(v(160)).toBeCloseTo(60, 0);
    expect(hold(90, 1, 2, [{ az: 100 }])).toBeGreaterThan(105);
  });
  it('comes to rest in the middle of a thing when let go close to it, and stays where it is elsewhere', () => {
    expect(hold(98.9, 0, 2, [{ az: 100 }])).toBeCloseTo(100, 1);
    expect(hold(97, 0, 2, [{ az: 100 }])).toBe(97);
  });
  it('up on the rim a small push and one back is no harm: the light comes to rest on the lower mirror again', () => {
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0.6, -0.6]] as const) for (const secs of [0.3, 0.5, 0.8]) {
      const s = put({}), near = targets(P.A, s, 'A');
      let a = s.A;
      for (const dir of [1, -1]) for (let t = 0; t < secs; t += 1 / 60) a = turnedRim(a, x * dir, y * dir, 1 / 60, near, t);
      for (let t = 0; t < 1.5; t += 1 / 60) a = turnedRim(a, 0, 0, 1 / 60, near);
      expect(solveLight({ ...s, A: a }).on.has('B'), `${x},${y} for ${secs} s`).toBe(true);
    }
  });
  it('up on the rim goes up and down too, within its frame', () => {
    let a = START().A;
    for (let t = 0; t < 20; t += 1 / 30) a = turnedRim(a, 0, 1, 1 / 30, []);
    expect(Math.atan(a.slope) / RAD).toBeCloseTo(HAND.rim.up, 3);
    for (let t = 0; t < 20; t += 1 / 30) a = turnedRim(a, 0, -1, 1 / 30, []);
    expect(Math.atan(a.slope) / RAD).toBeCloseTo(HAND.rim.down, 3);
  });
});

describe('taking and putting down', () => {
  it('stands a step before him, on the ground, where he could put it', () => {
    const s = put({ C: { u: 5, v: 5 } }), him = { u: 0, v: 5 }, p = putAt(him, 45, s, 'g');
    expect(flat(p, him)).toBeCloseTo(1.25, 1);
    expect(fits(p, s, 'g')).toBe(true);
  });
  it('slides into a beam that is within reach of it, for the mirror as for the globe', () => {
    const s = put({ B: azOf(P.B, P.M), C: { u: -20, v: 14 } }), m = bowl(12), him = { u: m.u + Math.cos(TOOTH * RAD) * 1.9, v: m.v - Math.sin(TOOTH * RAD) * 1.9 };
    for (const load of ['c', 'g'] as const) {
      const p = putAt(him, TOOTH - 90, s, load), t = Object.assign(structuredClone(s), load === 'c' ? { C: { ...s.C, ...p } } : { G: { ...s.G, ...at(p) } });
      expect(solveLight(t).on.has(load === 'c' ? 'C' : 'G'), load).toBe(true);
    }
  });
  it('stands in the light when he stands in it himself, whichever way he looks', () => {
    const s = put({ B: azOf(P.B, P.M), C: { u: -20, v: 14 } });
    for (const t of [10, 13, 17, 20]) for (let az = 0; az < 360; az += 15) for (const load of ['c', 'g'] as const) {
      const p = putAt(bowl(t), az, s, load), n = Object.assign(structuredClone(s), load === 'c' ? { C: { ...s.C, ...p } } : { G: { ...s.G, ...at(p) } });
      expect(solveLight(n).on.has(load === 'c' ? 'C' : 'G'), `${t} m, looking to ${az}, ${load}`).toBe(true);
    }
  });
  it('always finds a place, also with his face to the wall', () => {
    const s = put({});
    for (let u = -36; u < 36; u += 6) for (let v = -44; v < 30; v += 6) {
      if (!stand(u, v)) continue;
      for (const az of [0, 90, 180, 270]) for (const load of ['c', 'g'] as const) expect(stand(...(Object.values(putAt({ u, v }, az, s, load)).slice(0, 2) as [number, number]), 0.3), `${u},${v},${az},${load}`).toBe(true);
    }
  });
  it('never puts a mirror down edge on to its light', () => {
    const m = bowl(12), s = put({ B: azOf(P.B, P.M), C: m });
    for (let a = 0; a < 360; a += 15) expect(Math.abs(apart(firstWay(m, a, s), TOOTH))).toBeGreaterThan(20);
  });
  it('has a place beside the globe for the last picture that takes nobody the light', () => {
    const s = put({ B: azOf(P.B, P.M), C: gate, G: F }), p = besideGlobe(s);
    expect(stand(p.u, p.v, 0.2)).toBe(true);
    expect(solveLight({ ...s, him: { ...p, h: groundAt(p.u, p.v) } }).all).toBe(true);
  });
});

describe('the raising', () => {
  const work = prepare(4, RAISE, raiseSite);
  it('is ton, ten and kan after two pulls, and not long', () => {
    expect(RAISE.beats.map((b) => b.do).join(' ')).toBe('go heave heave go ton ten kan');
    expect(RAISE.beats.filter((b) => isBlow(b.do))).toHaveLength(5);
    expect(secsOf(work)).toBeGreaterThan(8);
    expect(secsOf(work)).toBeLessThan(14);
  });
  it('is watched from over the ground, never from inside a rock or the wall', () => {
    for (let t = 0; t < secsOf(work); t += 0.1) {
      const at = viewAt(work, clockOf(work), t).pos, e = { x: at.x + raiseSite.x, y: at.y, z: at.z + raiseSite.z }; // its sums are round the foot
      expect(e.y, `at ${t.toFixed(1)}`).toBeGreaterThan(heightAt(e.x, e.z) + 0.4);
          }
  });
});

it('nothing said in the dark is long, and Mira never tells more than she can know', () => {
  const all = JSON.stringify([SAY, HINTS, MENU, TITLE, HOW, GOAL]);
  expect(all).not.toMatch(/記憶|前の.{0,4}ボルト|起動/);
  for (const line of Object.values(SAY).flat(2)) expect((line as string).length).toBeLessThan(48);
});
it('nothing written names the next thing to do; only the third answer to whoever asks does', () => {
  const free = JSON.stringify([SAY, GOAL, ...Object.values(HINTS).map((h) => h.slice(0, 2))]);
  expect(free).not.toMatch(/ください|しよう|してみて|まわして|向けて|[0-9０-９]\s*[/／]/);
  expect(BLADES).toHaveLength(7);
});

describe('the hard places (tried by somebody who wants to break it)', () => {
  const load = (w: 'c' | 'g', p: Spot): LightState => {
    const s = put({ B: azOf(P.B, P.M), him: p });
    s.C.free = true;
    Object.assign(w === 'c' ? s.C : s.G, { ...p, on: true });
    return s;
  };
  it('puts everything down near him, where it can stand and be taken again, and never on the smooth ice', () => {
    for (const [u, v] of [[33.5, 17], [32.9, 18.7], [35, 14], [25, 35], [-34, -8.8], [-31, -8.5], [-21.5, -28], [-20.5, -26.5], [-22, -7.2], [36, -10], [3, -30.4], [3, -38], [9.5, 45.4], [-1, -9]] as const) {
      const [x, y] = keepIn(u, v), him = { u: x, v: y };
      for (const w of ['c', 'g'] as const) for (const az of [0, 90, 180, 270]) {
        const s = load(w, him), to = putAt(him, az, s, w), t = `${w} from ${u}, ${v} to ${az}`;
        expect(stand(to.u, to.v, 0.45), t).toBe(true);
        expect(flat(to, him), t).toBeLessThan(4.6);
        expect(Math.abs(groundAt(to.u, to.v) - groundAt(x, y)), t).toBeLessThan(3.2);
        for (let k = 3; k < 24; k++) expect(Math.hypot(to.u - (-34 + (13 * k) / 24.3), to.v - (-7 - (20.5 * k) / 24.3)), t).toBeGreaterThan(1.3);
      }
    }
  });
  it('a place at the foot of a wall is still one after a save has rounded it', () => {
    for (let a = 0; a < 360; a += 3) {
      const [u, v] = keepIn(P.bowl.u + 60 * Math.sin(a * RAD), P.bowl.v + 60 * Math.cos(a * RAD)), r = (x: number): number => Math.round(x * 1000) / 1000, [x, y] = keepIn(r(u), r(v));
      expect(Math.hypot(x - u, y - v)).toBeLessThan(0.05);
      expect(stand(x, y, -9)).toBe(true);
    }
  });
  it('in the last scene all of his shadow falls on the wall, and is seen from inside the ring', () => {
    const c = bowl(23);
    for (const g of [[3.1, -34.5], [3, -33.4], [4.4, -35], [1.6, -33.6], [2.2, -36]] as const) {
      const G = { u: g[0], v: g[1] }, s = put({ B: azOf(P.B, P.M), C: { ...c, az: azOf(c, G) }, G });
      if (!solveLight(s).all) continue;
      const him = besideGlobe(s), v = shadowView(s, him);
      expect(solveLight({ ...s, him: { ...him, h: groundAt(him.u, him.v) } }).all).toBe(true);
      expect(flat(v.eye, F)).toBeLessThan(3.8);
      expect(clearOfIce(v.eye)).toBeGreaterThan(0.8);
      expect(v.at.v).toBeGreaterThan(-20);
    }
  });
});
