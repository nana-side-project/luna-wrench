// Sounds of chapter 2, package `yui` (docs/design/ch2-run.md). Made with synth.ts like those in sfx.ts, which lists them by name.
import type { Def } from '../sfx';
import { blank, dustPuff, finish, gourd, mode, note, puff, wood, type Rnd } from '../synth';
import { VOICES, renderSyllable } from '../voice';

const into = (seconds: number, f: (d: Float32Array) => void): Float32Array => {
  const d = blank(seconds);
  f(d);
  return finish(d);
};
const jit = (r: Rnd, k: number): number => 1 + (r() * 2 - 1) * k;
export const YUI_CUES = {
  /** The old receiver on the shelf: "tsu", once in two seconds, hardly there. */
  receiver: { level: 0.042, wet: 'near', must: true, vary: 2, make: (r) => into(0.16, (d) => (mode(d, 0, 740, 0.03, 1, 0.006), puff(d, 0, r, 500, 1700, 0.008, 0.02, 0.02, 0.12))) },
  /** ... and when it crackles: a handful of dry crumbs that come and go. */
  receiverStatic: { level: 0.055, wet: 'near', must: true, make: (r) => into(0.75, (d) => {
    puff(d, 0, r, 400, 1300, 0.03, 0.14, 0.05, 0.5);
    puff(d, 0.3, r, 350, 1200, 0.02, 0.18, 0.08, 0.7);
    for (let i = 0; i < 16; i++) puff(d, 0.55 * r(), r, 450, 1400, 0.004, 0.002, 0.008, 0.3 + 0.5 * r());
  }) },
  /** A pencil on a planed board: one stroke of a little over a second. */
  pencil: { level: 0.045, wet: 'near', must: true, n: 2, vary: 40, make: (r) => into(1.4, (d) => {
    for (let t = 0; t < 1.2; t += 0.045 + 0.02 * r()) puff(d, t, r, 700, 1150, 0.02, 0.02, 0.03, (0.5 + 0.5 * Math.sin((Math.PI * t) / 1.2)) * jit(r, 0.3));
  }) },
  /** Her hand on cloth and wood: a sleeve that moves. */
  sleeve: { level: 0.02, wet: 'near', n: 3, vary: 60, make: (r) => into(0.7, (d) => (puff(d, 0, r, 220, 800 * jit(r, 0.2), 0.16, 0.08, 0.16, 1), puff(d, 0.2, r, 300, 1000, 0.08, 0.04, 0.1, 0.4))) },
  /** The lid of his chest comes down on its felt. */
  lidShut: { level: 0.042, wet: 'near', must: true, make: (r) => into(0.6, (d) => (dustPuff(d, 0, r, 0.4, 500), gourd(d, 0.003, note('D4'), 0.9, r, 0.06), wood(d, 0.05, note('A4'), 0.4, r, 0.025))) },
  /** She laughs, short, without a word: three small breaths. */
  yuiLaugh: { level: 0.05, wet: 'near', must: true, make: (r) => into(0.75, (d) => {
    for (const [i, hz] of [VOICES.yui.range[2]!, VOICES.yui.range[3]!, VOICES.yui.range[1]!].entries()) {
      const s = renderSyllable({ voice: 'yui', level: 3, vowel: 'u', onset: 'breath', hz, bend: 0.97 }, r), at = Math.round((0.02 + 0.17 * i) * (d.length / 0.75));
      for (let k = 0; k < s.length && at + k < d.length; k++) d[at + k]! += s[k]! * [0.8, 1, 0.55][i]!;
    }
  }) },
  /** The room at night: a breath of wind in the planks, the stove under it. Long and soft; one after another they are the silence of the place. */
  planks: { level: 0.012, wet: 'mid', must: true, n: 3, vary: 50, make: (r) => into(3.2, (d) => {
    puff(d, 0, r, 110, 420 * jit(r, 0.2), 1.1, 0.3, 0.55, 1);
    puff(d, 0.6, r, 200, 700, 0.8, 0.2, 0.45, 0.3);
    for (let i = 0; i < 3; i++) gourd(d, 0.5 + 1.8 * r(), note('D4') * jit(r, 0.05), 0.05 + 0.06 * r(), r, 0.02);
  }) },
  /** ... and inside the ship: lower, and closer. */
  hullNight: { level: 0.011, wet: 'mid', must: true, n: 2, vary: 30, make: (r) => into(3.2, (d) => {
    mode(d, 0, note('D3') / 2, 0.9, 0.5, 1);
    puff(d, 0, r, 80, 260, 1.1, 0.3, 0.6, 0.9);
  }) },
} satisfies Record<string, Def>;
