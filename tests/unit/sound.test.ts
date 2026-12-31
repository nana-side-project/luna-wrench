import { describe, expect, it } from 'vitest';
import { makeUp, roomSlice, softClip } from '../../src/audio/mixer';
import { CUE_NAMES, renderCue } from '../../src/audio/sfx';
import { SCALE, SR, bedLoop, note, snap } from '../../src/audio/synth';
import { VOICES, beatsOf, bendOf, endingAt, isSilent, newProsody, nextDegree, renderCrackle, renderRadioClick, renderSyllable, syllableOf, type Vowel } from '../../src/audio/voice';
import { LANDING_SHOTS } from '../../src/config/landing';
import { CONTROL, OPENING } from '../../src/config/tuning';
import { mulberry32 } from '../../src/core/math';

/** Share of the energy above hz (a naive DFT over windows would do; two one-pole high-passes are enough for a bound). */
function highShare(d: Float32Array, hz: number): number {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / SR);
  let a = 0, b = 0, hi = 0, all = 0;
  for (const x of d) {
    a += k * (x - a);
    const y = x - a;
    b += k * (y - b);
    hi += (y - b) ** 2;
    all += x * x;
  }
  return hi / all;
}
const maxStep = (d: Float32Array): number => {
  let m = 0;
  for (let i = 1; i < d.length; i++) m = Math.max(m, Math.abs(d[i] - d[i - 1]));
  return m;
};

describe('the shared scale', () => {
  it('is D major pentatonic at A4 = 440', () => {
    expect(note('A4')).toBe(440);
    expect(note('D4')).toBeCloseTo(293.66, 2);
    expect(note('F#5')).toBeCloseTo(739.99, 2);
    expect(() => note('G4')).toThrow();
    expect(SCALE.length).toBe(20);
  });
  it('snaps without ever going down when the value goes up', () => {
    let last = 0;
    for (let hz = 200; hz < 1500; hz += 5) {
      const s = snap(hz);
      expect(SCALE).toContain(s);
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
  });
});

describe('cues', () => {
  it.each(CUE_NAMES)('%s starts and ends at zero, peaks at 1, is soft and short', (name) => {
    const d = renderCue(name);
    expect(Math.abs(d[0])).toBeLessThan(0.01);
    expect(Math.abs(d[d.length - 1])).toBeLessThan(0.01);
    expect(d.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeCloseTo(1, 3);
    // no onset under 4 ms: the first millisecond is still nearly silent
    expect(d.subarray(0, SR / 1000).reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeLessThan(0.3);
    expect(maxStep(d)).toBeLessThan(0.45); // no click
    expect(highShare(d, 3000)).toBeLessThan(0.12);
    expect(d.length / SR).toBeLessThan(name === 'crash' ? 4.3 : 3.3);
  });
  it('the loop has no seam', () => {
    const d = bedLoop(1, mulberry32(3));
    expect(Math.abs(d[0] - d[d.length - 1])).toBeLessThan(maxStep(d) + 1e-6);
  });
});

describe('voices', () => {
  it('takes the vowel from the kana, hiragana or katakana, and always the same one for a kanji', () => {
    expect(syllableOf('か')).toEqual(['a', 'tap']);
    expect(syllableOf('カ')).toEqual(['a', 'tap']);
    expect(syllableOf('し')).toEqual(['i', 'breath']);
    expect(syllableOf('ょ')[0]).toBe('o');
    expect(syllableOf('ン')[0]).toBe('n');
    expect(syllableOf('月')).toEqual(syllableOf('月'));
    for (const c of '…、。？　「」っー') expect(isSilent(c)).toBe(true);
  });
  it('stays in range, ends low at 。 and not low at ？', () => {
    const r = mulberry32(4), p = newProsody(), n = VOICES.mira.range.length;
    for (let i = 0; i < 500; i++) {
      const g = nextDegree(p, i * 0.1, n, '', r);
      expect(g >= 0 && g < n).toBe(true);
    }
    expect(nextDegree(p, 50.1, n, 'fall', r)).toBeLessThanOrEqual(1);
    expect(nextDegree(p, 50.2, n, 'rise', r)).toBeGreaterThanOrEqual(2);
    for (const V of Object.values(VOICES)) for (const f of V.range) expect(Math.min(...SCALE.map((s) => Math.abs(s - f)))).toBeLessThan(0.02);
  });
  it('syllables are soft at every level and for every voice', () => {
    for (const level of [0, 1, 2, 3])
      for (const vowel of ['a', 'i', 'u', 'e', 'o', 'n'] as Vowel[]) {
        const d = renderSyllable({ voice: level === 3 ? 'yui' : 'mira', level, vowel, onset: 'tap', hz: 440, bend: 1 }, mulberry32(9));
        expect(Math.abs(d[0]) + Math.abs(d[d.length - 1])).toBeLessThan(0.02);
        expect(maxStep(d)).toBeLessThan(0.45);
        expect(highShare(d, 3000)).toBeLessThan(0.1);
        expect(d.length / SR).toBeLessThan(0.25);
      }
    expect(maxStep(renderCrackle(mulberry32(2)))).toBeLessThan(0.5);
  });
  it("one syllable has nearly gone when the next is sung, at Mira's pace of that level", () => {
    // whole she types a character every 60 ms and sings every second one (SPACING in sfx.ts); before that, 130 ms or more
    for (const [level, next] of [[0, 0.13], [1, 0.13], [2, 0.12], [3, 0.12]])
      for (const vowel of ['a', 'i', 'u', 'e', 'o', 'n'] as Vowel[]) {
        const d = renderSyllable({ voice: 'mira', level, vowel, onset: 'open', hz: 330, bend: 1 }, mulberry32(9));
        const energy = (x: Float32Array): number => x.reduce((m, v) => m + v * v, 0), i = Math.round(next * SR);
        expect(energy(d.subarray(i)) / energy(d), `${level} ${vowel}`).toBeLessThan(0.05);
      }
  });
});

describe('the ship before she woke', () => {
  it('is her throat on one note, without melody or endings', () => {
    const V = VOICES.ship, r = mulberry32(7), p = newProsody();
    expect([V.size, V.breath, V.len]).toEqual([VOICES.mira.size, VOICES.mira.breath, VOICES.mira.len]);
    for (let i = 0; i < 200; i++) expect(nextDegree(p, i * (i % 7 ? 0.1 : 1), V.range.length, (['', 'fall', 'rise'] as const)[i % 3], r)).toBe(0);
    for (const c of '。！？ト、…') expect(bendOf(endingAt('ship', c))).toBe(1);
    expect([bendOf(endingAt('mira', '。')) < 1, bendOf(endingAt('mira', '？')) > 1]).toEqual([true, true]);
  });
  it('says every block of words in even steps, so that none runs into the next beat', () => {
    const LINES = [['イグナイター、', '接続', '確認。'], ['……点火', 'シーケンス、', '開始。'], ['ケイコク……', 'ケイコク……'], ['ショウトツ ', 'マデ……', 'ザザッ……', '3、', '2……'], ['地球より：', 'ハタケ ', 'ショリ ', 'カンリョウ']]; // the last: chapter 4
    for (const b of LINES.flat()) {
      const n = beatsOf(b).length;
      expect(n, b).toBeGreaterThan(0);
      expect(n * CONTROL.letter, b).toBeLessThan(CONTROL.beat);
    }
    expect(beatsOf('ショウ、')).toEqual([['o', 'breath'], ['u', 'open']]);
    expect(beatsOf('ザザッ……')).toEqual([null, null, null]);
    expect(beatsOf('接続')).toHaveLength(4);
  });
  it('the falling ship is black on the last beat, and her picture lasts so long', () => {
    expect((OPENING.plainFirst + 5 * CONTROL.beat) / 1000).toBeCloseTo(LANDING_SHOTS.L0.secs, 3);
    expect(OPENING.flightLast).toBe(2 * CONTROL.beat); // from 「3、」 on
  });
  it('the radio opens softly: 40 ms, no edge', () => {
    const d = renderRadioClick(mulberry32(5));
    expect(d.length / SR).toBeCloseTo(0.04, 3);
    expect(maxStep(d)).toBeLessThan(0.5);
    expect(Math.abs(d[0])).toBeLessThan(0.01);
    expect(Math.abs(d[d.length - 1])).toBeLessThan(0.01);
  });
});

describe('mixer curves', () => {
  it('the soft clip leaves normal levels and silence alone and never passes -6 dBFS', () => {
    const c = softClip(), n = c.length;
    expect(c[(n - 1) / 2]).toBe(0);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      expect(Math.abs(c[i])).toBeLessThanOrEqual(0.5);
      if (Math.abs(x) < 0.35) expect(c[i]).toBeCloseTo(x, 6);
    }
    expect(20 * Math.log10(makeUp(-9, 20))).toBeCloseTo(5.13, 2);
  });
  it('the room fades to nothing at its end', () => {
    const d = new Float32Array(SR * 4);
    roomSlice(d, 0, d.length, SR, mulberry32(1), { a: 0, b: 0, lo: 0, haze: 0 });
    const peak = d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    expect(Math.abs(d[d.length - 1])).toBeLessThan(peak * 1e-4);
    expect(d.every(Number.isFinite)).toBe(true);
  });
  it('the room answers after a clean moment and is 60 dB down in 2.2 to 2.8 s, not later', () => {
    const d = new Float32Array(Math.round(SR * 2.8));
    roomSlice(d, 0, d.length, SR, mulberry32(1), { a: 0, b: 0, lo: 0, haze: 0 });
    expect(d.subarray(0, Math.floor(SR * 0.018)).every((x) => x === 0)).toBe(true);
    const level = (t: number): number => 10 * Math.log10(d.subarray(SR * (t - 0.1), SR * (t + 0.1)).reduce((m, x) => m + x * x, 0));
    // the late slope, where the filter has stopped closing: the lows, which last longest
    const slope = (level(1.8) - level(0.9)) / 0.9;
    expect(-60 / slope).toBeGreaterThan(2.2);
    expect(-60 / slope).toBeLessThan(2.8);
  });
});
