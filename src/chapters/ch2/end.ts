// The end of this run: a quiet card over the lit crater, then he walks there as long as he likes.
import { RUN_CH2 } from '../../config/tuning';
import { resetGame } from '../../game/flow';
import { S } from '../../game/state';
import { D } from '../../ui/dom';
import { hideCard, showCard } from '../../ui/overlays';
import { END } from './lines';
import { openPicture, type Station } from './station';

const card = { on: false };
export const cardOn = (): boolean => card.on;
function walk(): void {
  card.on = false;
  hideCard();
  S.phase = 'play';
  D.canvas.focus();
}
export const endStation: Station = {
  at: 'end',
  /** fresh false: the page was closed here. The crater under it has set him down in the light; the card does not come again. */
  enter: async (fresh) => {
    openPicture();
    if (!fresh) {
      S.phase = 'play';
      return;
    }
    card.on = true;
    S.phase = 'end';
    showCard({
      title: END.title, text: END.text, memories: END.memories, secs: RUN_CH2.card,
      buttons: [{ label: END.walk, on: walk }, { label: END.again, ghost: true, on: () => resetGame(true), ask: END.sure }],
    });
  },
  leave: () => {
    if (card.on) hideCard();
    card.on = false;
  },
};
