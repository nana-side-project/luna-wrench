// The faint 「作業台で強化する」 without a box, for whoever has forgotten the bench. When it shows is game/bench-reminder.ts's
// business; it steps back for her words and for
// those above his head, and takes no touch.
import '../styles/bench.css';
import { gatherText, remind } from '../game/gather';
import { D } from './dom';

let el: HTMLElement | null = null;
/** Once a frame. */
export function drawRemind(): void {
  if (!remind.on && !el) return;
  if (!el) {
    el = document.createElement('div');
    el.className = 'bench-remind';
    el.setAttribute('aria-hidden', 'true');
    el.textContent = gatherText.remind;
    D.stage.insertBefore(el, D.sub);
  }
  el.classList.toggle('on', remind.on && D.prompt.hidden && !D.stage.classList.contains('sub-on'));
}
