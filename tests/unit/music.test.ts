import { describe, expect, it } from 'vitest';
import { CUES, PHRASES, REWARDS, type Place, type Time } from '../../src/audio/music/phrases';
import { MAX_VOICES, midiOf, parse, perform, ROLL, soundsUntil, type Score } from '../../src/audio/music/score';
import { createScheduler, type MusicScene } from '../../src/audio/music/scheduler';
import { phaseOf, placeAt, timeAt } from '../../src/audio/music/where';
import { REWARD_PACE, TEST_FIRE } from '../../src/config/tuning';
import { mulberry32 } from '../../src/core/math';
import { BASES, RABBIT, SKIP_START, VIEW, Z4 } from '../../src/world/layout';

const scene = (o: Partial<MusicScene> = {}): MusicScene => ({ place: 'plain', time: 'dawn', phase: 'play', moving: true, speaking: false, carrying: false, ...o });
const DT = 0.05;
const ALL_CUES: [string, Score][] = [...Object.entries(CUES), ...REWARDS.map((s, i): [string, Score] => [`reward${i + 1}`, s])];

/** Play for `seconds`; returns the start, end and id of each phrase. */
function run(seed: number, seconds: number, at: (t: number) => MusicScene) {
  const s = createScheduler(seed), log: { t: number; end: number; id: string; notes: ReturnType<typeof perform> }[] = [];
  for (let i = 0; i * DT < seconds; i++) {
    const notes = s.update(DT, at(i * DT));
    if (notes) log.push({ t: i * DT, end: i * DT + soundsUntil(notes), id: s.state.playing!, notes });
  }
  return log;
}
const silence = (log: { t: number; end: number }[], seconds: number): number => 1 - log.reduce((m, p) => m + Math.min(seconds, p.end) - p.t, 0) / seconds;

describe('the score', () => {
  it('reads times, touches, rolls and pedal', () => {
    const s = parse('0 D2.34~A2.3 1.5 F#4.5 | 3 C#5.42');
    expect(s.notes.map((n) => n.midi)).toEqual([38, 45, 66, 73]);
    expect(s.notes[1].at).toBeCloseTo(ROLL);
    expect(s.notes[1].vel).toBeCloseTo(0.3);
    expect(s.notes.map((n) => n.span)).toEqual([0, 0, 0, 1]);
    expect(s.lifts).toEqual([3]);
    expect(midiOf('A4')).toBe(69);
    expect(() => parse('0 H4.4')).toThrow();
  });
  it('has at least 28 phrases of 3 to 14 seconds, each written once, for every place and time', () => {
    expect(PHRASES.length).toBeGreaterThanOrEqual(28);
    expect(new Set(PHRASES.map((p) => p.id)).size).toBe(PHRASES.length);
    for (const p of PHRASES) {
      const last = Math.max(...p.score.notes.map((n) => n.at));
      expect(last, p.id).toBeGreaterThanOrEqual(3);
      expect(last, p.id).toBeLessThanOrEqual(14);
    }
    for (const place of ['plain', 'rocket', 'cold', 'ruin', 'rabbit'] as Place[])
      for (const time of ['dawn', 'day', 'dusk', 'night'] as Time[])
        expect(PHRASES.filter((p) => !p.isAnswer && p.where.includes(place) && p.when.includes(time)).length, `${place} ${time}`).toBeGreaterThanOrEqual(3);
  });
  it('stays in D with its two modal colours, softly, between A1 and A6', () => {
    const scale = new Set([2, 4, 6, 7, 9, 11, 1, /* G# C */ 8, 0]);
    let core = 0, all = 0;
    for (const [id, s] of [...PHRASES.map((p): [string, Score] => [p.id, p.score]), ...ALL_CUES]) {
      for (const n of s.notes) {
        expect(scale.has(n.midi % 12), `${id} ${n.midi}`).toBe(true);
        expect(n.midi, id).toBeGreaterThanOrEqual(33);
        expect(n.midi, id).toBeLessThanOrEqual(93);
        expect(n.vel, id).toBeLessThanOrEqual(0.62);
        all++;
        if ([2, 4, 6, 9, 11].includes(n.midi % 12)) core++;
      }
      // G# and C never meet in one phrase, and neither is ever loud.
      const pcs = s.notes.map((n) => n.midi % 12);
      expect(pcs.includes(8) && pcs.includes(0), id).toBe(false);
      for (const n of s.notes) if (n.midi % 12 === 8 || n.midi % 12 === 0) expect(n.vel, id).toBeLessThanOrEqual(0.37);
    }
    expect(core / all).toBeGreaterThan(0.8);
  });
  it('never strikes a close second in the bass, and gives low chords room', () => {
    for (const p of PHRASES)
      for (const a of p.score.notes)
        for (const b of p.score.notes)
          if (a.span === b.span && a.midi < 50 && b.midi > a.midi) expect(b.midi - a.midi, p.id).toBeGreaterThanOrEqual(5);
  });
  it("grows Mira's motif with each part and brings it home only at the fourth", () => {
    const top = REWARDS.map((s) => s.notes.filter((n) => n.midi >= 69).map((n) => n.midi));
    const motif = [69, 78, 76, 71], home = 74;
    expect(top[0]).toEqual(motif.slice(0, 2));
    expect(top[1]).toEqual(motif.slice(0, 3));
    expect(top[2]).toEqual(motif.slice(0, 4));
    expect(top[3].slice(0, 4)).toEqual(motif);
    expect(top[3].at(-1)).toBe(home);
  });
  it('settles a part before Mira speaks, without spending the motif', () => {
    const notes = CUES.installed.notes;
    expect(Math.max(...notes.map((n) => n.at))).toBeLessThan(REWARD_PACE.before / 1000);
    expect(notes.some((n) => n.midi >= 70)).toBe(false);
  });
  it('waits with the piano until the chime and the word of a match or a find are over', () => {
    expect(CUES.match.notes[0].at).toBeGreaterThanOrEqual(1.5);
    expect(CUES.found.notes[0].at).toBeGreaterThanOrEqual(2);
  });
  it('never has a tune that goes a minor third up and then to the note a fourth below or a fifth above (a famous lullaby)', () => {
    for (const [id, s] of [...PHRASES.map((p): [string, Score] => [p.id, p.score]), ...ALL_CUES]) {
      // The tune, heard three ways: every note from D4 up, from A4 up, and the highest of what is struck together.
      const chordTop = s.notes.filter((n) => n.midi >= 59 && !s.notes.some((o) => o !== n && o.midi > n.midi && Math.abs(o.at - n.at) < 0.24));
      for (const tune of [s.notes.filter((n) => n.midi >= 62), s.notes.filter((n) => n.midi >= 69), chordTop]) {
        const steps = tune.slice(1).map((n, i) => n.midi - tune[i].midi);
        expect(steps.some((d, i) => d === 3 && (steps[i + 1] === -5 || steps[i + 1] === 7)), id).toBe(false);
      }
    }
  });
});

describe('a performance', () => {
  it('uses at most 10 voices, damps the old harmony, and is never twice the same', () => {
    for (const [id, s] of [...PHRASES.map((p): [string, Score] => [p.id, p.score]), ...ALL_CUES]) {
      for (let seed = 1; seed < 6; seed++) {
        const notes = perform(s, mulberry32(seed));
        for (const n of notes) {
          expect(notes.filter((o) => o.at <= n.at && o.end > n.at).length, id).toBeLessThanOrEqual(MAX_VOICES);
          expect(n.end, id).toBeGreaterThan(n.at);
        }
      }
    }
    const a = perform(PHRASES[0].score, mulberry32(1)), b = perform(PHRASES[0].score, mulberry32(2));
    expect(a[3].at).not.toBe(b[3].at);
    expect(perform(PHRASES[0].score, mulberry32(1))).toEqual(a);
  });
  it('lets the old harmony overlap the new one, but not for long', () => {
    for (const p of PHRASES.filter((q) => q.score.lifts.length)) {
      const lift = p.score.lifts[0], old = perform(p.score, () => 0.5, 1).filter((n) => n.at < lift - 0.05);
      const last = Math.max(...old.map((n) => n.end));
      expect(last, p.id).toBeGreaterThan(lift + 0.5);
      expect(last, p.id).toBeLessThan(lift + 0.9);
    }
  });
  it("brings the test fire home together with Bolt's hop, every time", () => {
    // it is asked for TEST_FIRE.lead before the flame, and music.ts starts it 0.45 s later; the high note of cue('joy') comes 0.13 s into the cue
    const hop = (TEST_FIRE.lead + TEST_FIRE.burn + TEST_FIRE.sputter) / 1000 + 0.13;
    for (let seed = 1; seed < 40; seed++) {
      const home = createScheduler(seed).cue(CUES.fire).find((n) => n.midi === 74)!;
      expect(Math.abs(0.45 + home.at - hop)).toBeLessThan(0.05);
    }
  });
});

describe('the scheduler', () => {
  it('leaves 60 to 85 percent of an hour silent, everywhere', () => {
    for (const place of ['plain', 'rocket', 'cold', 'ruin', 'rabbit'] as Place[])
      for (const time of ['dawn', 'night'] as Time[])
        for (const seed of [1, 2, 3]) {
          const q = silence(run(seed, 3600, (t) => scene({ place, time, moving: t % 60 < 40 })), 3600);
          expect(q, `${place} ${time} ${seed}`).toBeGreaterThan(0.6);
          expect(q, `${place} ${time} ${seed}`).toBeLessThan(0.85);
        }
  });
  it('rests 24 to 100 seconds between groups, longer after a while, and starts soon', () => {
    const log = run(5, 7200, () => scene());
    expect(log[0].t).toBeGreaterThan(2);
    expect(log[0].t).toBeLessThan(8);
    const gaps = log.slice(1).map((p, i) => ({ t: p.t, gap: p.t - log[i].end })).filter((g) => g.gap > 6);
    for (const g of gaps) {
      expect(g.gap).toBeGreaterThan(23.5);
      expect(g.gap).toBeLessThan(101);
    }
    const mean = (l: typeof gaps): number => l.reduce((m, g) => m + g.gap, 0) / l.length;
    expect(mean(gaps.filter((g) => g.t > 3600))).toBeGreaterThan(mean(gaps.filter((g) => g.t < 900)) + 4);
  });
  it('never repeats a phrase at once, and answers every question', () => {
    for (const place of ['plain', 'rocket', 'cold', 'ruin', 'rabbit'] as Place[]) {
      const log = run(7, 3600, () => scene({ place }));
      for (let i = 1; i < log.length; i++) {
        expect(log[i].id).not.toBe(log[i - 1].id);
        const before = PHRASES.find((p) => p.id === log[i - 1].id)!, p = PHRASES.find((q) => q.id === log[i].id)!;
        if (before.answer) expect(p.id).toBe(before.answer);
        if (p.isAnswer) expect(before.answer).toBe(p.id);
      }
    }
  });
  it('never brings a phrase back within five minutes, however Bolt wanders', () => {
    const places: Place[] = ['plain', 'rocket', 'cold', 'ruin', 'rabbit', 'well', 'lit'];
    for (const time of ['dawn', 'day', 'dusk', 'night'] as Time[])
      for (const at of [...places.map((place) => (): MusicScene => scene({ place, time })), (t: number) => scene({ place: places[Math.floor(t / 70) % 5], time, carrying: t % 300 > 200, moving: t % 60 < 40 })]) {
        const last = new Map<string, number>();
        for (const p of run(13, 3600, at)) {
          expect(p.t - (last.get(p.id) ?? -Infinity), `${p.id} ${time}`).toBeGreaterThanOrEqual(300);
          last.set(p.id, p.t);
        }
      }
  });
  it('waits for the end of what Mira says', () => {
    for (const p of run(3, 1800, (t) => scene({ speaking: t % 40 < 25 }))) {
      expect(p.t % 40, p.id).toBeGreaterThan(26);
    }
  });
  it('is silent in the opening', () => {
    expect(run(1, 600, () => scene({ phase: 'opening' }))).toEqual([]);
  });
  it('follows the scene, greets a new place, and drops the answer to another place', () => {
    const log = run(11, 1200, (t) => scene({ place: t < 300 ? 'plain' : 'cold' }));
    const cold = log.filter((p) => p.t >= 300);
    expect(cold[0].t).toBeLessThan(345);
    for (const p of cold) expect(PHRASES.find((q) => q.id === p.id)!.where).toContain('cold');
  });
  it('stands still while it is not called (hidden page, mute), and does not catch up afterwards', () => {
    const s = createScheduler(4);
    while (!s.update(DT, scene()));
    const left = s.state.soundLeft;
    // Nobody calls update() for ten minutes: nothing changes; then one late frame.
    expect(s.state.soundLeft).toBe(left);
    expect(s.update(1, scene())).toBeNull();
    expect(s.state.soundLeft).toBeCloseTo(left - 1);
  });
  it('lets a cue take over and is quiet after it', () => {
    const s = createScheduler(9);
    while (!s.update(DT, scene()));
    const cue = s.cue(REWARDS[3]);
    let t = 0;
    while (!s.update(DT, scene())) t += DT;
    expect(t).toBeGreaterThan(soundsUntil(cue) + 9.5);
  });
  it('gives a cue its silence also when a new part of the story begins in it', () => {
    const s = createScheduler(2);
    s.update(DT, scene({ phase: 'opening' }));
    const end = soundsUntil(s.cue(REWARDS[3]));
    let t = 0;
    for (; t < 5; t += DT) s.update(DT, scene({ phase: 'reward' }));
    while (!s.update(DT, scene())) t += DT;
    expect(t).toBeGreaterThan(end + 9.5);
  });
});

describe('where the music thinks Bolt is', () => {
  it('knows the places of chapter 1', () => {
    expect(placeAt(SKIP_START.x, SKIP_START.z)).toBe('rocket');
    expect(placeAt(RABBIT.x + 8, RABBIT.z)).toBe('rabbit');
    expect(placeAt(VIEW.x, VIEW.z)).toBe('cold');
    expect(placeAt(Z4.x, Z4.z)).toBe('cold');
    for (const b of BASES) expect(placeAt(b.x, b.z)).toBe('ruin');
    expect(placeAt(-30, 5)).toBe('plain');
  });
  it('reads the time from the sun', () => {
    expect([0, 0.3, 0.7, 0.9, 0.99].map(timeAt)).toEqual(['dawn', 'day', 'dusk', 'night', 'dawn']);
  });
  it('keeps the stage free for cues in the opening, in cutscenes and while a reward is typed', () => {
    expect([phaseOf('cold', false), phaseOf('op', false), phaseOf('cine', true), phaseOf('reward', false)]).toEqual(Array(4).fill('opening'));
    expect([phaseOf('play', false), phaseOf('reward', true), phaseOf('end', true)]).toEqual(['play', 'reward', 'end']);
  });
});
