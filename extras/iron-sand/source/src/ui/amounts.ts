// The iron on Bolt's back and in the ship, one thin line under his status: always there from the first scoop on, away
// only in a movie or a scripted scene (the HUD goes with those). While he hands in, and a moment longer, it stands larger
// and says how much has just gone over.
import '../styles/gather.css';
import { IRON_FEEL } from '../config/tuning';
import { gatherText } from '../game/gather';
import { iron, kit, known, onIron } from '../game/iron';
import { S } from '../game/state';
import { D } from './dom';

let el: HTMLElement | null = null, was = '';
/** What went over in this hand-in, and s it is still told. */
const gone = { n: 0, t: 0, centre: false };
onIron('pourStart', () => Object.assign(gone, { centre: false, n: 0, t: IRON_FEEL.told }));
onIron('pour', (e) => Object.assign(gone, { n: gone.n + e.n, t: IRON_FEEL.told }));
onIron('land', (e) => Object.assign(gone, { centre: e.extra > 0, n: e.n + e.extra, t: IRON_FEEL.told }));
const n = (v: number): string => v.toLocaleString('en-US');

/** Once a frame. */
export function updateAmounts(rdt: number): void {
  const on = known() && S.opened && !S.done && S.phase !== 'cine';
  if (!on) {
    if (el) el.hidden = true;
    gone.t = 0;
    D.stage.classList.toggle('iron-on', false); // toggle() writes nothing when nothing changes: remove() would, and every picture would work out all styles anew
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.className = 'iron-line';
    el.innerHTML = '<span></span><b class="num"></b><span></span><b class="num"></b><i class="num"></i>';
    D.status.after(el);
  }
  el.hidden = false;
  D.stage.classList.toggle('iron-on', true);
  gone.t = Math.max(0, gone.t - rdt);
  const now = [gatherText.back, `${n(iron.back)}／${n(kit.cap)}`, gatherText.ship, n(iron.ship), gone.t && gone.n ? `＋${n(gone.n)}${gone.centre ? `　${gatherText.centre}` : ''}` : ''];
  if (now.join() === was) return;
  was = now.join();
  now.forEach((t, i) => (el!.children[i]!.textContent = t));
  el.classList.toggle('full', iron.back >= kit.cap);
  el.classList.toggle('told', now[4] !== '');
}
