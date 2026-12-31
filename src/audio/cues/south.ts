// Sounds of chapter 2, package `south` (docs/design/ch2-run.md). Made with synth.ts like those in sfx.ts, which lists them by name.
import type { Def } from '../sfx';
import { worldIn } from '../mixer';
import { bell, blank, drop, dustPuff, finish, glide, gourd, mode, note, puff, wood } from '../synth';

const into = (seconds: number, f: (d: Float32Array) => void): Float32Array => {
  const d = blank(seconds);
  f(d);
  return finish(d);
};
/** The three it hears: ship, valley, far. Together they are a chord; one that is missing is heard as missing. */
export const RELAY_NOTES = ['D5', 'F#5', 'A5'].map(note);

export const SOUTH_CUES = {
  /** A lamp of the relay comes on (hz), or goes out: small, round, dry. */
  mastLamp: { level: 0.034, wet: 'near', make: (r, hz) => into(0.7, (d) => (wood(d, 0, hz, 0.6, r, 0.05), bell(d, 0.004, hz, 0.5, 0.14))) },
  mastDim: { level: 0.026, wet: 'near', make: (r, hz) => into(0.4, (d) => (wood(d, 0, hz / 2, 0.8, r, 0.05), mode(d, 0, hz / 4, 0.09, 0.4, 0.012))) },
  /** Up on his back; down on its legs, which snap open; and folded together again. */
  mastTake: { level: 0.055, wet: 'near', make: (r) => into(0.7, (d) => (puff(d, 0, r, 220, 900, 0.09, 0.05, 0.08, 0.5), gourd(d, 0.2, note('D4'), 0.8, r, 0.06), wood(d, 0.27, note('A4'), 0.5, r, 0.03))) },
  mastStand: { level: 0.06, wet: 'near', make: (r) => into(0.9, (d) => {
    for (let i = 0; i < 3; i++) wood(d, 0.05 * i, note(['A4', 'B4', 'D5'][i]!), 0.45, r, 0.022);
    dustPuff(d, 0.17, r, 0.9, 520, 0.06);
    gourd(d, 0.17, note('D4'), 0.9, r, 0.08);
  }) },
  mastFold: { level: 0.045, wet: 'near', make: (r) => into(0.6, (d) => { for (let i = 0; i < 3; i++) wood(d, 0.045 * i, note(['D5', 'B4', 'A4'][i]!), 0.5, r, 0.022); puff(d, 0.1, r, 250, 900, 0.05, 0.02, 0.07, 0.4); }) },
  /** A line leaves; it gets there (hz); it ends at a rock: a few crumbs of light, no reproach. */
  lineOut: { level: 0.022, wet: 'mid', n: 3, vary: 25, make: (r) => into(0.6, (d) => (glide(d, 0, note('D5'), note('A5'), 0.12, 0.1, 0.8, 0.02), puff(d, 0, r, 500, 1700, 0.06, 0.03, 0.09, 0.25))) },
  lineRing: { level: 0.056, wet: 'far', must: true, make: (_r, hz) => into(3, (d) => (bell(d, 0, hz, 0.9, 0.75), mode(d, 0, hz / 2, 0.8, 0.3, 0.02), drop(d, 0.005, hz * 2, 0.2, 0.08))) },
  lineEnds: { level: 0.03, wet: 'mid', n: 3, vary: 40, make: (r) => into(0.5, (d) => {
    dustPuff(d, 0, r, 0.7, 700, 0.04);
    for (let i = 0; i < 7; i++) drop(d, 0.01 + 0.2 * r(), note(['A5', 'B5', 'D6'][i % 3]!) * (1 + 0.02 * r()), 0.14 + 0.2 * r(), 0.014);
  }) },
  /** Far away one window of hers comes on. */
  farWindow: { level: 0.03, wet: 'far', must: true, make: () => into(3.2, (d) => (bell(d, 0, note('A4'), 0.8, 0.9), mode(d, 0, note('D4'), 1, 0.4, 0.09))) },
} satisfies Record<string, Def>;

/** The groove under his boots is heard: a low string, held as long as he goes along it. Three voices, each a pair that beats slowly. level 0..1, reached over `secs`. */
let string: { o: OscillatorNode[]; g: GainNode } | null = null;
export const haul = { level: 0 };
export function haulTone(level: number, secs: number): void {
  const to = worldIn(), ctx = to?.context;
  haul.level = level;
  if (!to || !ctx || (!string && level <= 0)) return;
  const t = ctx.currentTime;
  if (!string) {
    const g = ctx.createGain(), dull = ctx.createBiquadFilter(), o: OscillatorNode[] = [];
    g.gain.value = 0;
    dull.type = 'lowpass';
    dull.frequency.value = 420;
    dull.connect(g).connect(to);
    for (const [name, most] of [['D3', 1], ['A3', 0.5], ['F#3', 0.22]] as const) for (const side of [-1, 1]) {
      const v = ctx.createOscillator(), k = ctx.createGain();
      v.type = 'triangle';
      v.frequency.value = note(name) + side * 0.17;
      k.gain.value = most;
      v.connect(k).connect(dull);
      v.start(t);
      o.push(v);
    }
    string = { o, g };
    o[0]!.onended = () => g.disconnect();
  }
  string.g.gain.cancelScheduledValues(t);
  string.g.gain.setTargetAtTime(0.0085 * level, t, Math.max(0.02, secs / 3));
  if (level > 0) return;
  for (const o of string.o) o.stop(t + secs * 2);
  string = null;
}
