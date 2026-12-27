// The scenes in which the first of each tool is made (config/craft.ts), their rhythm and their sums (fx/craft-score.ts).
import { describe, expect, it } from 'vitest';
import { CRAFT } from '../../src/config/craft';
import { TOOLS, type ToolId } from '../../src/config/tools';
import { BENCH_FEEL } from '../../src/config/bench';
import { SCALE, note } from '../../src/audio/synth';
import { grown, hammer, heat, isBlow, lengthOf, momentsOf, share, stepOf, viewAt, wayAt } from '../../src/fx/craft-score';

const all = Object.entries(CRAFT) as [ToolId, NonNullable<(typeof CRAFT)[ToolId]>][];
describe('the first of each tool', () => {
  it('has a scene, for every tool the bench sells now', () => {
    expect(all.map(([k]) => k).sort()).toEqual((Object.keys(TOOLS) as ToolId[]).filter((k) => TOOLS[k].ready).sort());
  });
  it('lasts 6 to 8 s for the first rake, 3 to 5 s for the others, and a further level about 1.5 to 2 s', () => {
    for (const [k, c] of all) {
      const [least, most] = k === 'width' ? [6, 8] : [3, 5];
      expect(lengthOf(c), k).toBeGreaterThanOrEqual(least!);
      expect(lengthOf(c), k).toBeLessThanOrEqual(most! + 0.05);
    }
    const more = BENCH_FEEL.more + BENCH_FEEL.show + BENCH_FEEL.proud;
    expect(more).toBeGreaterThanOrEqual(1.5);
    expect(more).toBeLessThanOrEqual(2);
  });
  it('is hammered in one run that is never heard as two knocks, climbs the scale and ends on its last blow', () => {
    for (const [k, c] of all) {
      const at = momentsOf(c), blows = c.steps.flatMap((s, i) => (isBlow(s.do) ? [{ s, t: at[i]! }] : [])), gaps = blows.slice(1).map((b, i) => b.t - blows[i]!.t);
      expect(blows.length, k).toBeGreaterThanOrEqual(5);
      expect(Math.min(...gaps), k).toBeGreaterThan(0.2);
      expect(Math.max(...gaps) / Math.min(...gaps), k).toBeLessThan(2.9);
      expect(blows.map((b) => b.s.do).indexOf('kan'), k).toBe(blows.length - 1);
      const hz = blows.map((b) => note(b.s.note!));
      hz.forEach((f, i) => (expect(SCALE, k).toContain(f), i && expect(f, k).toBeGreaterThan(hz[i - 1]!)));
    }
  });
  it('every blow falls: on its second the wrench is on the metal, raised before and after', () => {
    for (const [k, c] of all) {
      const at = momentsOf(c);
      c.steps.forEach((s, i) => {
        if (!isBlow(s.do)) return;
        expect(hammer(c, at, at[i]!).raise, k).toBeLessThan(0.02);
        expect(hammer(c, at, at[i]!).work, k).toBeCloseTo(1, 3);
        expect(hammer(c, at, at[i]! - 0.12).raise, k).toBeGreaterThan(0.3);
      });
      expect(hammer(c, at, 0).work, k).toBe(0);
      expect(hammer(c, at, lengthOf(c)).work, k).toBe(0);
      // and never jumps
      for (let t = 0; t < lengthOf(c); t += 1 / 120) expect(Math.abs(hammer(c, at, t + 1 / 120).work - hammer(c, at, t).work), k).toBeLessThan(0.1);
    }
  });
  it('the piece comes with its blow, whole at the last, and has cooled when the game goes on', () => {
    for (const [k, c] of all) {
      const at = momentsOf(c), n = c.steps.filter((s) => isBlow(s.do)).length, last = at[n - 1]!;
      for (let i = 1; i <= n; i++) {
        expect(grown(c, at, { from: i }, at[i - 1]! - 0.01), k).toBe(-1);
        expect(grown(c, at, { from: i, there: true }, at[i - 1]! - 0.01), k).toBe(0);
        expect(grown(c, at, { from: i }, last + 0.35), k).toBeCloseTo(1, 5);
      }
      expect(heat(c, at, at[0]!), k).toBeGreaterThan(heat(c, at, last + 1) + 0.1);
      expect(heat(c, at, lengthOf(c)), k).toBeLessThan(0.01);
    }
  });
  it('the view and his heading never jump; with reduced motion the view only cuts', () => {
    const far = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
    for (const [k, c] of all) {
      const at = momentsOf(c), places = new Set<string>();
      for (let t = 0; t < lengthOf(c); t += 1 / 60) {
        const a = viewAt(c, at, t, false), b = viewAt(c, at, t + 1 / 60, false);
        expect(far(a.eye, b.eye), k).toBeLessThan(0.25);
        expect(far(a.look, b.look), k).toBeLessThan(0.25);
        expect(Math.abs(wayAt(c, at, t + 1 / 60).turned - wayAt(c, at, t).turned), k).toBeLessThan(0.25);
        places.add(viewAt(c, at, t, true).eye.join());
      }
      expect(places.size, k).toBe(1 + c.steps.filter((s) => s.cam).length);
    }
  });
  it('it is on him before he tries it, and the rake is pulled some metres at a walk', () => {
    for (const [k, c] of all) {
      const hang = stepOf(c, 'hang')!;
      expect(share(hang, lengthOf(c)), k).toBe(1);
      for (const d of ['walk', 'hop', 'toss', 'draw'] as const) expect(stepOf(c, d)?.at ?? 99, k).toBeGreaterThanOrEqual(hang.at + (d === 'walk' ? 0 : hang.s.secs! - 0.01));
      if (k === 'width') expect(wayAt(c, momentsOf(c), lengthOf(c)).out).toBeGreaterThan(3);
      const w = stepOf(c, 'walk');
      if (w) expect((1.5 * w.s.far!) / w.s.secs!, k).toBeLessThan(2.6);
    }
  });
});
