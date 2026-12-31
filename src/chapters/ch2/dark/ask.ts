// What she answers and what a control says, from the state alone (no DOM, no three.js): chapters/ch2/dark/ask.ts
import type { Lit } from '../../../world/dark/light';

export type Row = 'dark' | 'up' | 'down' | 'vein' | 'free' | 'bend' | 'sleep' | 'ring';
export interface AskState {
  /** m over the upper floor; he is sliding down the dust */
  h: number;
  chute: boolean;
  /** the light as it runs without him and without what he carries (carry.ts: bare) */
  set: Pick<Lit, 'on'>;
  /** how many blades have light in the picture he sees */
  awake: number;
  /** a glass within his reach, or under his hand, that has no light */
  atDark: boolean;
  /** the snow is gone from C; the globe stands inside the ring */
  free: boolean;
  globeInRing: boolean;
  seen: { floor?: boolean; blade?: boolean; vein?: boolean; bend?: boolean };
}
/** Over it he stands on the rim; under it in the bowl, behind the ridge, from where neither B nor A can be seen. */
export const RIM = 34, BOWL = -6;

/** The first link that is missing now, wherever he is: its row, and the lines of it that are so, in their order. */
function missing(s: AskState): { row: Row; lines: readonly number[] } {
  const { on } = s.set, all = [0, 1, 2], later = [1, 2];
  if (!s.seen.vein) return { row: 'vein', lines: s.seen.blade ? all : later };
  if (!s.free) return { row: 'free', lines: all };
  if (!on.has('M')) return { row: 'vein', lines: later };
  // light on the small mirror: he has carried it into the beam already, only the way it looks is missing
  if (!s.seen.bend) return { row: 'bend', lines: on.has('C') ? [0, 2] : all };
  if (s.globeInRing && !on.has('G')) return { row: 'sleep', lines: on.has('C') ? [0, 2] : all };
  return { row: 'ring', lines: s.awake === 1 ? all : later };
}
/** Asked for the n-th time (0, 1, 2 ..): which line of which row. The last one stays. The counter n belongs to `count`. */
export function answerOf(s: AskState, n: number): { row: Row; i: number; count: Row } {
  const { on } = s.set, rim = s.h > RIM, pick = (row: Row, l: readonly number[], count = row) => ({ row, i: l[Math.min(n, l.length - 1)]!, count });
  if (!on.has('B') && !on.has('M')) return rim ? pick('dark', [0, 1, 2]) : pick('up', s.atDark || (!on.has('C') && !on.has('G')) ? [0, 1, 2, 3] : [1, 2, 3]);
  if (rim || s.chute) {
    // whoever has been down gets the plain answer at last; whoever has not hears of nothing he has not seen
    if (n < 2 || !s.seen.floor || s.chute) return pick('down', [0]);
    return { row: missing(s).row, i: 2, count: 'down' };
  }
  const m = missing(s);
  return pick(m.row, m.lines);
}
/** 「スティックで、光が動く」 stands only where it is so. on: the light in the picture he sees. */
export const moves = (hand: 'A' | 'B' | 'C' | 'G' | null, on: Lit['on']): boolean => hand === 'A' || (hand !== null && on.has(hand));
