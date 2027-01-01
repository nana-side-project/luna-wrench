// The place beside 「ジャンプ」 on a touch screen: 「視点」, and 「投げる」 once he can throw. Where nothing is gathered it is
// 「視点」 again. The view is in the pause menu meanwhile (ui/menu.ts); on a PC, F is always the view and R throws.
import '../styles/throw.css';
import { iron, kit } from '../game/iron';
import { canThrow, neverThrown, outOfReach, readyToThrow, throwing } from '../game/throwing';
import { cam } from '../camera/state';
import { touch } from '../input/controls';
import { D } from './dom';
import { secondNow } from './hud';

let can: boolean | null = null, ready = '', view = '', second: string | null = null;
/** Once a frame. */
export function updateTouchButtons(): void {
  // a later chapter may do something else here for a moment (「持つ」)
  const s = secondNow();
  if (s !== second) {
    second = s;
    view ||= D.tEye.textContent ?? '';
    D.tEye.textContent = s && s !== 'none' ? s : view;
    D.tEye.style.visibility = s === 'none' ? 'hidden' : '';
    D.tEye.classList.toggle('deed', !!s && s !== 'none');
  }
  const c = canThrow(), now = iron.back >= kit.cap && throwing.lined?.kind === 'in';
  // its rim shows what he has to throw, in the ten steps of the lamps on his back; a small arrow, that he must go nearer.
  // It is lit only when a full back would go in if he let go now; its rim, from the first grain he could throw to his first throw
  const state = !c ? '' : `${Math.min(10, Math.floor((iron.back / kit.cap) * 10 + 1e-6))} ${readyToThrow() ? '' : 'idle'} ${outOfReach() ? 'far' : ''} ${now ? 'full' : ''} ${throwing.drawn ? 'drawn' : ''} ${neverThrown() && readyToThrow() ? 'new' : ''}`;
  if (c !== can) {
    can = c;
    D.tEye.hidden = c;
    D.tThrow.hidden = D.kThrow.hidden = !c;
    if (c && touch.mode) cam.fp = false; // a finger finds no button for it any more: he starts seen from behind
  }
  if (state === ready) return;
  ready = state;
  const [n, ...on] = state.split(' ');
  D.tThrow.style.setProperty('--n', n || '0');
  for (const k of ['idle', 'far', 'full', 'drawn', 'new']) for (const el of [D.tThrow, D.kThrow]) el.classList.toggle(k, on.includes(k));
}
