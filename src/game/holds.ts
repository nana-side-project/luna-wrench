// How long the action button has to be held (real seconds). The one place that knows: interact.ts asks here for every hold.
import { HOLD } from '../config/tuning';

/**
 * Seconds for digging or fitting a part, now: it may depend on his tools and on how long he has been digging on.
 * iron: dark sand lies under his hand. (Handing in has a clock of its own: IRON.pourSecs, game/iron.ts.)
 */
export function needOf(kind: 'dig' | 'install', _iron = false): number {
  return HOLD[kind];
}
