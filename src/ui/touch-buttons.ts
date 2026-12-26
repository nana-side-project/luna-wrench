// The place beside 「ジャンプ」 on a touch screen: 「視点」, and 「投げる」 once he can throw. Where nothing is gathered it is
// 「視点」 again. The view is in the pause menu meanwhile (ui/menu.ts); on a PC, F is always the view and R throws.
import { canThrow, readyToThrow } from '../game/throwing';
import { cam } from '../camera/state';
import { touch } from '../input/controls';
import { D } from './dom';

let can: boolean | null = null, ready: boolean | null = null;
/** Once a frame. */
export function updateTouchButtons(): void {
  const c = canThrow(), r = c && readyToThrow();
  if (c !== can) {
    can = c;
    D.tEye.hidden = c;
    D.tThrow.hidden = D.kThrow.hidden = !c;
    if (c && touch.mode) cam.fp = false; // a finger finds no button for it any more: he starts seen from behind
  }
  if (r !== ready) {
    ready = r;
    D.tThrow.classList.toggle('idle', !r);
  }
}
