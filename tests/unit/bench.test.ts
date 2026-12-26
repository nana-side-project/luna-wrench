// The workbench's own pure parts: the runs of his wrench, and what the gear does to his gait.
import { describe, expect, it } from 'vitest';
import { BEATS, RAISE, SHORT, STUFF, tapHz, type Stuff } from '../../src/audio/bench';
import { SCALE } from '../../src/audio/synth';
import { BoltAnim, type BoltInput } from '../../src/actors/bolt-anim';
import { BENCH_FEEL } from '../../src/config/bench';
import { TOOL_IDS } from '../../src/config/tools';

const runs = { ...BEATS, SHORT, RAISE };
describe('his wrench at the bench', () => {
  it('never knocks only twice: those two knocks belong to the story', () => {
    for (const [k, r] of Object.entries(runs)) {
      expect(r.length, k).toBeGreaterThanOrEqual(5);
      for (let i = 1; i < r.length; i++) expect(r[i]!, k).toBeGreaterThan(r[i - 1]!);
      expect(r[0], k).toBeGreaterThan(0);
      expect(r[r.length - 1], k).toBeLessThan(1);
      // and nothing in it is heard as a pair apart from the rest
      const gaps = r.slice(1).map((t, i) => t - r[i]!);
      expect(Math.max(...gaps) / Math.min(...gaps), k).toBeLessThan(2.9);
    }
  });
  it('the blows are never closer than a tenth of a second', () => {
    const least = (r: readonly number[], secs: number): number => Math.min(...r.slice(1).map((t, i) => (t - r[i]!) * secs));
    for (const r of Object.values(BEATS)) expect(least(r, Math.min(BENCH_FEEL.make, BENCH_FEEL.more))).toBeGreaterThan(0.095);
    expect(least(SHORT, BENCH_FEEL.next / BENCH_FEEL.hurry)).toBeGreaterThan(0.085);
    expect(least(RAISE, BENCH_FEEL.raise)).toBeGreaterThan(0.095);
  });
  it('climbs the scale and stays in it', () => {
    for (const s of ['iron', 'wood', 'wire', 'light'] as Stuff[])
      for (const n of [5, 7, 9]) {
        const hz = Array.from({ length: n }, (_, i) => tapHz(s, i, n));
        hz.forEach((f, i) => (expect(SCALE).toContain(f), i && expect(f).toBeGreaterThanOrEqual(hz[i - 1]!)));
        expect(hz[n - 1]).toBeGreaterThan(hz[0]!);
      }
    for (const k of TOOL_IDS) expect(BEATS[STUFF[k]]).toBeDefined();
  });
});

describe('what he wears changes how he goes', () => {
  const lean = (o: Partial<BoltInput>, v = 6): { pitch: number; roll: number } => {
    const A = new BoltAnim(() => 0);
    const i: BoltInput = { dt: 1 / 60, t: 0, x: 0, y: 0, z: 0, face: 0, vx: 0, vz: v, vy: 0, ground: true, lie: 0, wait: 0, stumble: 0, tilt: 0, strike: null, dig: false, weld: false, carry: false, reveal: false, look: null, blink: false, heave: null, give: false, load: 0, glad: false, ...o };
    let pitch = 0, lo = 9, hi = -9, n = 0;
    for (let k = 0; k < 240; k++) {
      i.t += i.dt;
      i.z += i.vz * i.dt;
      A.update(i);
      if (k < 90) continue;
      const { x, y, z, w } = A.joints.Body.q, roll = Math.asin(2 * (x * y + z * w));
      pitch += Math.asin(2 * (w * x - y * z));
      n++;
      lo = Math.min(lo, roll);
      hi = Math.max(hi, roll);
      expect([x, y, z, w].every(Number.isFinite)).toBe(true);
    }
    return { pitch: pitch / n, roll: hi - lo };
  };
  it('he leans into it when the rake pulls, only on the move', () => {
    expect(lean({ haul: 0.6 }).pitch).toBeGreaterThan(lean({}).pitch + 0.04);
    expect(Math.abs(lean({ haul: 0.6 }, 0).pitch - lean({}, 0).pitch)).toBeLessThan(0.01);
  });
  it('a large full basket bends him and sways after him, an empty small one hardly', () => {
    const none = lean({}), small = lean({ pack: 0.25 }), large = lean({ pack: 0.75, load: 1 });
    expect(large.pitch).toBeGreaterThan(none.pitch + 0.05);
    expect(large.roll).toBeGreaterThan(none.roll * 1.25);
    expect(Math.abs(small.pitch - none.pitch)).toBeLessThan(0.02);
  });
  it('the wrench goes up and down over the piece', () => {
    const A = new BoltAnim(() => 0), at = (work: number): number => {
      const i = { dt: 1 / 60, t: 0, x: 0, y: 0, z: 0, face: 0, vx: 0, vz: 0, vy: 0, ground: true, lie: 0, wait: 0, stumble: 0, tilt: 0, strike: null, dig: false, weld: false, carry: false, reveal: false, look: null, blink: false, heave: null, give: false, load: 0, glad: false, work };
      for (let k = 0; k < 60; k++) A.update(i);
      return A.joints.HandL.p.y;
    };
    const up = at(0), down = at(1);
    expect(up - down).toBeGreaterThan(0.2);
    expect(A.eyes.focus).toBeGreaterThan(0.9);
  });
});
