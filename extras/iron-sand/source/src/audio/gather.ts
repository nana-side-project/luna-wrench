// The notes of gathering: the ten lamps on Bolt's back climb a scale, a hand-in runs up another and comes home when the
// ship has it all. Which note when is pure and tested; the sounds themselves are cues in sfx.ts.
import { SCALE, note } from './synth';
import { SAND_BANDS, cue } from './sfx';

const D4 = SCALE.indexOf(note('D4'));
/** The note of the n-th lamp of ten (1..9): from D4 up. The tenth is the full tray, which has a sound of its own. */
export const lampHz = (n: number): number => SCALE[D4 + Math.max(1, Math.min(9, n)) - 1]!;
/** The run of a hand-in that is `share` (0..1) of a full back: seven notes at most, two at least, always up to E5, one step over home. */
export function pourRun(share: number): number[] {
  const n = Math.max(2, Math.round(7 * Math.min(1, share)));
  return SCALE.slice(D4 + 7 - n, D4 + 7);
}
/** A lamp has come on. */
export const lampNote = (n: number): void => cue('ironLamp', { hz: lampHz(n) });
/** The i-th note of a run. */
export const pourNote = (run: readonly number[], i: number): void => cue('pourNote', { hz: run[i]!, level: 0.7 + (0.3 * (i + 1)) / run.length });
/** Sand runs, k 0..1 of the way. */
export const pourSand = (k: number): void => cue('pourSand', { hz: SAND_BANDS[Math.min(2, Math.floor(k * 3))]!, level: 0.6 + 0.4 * k });
