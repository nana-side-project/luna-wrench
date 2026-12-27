// The dark crater floor in numbers: where one may walk, how the light goes from mirror to mirror, how a plate is found, and the raising of the fallen mirror.
import { describe, expect, it } from 'vitest';
import { FIND, look, pingGap } from '../../src/chapters/ch2/dark/find';
import { RAISE, raiseSite } from '../../src/chapters/ch2/dark/raise-score';
import { GOAL, HINTS, HOW, MARK, SAY, TITLE } from '../../src/chapters/ch2/dark/lines';
import { clockOf, isBlow, prepare, secsOf, viewAt } from '../../src/story/mend-score';
import { AIM, ANSWER, apart, beamWay, normalOf, toward, trace, turned, way } from '../../src/world/dark/beams';
import { BOULDER, F, FLOOR_Y, ICE, MIRROR, PLATES, RAMP_FOOT, RAMP_TOP, ROCKS, START, keepIn, rimR } from '../../src/world/dark/plan';
import { heightAt } from '../../src/world/terrain';

const far = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

describe('where he may walk', () => {
  it('leaves everything he has to reach within reach', () => {
    for (const p of [START, RAMP_FOOT, ...PLATES, MIRROR.near, MIRROR.far, ICE]) expect(far(keepIn(p.x, p.z), p)).toBeLessThan(0.6);
  });
  it('lets him go down the ramp in one way, never a step too high', () => {
    let y = heightAt(RAMP_TOP.x, RAMP_TOP.z);
    for (let k = 0; k <= 1; k += 0.005) {
      const x = RAMP_TOP.x + (RAMP_FOOT.x - RAMP_TOP.x) * k, z = RAMP_TOP.z + (RAMP_FOOT.z - RAMP_TOP.z) * k, p = keepIn(x, z);
      expect(far(p, { x, z })).toBeLessThan(2.2);
      expect(Math.abs(heightAt(p.x, p.z) - y)).toBeLessThan(0.5);
      y = heightAt(p.x, p.z);
    }
    expect(y).toBeLessThan(FLOOR_Y + 0.6);
  });
  it('keeps him off the walls, all round', () => {
    for (let a = 0; a < 6.28; a += 0.1) {
      const r = rimR(a) + 20, p = keepIn(F.L(0, 0).x + Math.sin(a) * r, F.L(0, 0).z - Math.cos(a) * r), h = heightAt(p.x, p.z) - FLOOR_Y;
      const { u, v } = F.toLocal(p), onRim = v > 22.8 && Math.abs(u) < 7.6, onRamp = Math.abs((u + 19) * 18.2 - (v - 5) * 19) / Math.hypot(18.2, 19) < 2.2;
      expect(h < 1 || onRim || onRamp, `${a.toFixed(1)}: ${h.toFixed(1)} m up`).toBe(true);
    }
  });
});

describe('the way of the light', () => {
  const from = MIRROR.near;
  it('goes from the near mirror to the far one, and from there into the ice', () => {
    const one = trace(from, beamWay('near', ANSWER.near), heightAt), gap = far(from, MIRROR.far);
    expect(one.len).toBeGreaterThan(gap - 0.8);
    expect(trace(MIRROR.far, beamWay('far', ANSWER.far), heightAt).len).toBeGreaterThan(far(MIRROR.far, ICE) - 0.5);
  });
  it('cannot go straight to the ice: the great boulder stands between', () => {
    const hit = trace(from, way(from, { x: ICE.x, y: ICE.y + 0.9, z: ICE.z }), heightAt);
    expect(ROCKS[hit.on as number]).toMatchObject({ x: BOULDER.x, z: BOULDER.z });
    expect(hit.len).toBeLessThan(far(from, ICE) - 4);
  });
  it('leaves a mirror as light does: the same angle in and out', () => {
    for (const a of [0, 1, -2]) {
      const i = way(MIRROR.rim, from), o = beamWay('near', a), n = normalOf(i, o), dot = (p: typeof i, q: typeof i): number => p.x * q.x + p.y * q.y + p.z * q.z;
      expect(dot(i, n)).toBeCloseTo(-dot(o, n), 6);
    }
  });
  it('comes to rest where it should when the stick is let go near it, and nowhere else', () => {
    for (const w of ['near', 'far'] as const) {
      for (const off of [-0.14, -0.06, 0.06, 0.14]) {
        let a = ANSWER[w] + off;
        for (let t = 0; t < 2; t += 1 / 60) a = turned(w, a, 0, 1 / 60);
        expect(Math.abs(apart(a, ANSWER[w]))).toBeLessThan(AIM.catch);
      }
      expect(turned(w, ANSWER[w] + 0.5, 0, 1 / 60)).toBe(ANSWER[w] + 0.5);
    }
  });
  it('is found by whoever stops there, not by whoever goes on turning', () => {
    // the stick held: it goes on past, on a slow machine too
    for (const fps of [20, 60]) {
      let a = ANSWER.near - 0.5, passed = 0;
      for (let t = 0; t < 4; t += 1 / fps) (a = turned('near', a, 1, 1 / fps)), (passed ||= a > ANSWER.near + AIM.near ? 1 : 0);
      expect(passed).toBe(1);
    }
  });
  it('is slow past the right place, slow enough to stop, and quick elsewhere', () => {
    const v = (a: number): number => Math.abs(turned('near', a, 1, 1 / 60) - a) * 60;
    expect(v(ANSWER.near + 0.01)).toBeLessThan(0.4);
    expect(v(ANSWER.near + 1)).toBeCloseTo(1.05, 2);
    let a = ANSWER.near - 0.05, t = 0;
    for (; a < ANSWER.near + AIM.near; t += 1 / 60) a = turned('near', a, 1, 1 / 60);
    expect(t).toBeGreaterThan(0.25);
  });
});

describe('finding a plate', () => {
  it('sees what lies in the lamp, and nothing behind a rock', () => {
    const p = PLATES[0]!, at = { x: p.x + 6, z: p.z }, a = toward(at, p);
    expect(look(at, a, p)).toMatchObject({ lit: true, clear: true });
    expect(look(at, a + 1, p).lit).toBe(false);
    const behind = { x: BOULDER.x + 4, z: BOULDER.z }, past = { x: BOULDER.x - 4, z: BOULDER.z };
    expect(look(behind, toward(behind, past), past)).toMatchObject({ lit: false, clear: false });
  });
  it('is a way of three plates: from no plate can the next one but one be made out, and never two at one spot by a turn alone', () => {
    const made = (from: { x: number; z: number }, p: (typeof PLATES)[number]): boolean => { const l = look(from, toward(from, p), p); return l.lit && l.near; };
    for (const p of PLATES) expect(made(MIRROR.near, p), 'from the lit mirror it only twinkles').toBe(false);
    PLATES.slice(0, -1).forEach((p, i) => expect(made(p, PLATES[i + 1]!), `from plate ${i}`).toBe(false));
  });
  it('answers quicker the nearer he looks, and not at all behind his back', () => {
    const gap = (deg: number): number | null => pingGap({ off: (deg * Math.PI) / 180, dist: 9, clear: true, lit: false, near: false });
    expect(gap(0)!).toBeLessThan(gap(30)!);
    expect(gap(30)!).toBeLessThan(gap(FIND.from - 1)!);
    expect(gap(FIND.from + 1)).toBeNull();
    expect(gap(180)).toBeNull();
  });
  it('has each plate point to the next, and the last to the fallen mirror', () => {
    const next = [PLATES[1]!, PLATES[2]!, MIRROR.far];
    PLATES.forEach((p, i) => expect(Math.abs(apart(p.to, toward(p, next[i]!)))).toBeLessThan(1e-6));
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
      for (const r of ROCKS) expect(far(e, r)).toBeGreaterThan(r.r);
    }
  });
});

it('nothing said in the dark is long, and Mira never tells more than she can know', () => {
  const all = JSON.stringify([SAY, HINTS, MARK, TITLE, HOW, GOAL]);
  expect(all).not.toMatch(/記憶|前の.{0,4}ボルト|起動/);
  for (const line of Object.values(SAY).flat(2)) expect((line as string).length).toBeLessThan(48);
});
