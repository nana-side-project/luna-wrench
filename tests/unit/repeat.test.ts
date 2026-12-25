import { describe, expect, it } from 'vitest';
import { Attention, sayAgain, unsaid } from '../../src/audio/repeat';
import { VOICES, renderSyllable, type Vowel } from '../../src/audio/voice';
import { mulberry32 } from '../../src/core/math';

const DEG = Math.PI / 180;

describe('a repeating sound', () => {
  it('grows softer down to its floor while it says the same', () => {
    const m = unsaid(), l = Array.from({ length: 12 }, (_, i) => sayAgain(m, 440, i * 1.9, 0.35));
    expect(l[0]).toBe(1);
    for (let i = 1; i < l.length; i++) expect(l[i]).toBeLessThanOrEqual(l[i - 1]);
    expect(l[11]).toBe(0.35);
  });
  it('is heard in full again when the note, the direction or a long pause makes it news', () => {
    const m = unsaid();
    for (let i = 0; i < 9; i++) sayAgain(m, 440, i, 0.35, 0, 3);
    expect(sayAgain(m, 494, 9, 0.35, 0, 3)).toBe(1);
    expect(sayAgain(m, 494, 10, 0.35, 0.1, 3)).toBeLessThan(1);
    expect(sayAgain(m, 494, 11, 0.35, 0.3, 3)).toBe(1);
    expect(sayAgain(m, 494, 15, 0.35, 0.3, 3)).toBe(1);
  });
  it('notices a slow change of direction that adds up', () => {
    const m = unsaid();
    let full = 0;
    for (let i = 0; i < 40; i++) if (sayAgain(m, 0, i, 0.35, i * 0.03) === 1) full++;
    expect(full).toBeGreaterThanOrEqual(4);
  });
});

describe('attention to a repeating signal', () => {
  /** Seconds at which a signal due every 1.15 s sounds, with its level. */
  const listen = (fps: number, secs: number, view: (t: number) => { x?: number; yaw?: number; pitch?: number; busy?: boolean }, insist = 0): [number, number][] => {
    const a = new Attention(), out: [number, number][] = [];
    let next = 1.15;
    for (let i = 1; i <= secs * fps; i++) {
      const t = i / fps, v = view(t);
      a.tick(1 / fps, v.x ?? 0, 0, v.yaw ?? 0, v.pitch ?? 0, !!v.busy);
      if (t >= next) {
        next += 1.15;
        const l = a.due(t < insist);
        if (l) out.push([t, l]);
      }
    }
    return out;
  };
  it.each([30, 60, 120])('a slow turn, look up or walk keeps it going at %i fps', (fps) => {
    for (const view of [(t: number) => ({ yaw: 2 * DEG * t }), (t: number) => ({ pitch: -DEG * t }), (t: number) => ({ x: 0.1 * t })]) {
      const l = listen(fps, 30, view);
      expect(l.length).toBe(26);
      expect(l.every((x) => x[1] === 1)).toBe(true);
    }
  });
  it.each([30, 60, 120])('standing still at %i fps: full for 6 s, then a soft reminder every few seconds, never gone', (fps) => {
    const l = listen(fps, 40, () => ({}));
    expect(l.filter((x) => x[1] === 1).length).toBe(5);
    const soft = l.filter((x) => x[1] < 1).map((x) => x[0]);
    expect(soft.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < soft.length; i++) {
      expect(soft[i] - soft[i - 1]).toBeGreaterThan(4.9);
      expect(soft[i] - soft[i - 1]).toBeLessThan(6.5);
    }
  });
  it('any input brings it back, and it does not step back while it is being explained', () => {
    const l = listen(60, 24, (t) => ({ busy: Math.abs(t - 20) < 0.01 }));
    expect(l.filter((x) => x[0] > 20).every((x) => x[1] === 1)).toBe(true);
    expect(listen(60, 20, () => ({}), 20).every((x) => x[1] === 1)).toBe(true);
  });
});

describe("Mira's vowels", () => {
  const vowels = ['a', 'i', 'u', 'e', 'o', 'n'] as Vowel[];
  const partial = (d: Float32Array, hz: number): number => {
    let c = 0, s = 0;
    for (let i = 0; i < 1200; i++) {
      const w = d[1200 + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 1200)), p = (2 * Math.PI * hz * i) / 24000;
      c += w * Math.cos(p);
      s += w * Math.sin(p);
    }
    return 10 * Math.log10(c * c + s * s);
  };
  it.each([1, 2, 3])('at level %i none is a bare sine tone, and all are equally loud', (level) => {
    const hz = VOICES.mira.range[2], rms: number[] = [];
    for (const vowel of vowels) {
      const d = renderSyllable({ voice: 'mira', level, vowel, onset: 'open', hz, bend: 1 }, mulberry32(3));
      expect(partial(d, 2 * hz) - partial(d, hz)).toBeGreaterThan(-12);
      expect(d.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeLessThanOrEqual(1);
      rms.push(10 * Math.log10(d.reduce((a, x) => a + x * x, 0) / d.length));
    }
    expect(Math.max(...rms) - Math.min(...rms)).toBeLessThan(1);
  });
});
