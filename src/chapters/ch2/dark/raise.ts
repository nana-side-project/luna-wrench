// Plays the list of raise-score.ts on the fallen mirror.
import { play } from '../../../story/mending';
import { prepare } from '../../../story/mend-score';
import { S } from '../../../game/state';
import { dark } from '../../../world/dark/set';
import { RAISE, raiseSite } from './raise-score';

/** up: called once when it counts (the save); ends true unless something else has begun meanwhile. */
export const raise = (up: () => void): Promise<boolean> => {
  S.p = 4;
  return play(prepare(4, RAISE, raiseSite), {
    site: raiseSite,
    seat: up,
    sing: () => {},
    settle: () => (dark.up = 1),
    shown: (v) => (dark.up = 1 - v.part),
  });
};
