// What she answers in the dark crater, in every state one can think of, also out of order: never something that is not so where he stands.
import { describe, expect, it } from 'vitest';
import { BOWL, RIM, answerOf, moves, type AskState } from '../../src/chapters/ch2/dark/ask';
import { bare } from '../../src/chapters/ch2/dark/carry';
import * as lines from '../../src/chapters/ch2/dark/lines';
import { START, at, solveLight, type Lit, type LightState } from '../../src/world/dark/light';
import { PLAN as P, RAD, azOf, flat, groundAt, stand, type Spot } from '../../src/world/dark/plan';

const F = P.flower, to = (q: Spot & { h: number }): LightState['A'] => ({ az: azOf(P.A, q), slope: (q.h - P.A.h) / flat(P.A, q) });
const tooth = azOf(P.T, { u: P.rocks.end[0], v: P.rocks.end[1] }), beam = (t: number): Spot => ({ u: P.T.u + Math.sin(tooth * RAD) * t, v: P.T.v + Math.cos(tooth * RAD) * t });
const gate = (() => {
  for (let t = 4; t < 26; t += 0.5) {
    const c = beam(t), s = START();
    if (!stand(c.u, c.v, 0.5)) continue;
    s.A = to(P.B);
    s.B.az = azOf(P.B, P.M);
    Object.assign(s.C, c, { az: azOf(c, F), free: true });
    Object.assign(s.G, at(F));
    if (solveLight(s).all) return { ...c, az: azOf(c, F) };
  }
  throw new Error('no place for the mirror');
})();
const places: Record<string, Spot> = { rim: { u: 10.5, v: 46.7 }, falling: { u: 4, v: 35 }, 'at B': { u: -6.5, v: 7.8 }, 'floor open': { u: 18, v: 5 }, 'at C': { u: -18, v: -3.2 }, camp: { u: -33, v: -3.4 }, bowl: { u: 14, v: -27.5 }, mouth: { u: 3, v: -28 }, knob: { u: 4, v: -5.6 }, 'way up': { u: 33, v: 26 } };
const As = [null, to(P.B), to(P.G), { az: 150, slope: -0.6 }], Bs = [186, azOf(P.B, P.M), 169, azOf(P.B, P.C), azOf(P.B, P.G), 90];
const Cs = [null, { ...P.C, az: 280 }, 'back', { u: 20, v: 8, az: 30 }, { ...gate, az: gate.az + 60 }, gate, { u: -8, v: -37, az: 0 }] as const, Gs = [null, 'back', { u: 22, v: 0 }, { u: -10, v: -30 }, { u: F.u, v: F.v }, { u: F.u + 2, v: F.v + 1 }] as const;
const seens = [{}, { blade: true }, { blade: true, vein: true }, { blade: true, vein: true, bend: true }];

interface Case { s: AskState; on: Lit['on']; bare: Lit['on']; alone: AskState; what: string }
/** every `step`-th state */
function* cases(step: number): Generator<Case> {
  let n = 0;
  for (const [name, p] of Object.entries(places)) for (const [ia, A] of As.entries()) for (const B of Bs) for (const [ic, c] of Cs.entries()) for (const [ig, g] of Gs.entries()) for (const s0 of seens) for (const floor of [false, true]) {
    const h = groundAt(p.u, p.v), rim = h > RIM;
    if ((c === 'back' && g === 'back') || (!floor && (!(rim || name === 'falling') || c || g || 'vein' in s0))) continue; // whoever was never down has moved nothing there
    if (n++ % step) continue;
    const l = START();
    if (A) l.A = A;
    l.B.az = B;
    if (c === 'back') Object.assign(l.C, { ...p, az: 20, free: true, on: true });
    else if (c) Object.assign(l.C, c, { free: true });
    if (g === 'back') Object.assign(l.G, { ...p, h: h + P.G.carried, on: true });
    else if (g) Object.assign(l.G, at(g));
    l.him = { ...p, h };
    const seen: AskState['seen'] = { ...s0, floor }, now = solveLight(l), set = solveLight(bare(l, c === 'back' ? 'c' : g === 'back' ? 'g' : null));
    if (now.all || set.all) continue;
    if (now.blades.size) seen.blade = true;
    if (now.on.has('M')) seen.vein = true;
    if (now.on.has('C') && now.blades.size && now.legs.some((x) => x.self === 'T')) seen.bend = true;
    const s: AskState = { h, chute: name === 'falling', set, awake: [...now.blades.values()].filter((k) => k >= 0.05).length, free: c !== null, globeInRing: !!g && g !== 'back' && flat(g, F) < F.r - 0.5, seen,
      atDark: h < 3 && ((flat(p, P.B) < 3.6 && !now.on.has('B')) || (c !== 'back' && flat(p, l.C) < 2.9 && !now.on.has('C'))) };
    // the same place with nobody in the light
    const alone: AskState = { ...s, set: solveLight(bare({ ...l, him: null }, c === 'back' ? 'c' : g === 'back' ? 'g' : null)) };
    yield { s, on: now.on, bare: set.on, alone, what: `${name}, A ${ia}, B ${B.toFixed(0)}, C ${ic}, G ${ig}, ${Object.keys(seen).join(' ')}, down before: ${floor}` };
  }
}
/** Is that line so, for him, there? */
function holds({ s, on, bare: set }: Case, row: string, i: number): boolean {
  const rim = s.h > RIM, floor = !!s.seen.floor, dark = !set.has('B') && !set.has('M');
  switch (row) {
    case 'dark': return dark && rim;
    case 'up': return dark && !rim && (i > 0 || s.atDark || (!set.has('C') && !set.has('G')));
    case 'down': return !dark && (rim || s.chute);
    case 'vein': return !set.has('M') && (i === 0 ? !!s.seen.blade && !rim : i === 1 ? !rim : !rim || floor); // in the bowl the second has words of its own
    case 'free': return !s.free && (i === 2 ? !rim || floor : !rim);
    case 'bend': return set.has('M') && (i === 2 ? !rim || floor : i === 0 ? !rim && (!set.has('C') || s.awake === 0) : !rim && !set.has('C'));
    case 'sleep': return s.globeInRing && !on.has('G') && (i !== 1 || !set.has('C')) && (!rim || (i === 2 && floor));
    case 'ring': return i === 0 ? s.awake === 1 && !rim : i === 1 ? !rim : set.has('M');
  }
  return false;
}

describe('what she answers', () => {
  const all = [...cases(11)];
  it('is so, wherever he is and in whatever order he has done things', () => {
    expect(all.length).toBeGreaterThan(2500);
    const wrong: string[] = [];
    for (const c of all) for (let n = 0; n < 5; n++) {
      const a = answerOf(c.s, n);
      if (!holds(c, a.row, a.i)) wrong.push(`${a.row}[${a.i}] ${c.what}`);
      expect((lines.HINTS[a.row] as readonly string[])[a.i]).toBeTruthy();
    }
    expect(wrong).toEqual([]);
  });
  it('goes on from line to line and stays at the last; below the rim it never speaks as up there', () => {
    for (const { s } of all) {
      const a = [0, 1, 2, 3, 4, 5].map((n) => answerOf(s, n));
      expect(new Set(a.map((x) => x.count)).size).toBe(1);
      for (let n = 1; n < 6; n++) if (a[n]!.row === a[n - 1]!.row) expect(a[n]!.i).toBeGreaterThanOrEqual(a[n - 1]!.i);
      expect(a[5]).toEqual(a[4]);
      if (s.h <= RIM) expect(a.some((x) => x.row === 'dark')).toBe(false);
      else if (!s.seen.floor) for (const x of a) expect(['dark', 'down']).toContain(x.row);
    }
  });
  it('does not change because he, or what he carries, stands in a beam for a moment', () => {
    for (const { s, alone } of all) for (const n of [0, 2]) expect(answerOf(s, n)).toEqual(answerOf(alone, n));
  });
});
describe('the words', () => {
  it('say that light moves only where light is under his hand', () => {
    const on: Lit['on'] = new Set(['B', 'G']);
    expect([moves('A', on), moves('B', on), moves('C', on), moves('G', on), moves(null, on), moves('A', new Set())]).toEqual([true, true, false, true, false, true]);
  });
  it('of a hint fit one line, and name no point of the compass, no next thing and no distance', () => {
    for (const t of [...Object.values(lines.HINTS).flat(), lines.UP_AT_GLASS, lines.VEIN_IN_BOWL, lines.HOW_DARK.touch]) {
      expect(t.length, t).toBeLessThanOrEqual(28);
      expect(t).not.toMatch(/[東西南北次]|[0-9０-９]\s*(m|メートル)/);
    }
  });
});
