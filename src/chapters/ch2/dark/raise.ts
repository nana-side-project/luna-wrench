// Plays the list of raise-score.ts on a fallen mirror. The trial of the dark crater no longer needs it; it is kept for the mirror on the
// rim (docs/design/dark-crater.md 11).
import { play } from '../../../story/mending';
import { prepare } from '../../../story/mend-score';
import { S } from '../../../game/state';
import { RAISE, raiseSite } from './raise-score';

/** up: called once when it counts (the save); shown: how far it stands, 0..1; ends true unless something else has begun meanwhile. */
export const raise = (up: () => void, shown: (k: number) => void): Promise<boolean> => {
  S.p = 4;
  return play(prepare(4, RAISE, raiseSite), {
    site: raiseSite,
    seat: up,
    sing: () => {},
    settle: () => shown(1),
    shown: (v) => shown(1 - v.part),
  });
};
