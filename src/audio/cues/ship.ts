// Sounds of chapter 2, package `ship` (docs/design/ch2-run.md). Made with synth.ts like those in sfx.ts, which lists them by name.
import type { Def } from '../sfx';
import { blank, bell, drop, finish, gourd, note, puff } from '../synth';

const into = (seconds: number, f: (d: Float32Array) => void): Float32Array => {
  const d = blank(seconds);
  f(d);
  return finish(d);
};
export const SHIP_CUES = {
  /** His boot sinks into an old print: one soft low "to", a hollow knock under a little dust. */
  fitStep: { level: 0.05, wet: 'near', n: 3, vary: 14, make: (r, _hz, i) => into(0.4, (d) => (gourd(d, 0, note(['D3', 'D3', 'E3'][i % 3]!), 1, r, 0.07), puff(d, 0.004, r, 120, 420, 0.01, 0.02, 0.07, 0.28))) },
  /** Frost that grows at the crack, a grain that comes loose: hardly there. */
  frostGrain: { level: 0.014, wet: 'mid', n: 4, vary: 14, make: (_r, _hz, i) => into(0.9, (d) => drop(d, 0, note(['A5', 'F#5', 'B5', 'E5'][i % 4]!), 1, 0.09)) },
  /** The lamp on his forehead comes on. */
  headlampOn: { level: 0.03, wet: 'near', make: (r) => into(0.8, (d) => (gourd(d, 0, note('A3'), 0.5, r, 0.03), bell(d, 0.03, note('E4'), 0.6, 0.22))) },
} satisfies Record<string, Def>;
