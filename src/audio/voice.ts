// The voices of the subtitles: one short sung syllable per character. The vowel comes from the kana, so a line keeps the
// melody of the words without saying them. Mira grows from broken to whole with her level (0..3); the ship's alarm is her voice
// on a single note, and so is she while she steers the ship (beatsOf); Yui (chapter 2) differs in pitch, size of the throat and breath. Pure: rendering and the choice of pitches; sfx.ts plays them.
import { SR, finish, puff, type Rnd } from './synth';

export type VoiceName = 'mira' | 'yui' | 'ship';
export type Vowel = 'a' | 'i' | 'u' | 'e' | 'o' | 'n';
export type Onset = 'open' | 'tap' | 'breath';
export interface VoiceSpec {
  /** The scale degrees she wanders over, low to high (Hz). */
  range: readonly number[];
  /** Formants are multiplied by this: a smaller throat is higher. */
  size: number;
  breath: number;
  /** Seconds a syllable lasts, about: 0.72 to 0.92 of it by level, so that one has nearly gone when the next is sung. */
  len: number;
}
const D4 = 293.66, E4 = 329.63, FS4 = 369.99, A4 = 440, B4 = 493.88, D5 = 587.33;
export const VOICES: Record<VoiceName, VoiceSpec> = {
  mira: { range: [D4, E4, FS4, A4, B4], size: 1, breath: 0.03, len: 0.17 },
  /** The ship's alarm before Mira woke: her throat and her breath, held on one note. Her voice was there all along. */
  ship: { range: [E4], size: 1, breath: 0.03, len: 0.17 },
  yui: { range: [FS4, A4, B4, D5], size: 1.16, breath: 0.09, len: 0.15 },
};

/* ---------- from character to syllable ---------- */
const ROWS: readonly (readonly [string, Onset])[] = [
  ['アイウエオ', 'open'], ['カキクケコ', 'tap'], ['ガギグゲゴ', 'tap'], ['サシスセソ', 'breath'], ['ザジズゼゾ', 'breath'], ['タチツテト', 'tap'], ['ダヂヅデド', 'tap'],
  ['ナニヌネノ', 'open'], ['ハヒフヘホ', 'breath'], ['バビブベボ', 'tap'], ['パピプペポ', 'tap'], ['マミムメモ', 'open'], ['ラリルレロ', 'open'],
];
const KANA = new Map<string, readonly [Vowel, Onset]>();
for (const [row, onset] of ROWS) [...row].forEach((c, i) => KANA.set(c, ['aiueo'[i] as Vowel, onset]));
for (const [c, v] of Object.entries({ ヤ: 'a', ユ: 'u', ヨ: 'o', ワ: 'a', ヲ: 'o', ァ: 'a', ィ: 'i', ゥ: 'u', ェ: 'e', ォ: 'o', ャ: 'a', ュ: 'u', ョ: 'o', ン: 'n', ヴ: 'u' })) KANA.set(c, [v as Vowel, 'open']);

/** Vowel and onset of a character: from the kana, else (kanji, digits) always the same guess for the same character. */
export function syllableOf(ch: string): readonly [Vowel, Onset] {
  let c = ch.charCodeAt(0);
  if (c >= 0x3041 && c <= 0x3096) c += 0x60; // hiragana to katakana
  const k = KANA.get(String.fromCharCode(c));
  if (k) return k;
  return ['aiueo'[(c * 7) % 5] as Vowel, (['open', 'tap', 'open', 'breath'] as const)[(c * 3) % 4]];
}
/** Characters without a voice: dots, commas, spaces, brackets, the long-vowel bar, small tsu. */
export const isSilent = (ch: string): boolean => '…・、。，．,.　 ？?！!「」『』（）()―—ーッっ\n'.includes(ch);

/**
 * A block of words as a machine says it (CONTROL in config/tuning.ts): the syllables it takes, all the same length. A kanji is two, a small
 * kana belongs to the one before it, bars, dots and commas are nothing; so nearly every block has four or five. null: a crumb of static (ザ, ッ).
 */
export function beatsOf(block: string): (readonly [Vowel, Onset] | null)[] {
  const out: (readonly [Vowel, Onset] | null)[] = [];
  for (const ch of block) {
    if ('ザッ'.includes(ch)) out.push(null);
    else if ('ャュョゃゅょ'.includes(ch) && out.length) out.push([syllableOf(ch)[0], out.pop()?.[1] ?? 'open']);
    else if (isSilent(ch) || ch === '：') continue;
    else {
      out.push(syllableOf(ch));
      if (/\p{Script=Han}/u.test(ch)) out.push(syllableOf(String.fromCharCode(ch.charCodeAt(0) + 1)));
    }
  }
  return out;
}

/* ---------- the melody of a line ---------- */
export interface Prosody {
  deg: number;
  last: number;
  heard: number;
}
export type Ending = '' | 'fall' | 'rise';
/** How a syllable before (or on) the character `c` ends: she falls at 。 and rises at ？; the ship's alarm never does either. */
export const endingAt = (who: VoiceName, c: string): Ending => (who === 'ship' ? '' : c === '？' || c === '?' ? 'rise' : c === '。' || c === '！' ? 'fall' : '');
/** End pitch over start pitch. */
export const bendOf = (e: Ending): number => (e === 'rise' ? 1.26 : e === 'fall' ? 0.84 : 1);
export const newProsody = (): Prosody => ({ deg: 2, last: -9, heard: -9 });
/** The next degree of the voice's range: a small wander that sinks a little along the line; a pause starts a new phrase higher up. */
export function nextDegree(p: Prosody, now: number, size: number, ending: Ending, r: Rnd): number {
  if (now - p.last > 0.7) p.deg = 2 + Math.floor(r() * (size - 2));
  else {
    const u = r();
    p.deg += u < 0.4 ? -1 : u < 0.72 ? 1 : 0;
  }
  if (ending === 'fall') p.deg = Math.min(p.deg, 1);
  if (ending === 'rise') p.deg = Math.max(p.deg, 2);
  p.deg = Math.max(0, Math.min(size - 1, p.deg));
  p.last = now;
  return p.deg;
}

/* ---------- one syllable ---------- */
/** Formant centres, gains and widths; rounded on purpose: the high ones are far weaker than in a real voice. The closed vowels are
 * wider than real ones, or only their fundamental would be left, and that is a beep. */
const FORMANTS: Record<Vowel, readonly (readonly [number, number, number])[]> = {
  a: [[820, 1, 260], [1320, 0.5, 240], [2500, 0.05, 300]],
  i: [[420, 1, 330], [2150, 0.3, 400], [2700, 0.05, 300]],
  u: [[450, 1, 300], [1150, 0.4, 320], [2300, 0.03, 300]],
  e: [[540, 1, 200], [1850, 0.24, 300], [2500, 0.05, 300]],
  o: [[520, 1, 190], [900, 0.5, 200], [2400, 0.03, 300]],
  n: [[380, 1, 300], [1000, 0.16, 300], [2200, 0.01, 300]],
};
/** Where the mouth starts from. */
const START: Record<Onset, number> = { open: 0.72, tap: 0.85, breath: 1 };

export interface Syllable {
  voice: VoiceName;
  level: number;
  vowel: Vowel;
  onset: Onset;
  hz: number;
  /** End pitch over start pitch: below 1 falls (。), above 1 rises (？). */
  bend: number;
}

/** Level of a finished syllable while it sounds; low enough that no vowel's peak passes 1. */
const RMS = 0.3;

export function renderSyllable(s: Syllable, r: Rnd): Float32Array {
  const V = VOICES[s.voice], L = Math.max(0, Math.min(3, s.level)), long = s.bend !== 1;
  const dur = V.len * (long ? 1.7 : 1) * [0.72, 0.82, 0.86, 0.92][L], n = Math.round(dur * SR), d = new Float32Array(n + Math.round(0.01 * SR));
  const top = [1500, 1900, 2500, 2800][L], bottom = [420, 330, 0, 0][L], H = Math.max(1, Math.floor(top / (s.hz * Math.max(1, s.bend))));
  const F = FORMANTS[s.vowel];
  const gainAt = (f: number, k: number): number => {
    let g = 0.03;
    for (const [fc, a, bw] of F) g += a / (1 + ((f - fc * V.size * k) / bw) ** 2);
    const edge = bottom ? Math.min(1, (f / bottom) ** 2) : 1; // the broken speaker has no body
    return (g * edge) / (1 + (f / 1500) ** 2);
  };
  // amplitude of each harmonic at the start and in the middle of the syllable
  const a0 = new Float32Array(H), a1 = new Float32Array(H);
  for (let h = 0; h < H; h++) {
    a0[h] = gainAt(s.hz * (h + 1), START[s.onset]) + (h === 0 ? 0.12 : 0);
    a1[h] = gainAt(s.hz * (h + 1), 1) + (h === 0 ? 0.12 : 0);
    if (h > 0 && L === 0) a0[h] *= (a1[h] *= 0.3 + 0.9 * r()) > 0 ? 1 : 0;
  }
  const na = Math.round((s.onset === 'open' ? 0.022 : 0.012) * SR), nr = Math.round(n * (L === 0 ? 0.35 : 0.62)), nv = 0.045 * SR;
  // damage: the pitch slips and the sound drops out for moments; both mend with the level
  const slip = [0.035, 0.016, 0.003, 0][L], hole = [0.85, 0.4, 0, 0][L], hf = 17 + 14 * r(), hp = r() * 6.28, sf = 9 + 9 * r(), sp = r() * 6.28;
  // whole, she sings: the pitch lifts a little in the middle and settles
  const lift = L < 2 ? 0 : 0.012, sink = L < 2 ? 0 : 0.01;
  let gate = 1, ph = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / SR, k = Math.min(1, i / nv);
    const f = s.hz * (1 - 0.03 * Math.exp(-t / 0.02)) * s.bend ** (u * u) * (1 + slip * Math.sin(6.283 * sf * t + sp)) * (1 + lift * Math.sin(Math.PI * u) - sink * u);
    ph += (6.283185 * f) / SR;
    // the harmonics by recurrence: sin((h+1)p) = 2 cos(p) sin(hp) - sin((h-1)p)
    const c = 2 * Math.cos(ph);
    let x = 0, y0 = 0, y = Math.sin(ph);
    for (let h = 0; h < H; h++) {
      x += (a0[h] + (a1[h] - a0[h]) * k) * y;
      const y2 = c * y - y0;
      y0 = y;
      y = y2;
    }
    if (hole) {
      const want = Math.sin(6.283 * hf * t + hp) > 0.25 ? 1 - hole : 1;
      gate += (want - gate) * 0.012; // about 3.5 ms: a drop-out, not a click
    }
    const on = i < na ? 0.5 - 0.5 * Math.cos((Math.PI * i) / na) : 1, left = n - i, off = left < nr ? 0.5 - 0.5 * Math.cos((Math.PI * left) / nr) : 1;
    d[i] = x * on * off * gate;
  }
  finish(d);
  if (s.onset === 'tap') puff(d, 0, r, 300, 1100, 0.004, 0, 0.007, 0.16);
  if (s.onset === 'breath') puff(d, 0, r, 500, 1700, 0.012, 0.01, 0.014, 0.1);
  if (V.breath) puff(d, 0.01, r, 400, 1600, 0.02, n / SR / 3, n / SR / 8, V.breath * (1 + L * 0.2));
  const out = finish(d);
  // every vowel equally loud (RMS while it sounds), not equally high
  const from = na, to = Math.min(out.length, n - (nr >> 1));
  let e = 0;
  for (let i = from; i < to; i++) e += out[i] * out[i];
  const g = Math.min(1, RMS / Math.sqrt(e / (to - from)));
  for (let i = 0; i < out.length; i++) out[i] *= g;
  return out;
}

/** Broken syllables of level 0 (ザ, ッ) and what lies under her early words: a few soft crumbs, like a radio under a pillow. */
export function renderCrackle(r: Rnd): Float32Array {
  const d = new Float32Array(Math.round(0.13 * SR));
  for (let i = 0; i < 7; i++) puff(d, 0.002 + 0.085 * r(), r, 300, 700 + 500 * r(), 0.005, 0, 0.004 + 0.005 * r(), 0.3 + 0.7 * r());
  puff(d, 0, r, 400, 1100, 0.02, 0.05, 0.012, 0.18);
  return finish(d);
}

/** 「プッ」: the radio opens before a line that comes from far away. Forty milliseconds, round, no edge. */
export function renderRadioClick(r: Rnd): Float32Array {
  const d = new Float32Array(Math.round(0.04 * SR));
  puff(d, 0, r, 380, 1000, 0.007, 0.004, 0.007, 1);
  return finish(d);
}
