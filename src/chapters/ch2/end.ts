// The end of this run: a quiet card over the lit crater, then he walks there as long as he likes. STUB (package flow).
import { S } from '../../game/state';
import { openPicture, type Station } from './station';

export const endStation: Station = {
  at: 'end',
  enter: async (fresh) => {
    void fresh; // false: the page was closed here. darkStation.enter(false) sets him down in the lit crater; the card does not come again
    openPicture();
    S.phase = 'play';
  },
  leave: () => {},
};
