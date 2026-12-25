// The signal of Mira's voice (story/speech.ts) and what the game calls her (game/names.ts).
import { beforeEach, describe, expect, it } from 'vitest';
import { MIRA_LIGHT as M } from '../../src/config/tuning';
import { isSilent } from '../../src/audio/voice';
import { speech, speechBegin, speechEnd, speechReset, speechTick, updateSpeech, type Speaker } from '../../src/story/speech';
import { stageOf, tagFor } from '../../src/game/names';

const DT = 1 / 60;
/** Steps the signal for `secs`, near the ship; returns the levels. */
function run(secs: number, dist = 5): number[] {
  const out: number[] = [];
  for (let t = 0; t < secs; t += DT) {
    updateSpeech(DT, dist, false);
    out.push(speech.level);
  }
  return out;
}
/** Types a line at `speed` ms per character, with the pauses of the subtitles. */
function type(text: string, speed: number, who: Speaker = 'mira'): number[] {
  const out: number[] = [];
  speechBegin(who);
  for (const ch of text) {
    if (!isSilent(ch)) speechTick();
    out.push(...run((speed * (ch === '…' ? 1.6 : '、。'.includes(ch) ? 4 : 1)) / 1000));
  }
  speechEnd();
  return out;
}
/** Frames at which the level starts to climb. */
const climbs = (l: number[]): number[] => l.flatMap((v, i) => (i > 1 && v > l[i - 1] && l[i - 1] <= l[i - 2] ? [i] : []));

beforeEach(() => {
  speechReset();
  run(2);
});

describe('the light of the voice', () => {
  it('never swings up more than twice in a second, at any typing speed', () => {
    for (const speed of [60, 85, 140, 150]) {
      const c = climbs(type('……ト……ン……デ……キイテ。月って、静かね。あ、ね、え、ル、ト、ボ。', speed));
      for (let i = 2; i < c.length; i++) expect((c[i] - c[i - 2]) * DT).toBeGreaterThanOrEqual(1 - 2 * DT);
    }
  });
  it('rises with her words and rests in the pauses, not dark', () => {
    type('ボルト', 150);
    expect(speech.level).toBeGreaterThan(0.95);
    speechBegin('mira');
    run(1);
    expect(speech.level).toBeCloseTo(M.rest, 2);
  });
  it('is dark within 0.7 s after a line', () => {
    type('ボルト', 60);
    run(0.7);
    expect(speech.level).toBe(0);
  });
  it('holds while the game is paused', () => {
    type('ボルト', 150);
    speechBegin('mira');
    const { level, t } = speech;
    for (let i = 0; i < 60; i++) updateSpeech(DT, 5, true);
    expect(speech.level).toBe(level);
    expect(speech.t).toBe(t);
  });
  it('stays dark for the alarm and for Yui', () => {
    for (const who of ['ship', 'yui'] as const) expect(Math.max(...type('ケイコク……ケイコク', 85, who))).toBe(0);
  });
  it('with reduced motion keeps one level, whatever the words do', () => {
    speechBegin('mira');
    for (let i = 0; i < 30; i++) updateSpeech(DT, 5, false, { steady: true });
    for (let i = 0; i < 60; i++) {
      if (i % 20 === 0) speechTick();
      updateSpeech(DT, 5, false, { steady: true });
      expect(speech.level).toBeCloseTo(M.steady, 5);
    }
  });
});

describe('near and far', () => {
  it('goes far at 25 m and near again at 23 m, without flapping between', () => {
    const at = (d: number): boolean => (updateSpeech(DT, d, false), speech.far);
    expect([24.9, 25.1, 24, 23.1, 22.9, 24, 24.9, 25.1].map(at)).toEqual([false, true, true, true, false, false, false, true]);
    at(5);
  });
  it('a line keeps the place it began in', () => {
    run(0.1, 5);
    speechBegin('mira');
    run(0.5, 60);
    expect(speech.far).toBe(true);
    expect(speech.place).toBe('near');
    speechBegin('mira');
    expect(speech.place).toBe('far');
    updateSpeech(DT, 120, false, { edge: true });
    speechBegin('mira');
    expect(speech.place).toBe('edge');
  });
});

describe('the name tag', () => {
  it('explains who she is, step by step', () => {
    const tag = (p: number, later = false, first = false): string => tagFor(stageOf(p, later), first);
    expect(tag(1)).toBe('ロケット');
    expect(tag(1, false, true)).toBe('ロケット'); // continued in puzzle 1: she has no name yet
    expect(tag(2)).toBe('ミラ　ロケットのAI');
    expect(tag(3)).toBe('ミラ');
    expect(tag(4)).toBe('ミラ');
    expect(tag(3, false, true)).toBe('ミラ　ロケットのAI');
    expect(tag(4, true)).toBe('ミラ');
    expect(tag(4, true, true)).toBe('ミラ　ロケットのAI');
  });
});
