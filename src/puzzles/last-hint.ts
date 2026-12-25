// The late hints of puzzles 1 to 4 that point somewhere: what the work lamp is turned to, and, at the very last hint of
// a puzzle, the place whose direction Bolt's sight marks (story/sight-things.ts). Read from the hint count, so a
// continued game marks it too.
import { S } from '../game/state';
import { inLaterChapter } from '../game/chapters';
import { P4, RABBIT, T2, type GP } from '../world/layout';
import { P3 } from './p3-shadow';

/** hintLv of the lamp's hint, and of the last one; `to`: what they are about. */
const LATE: Readonly<Record<number, { lamp: number; last: number; to: GP }>> = {
  1: { lamp: 3, last: 4, to: RABBIT },
  2: { lamp: 5, last: 5, to: T2 },
  3: { lamp: 3, last: 3, to: P3 },
  4: { lamp: 4, last: 4, to: P4 },
};
/** Puzzle 2 has nothing to match; in the others the place itself gives a sign once it is matched, and the lamp goes back to rest. */
const searching = (): boolean => S.opened && !S.done && !S.gather && !inLaterChapter() && !S.found && !S.carry && (S.p === 2 || !S.matched);
const from = (k: 'lamp' | 'last'): GP | null => {
  const l = LATE[S.p];
  return l && searching() && S.hintLv >= l[k] ? l.to : null;
};
export const lampAt = (): GP | null => from('lamp');
export const lastHintAt = (): GP | null => from('last');
