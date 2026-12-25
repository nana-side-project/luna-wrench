// How small things swell and sink over time: pure functions of the seconds since they began.
import { FILINGS as F } from '../config/tuning';
import { smooth } from '../core/math';

/** Grains of iron at a boot: 0 flat on the ground .. 1 upright, t seconds after the step: quickly up, a breath, slowly down. */
export const risen = (t: number): number => smooth(0, F.up, t) * (1 - smooth(F.up + F.stand, F.up + F.stand + F.down, t));
export const FILING_LIFE = F.up + F.stand + F.down;

/** The light of an answer from far away, 0..1, u seconds after the first: two soft beats every REPLY_EVERY s, and a glow that stays between them. */
export const REPLY_EVERY = 3;
export function replyLevel(u: number): number {
  const t = u % REPLY_EVERY, beat = (at: number, high: number): number => high * smooth(at, at + 0.16, t) * (1 - smooth(at + 0.3, at + 1.1, t));
  return Math.max(0.34, beat(0, 0.8), beat(0.55, 1));
}
