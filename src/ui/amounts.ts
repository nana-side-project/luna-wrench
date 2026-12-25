// The iron on Bolt's back and in the ship, one thin line under his status: always there from the first scoop on, away
// only in a movie or a scripted scene (the HUD goes with those).
import '../styles/gather.css';
import { gatherText } from '../game/gather';
import { iron, kit, known } from '../game/iron';
import { S } from '../game/state';
import { D } from './dom';

let el: HTMLElement | null = null, was = '';
const n = (v: number): string => v.toLocaleString('en-US');

/** Once a frame. */
export function updateAmounts(): void {
  const on = known() && S.opened && !S.done && S.phase !== 'cine';
  if (!on) {
    if (el) el.hidden = true;
    D.stage.classList.remove('iron-on');
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.className = 'iron-line';
    el.innerHTML = '<span></span><b class="num"></b><span></span><b class="num"></b>';
    D.status.after(el);
  }
  el.hidden = false;
  D.stage.classList.add('iron-on');
  const now = [gatherText.back, `${n(iron.back)}／${n(kit.cap)}`, gatherText.ship, n(iron.ship)];
  if (now.join() === was) return;
  was = now.join();
  now.forEach((t, i) => (el!.children[i]!.textContent = t));
  el.classList.toggle('full', iron.back >= kit.cap);
}
