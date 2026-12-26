// The one page of the workbench: what he can make, and handing in the sand that is still on his back. [frame of step 3: a
// bare list that works; the owner of the bench replaces everything behind these three functions]
import '../styles/bench.css';
import { BENCH_FEEL } from '../config/bench';
import { gatherText } from '../game/gather';
import { iron } from '../game/iron';
import { actDown, actUp } from '../game/interact';
import { closeBench } from '../game/bench';
import { make, offers, shelfToCome } from '../game/tools';
import type { ToolId } from '../config/tools';
import { D } from './dom';

let root: HTMLElement | null = null, was = '', age = 0;

function build(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'bench-page';
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if ((e.target as HTMLElement).closest('[data-give]')) actDown();
  });
  for (const n of ['pointerup', 'pointercancel'] as const) el.addEventListener(n, () => actUp());
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement, b = t.closest<HTMLElement>('[data-tool]');
    if (b && age > BENCH_FEEL.noBuy) make(b.dataset.tool as ToolId);
    else if (t.closest('[data-close]')) closeBench();
  });
  D.stage.append(el);
  return el;
}
export function showBenchPage(): void {
  root ??= build();
  root.hidden = false;
  D.stage.classList.add('bench-open');
  was = '';
  age = 0;
  stepBenchPage(0);
}
export function hideBenchPage(): void {
  if (root) root.hidden = true;
  D.stage.classList.remove('bench-open');
}
/** Once a frame while it is open. */
export function stepBenchPage(rdt: number): void {
  if (!root) return;
  age += rdt;
  const list = offers(), now = JSON.stringify([list, iron.back >= 1]);
  if (now === was) return;
  was = now;
  root.innerHTML =
    list.map((o) => `<button type="button" data-tool="${o.id}" class="${o.state}"><b>${gatherText.tools[o.id]}</b><span>${o.state === 'can' || o.state === 'short' ? `${iron.ship}／${o.price}` : o.state === 'max' ? 'MAX' : ''}</span></button>`).join('') +
    (iron.back >= 1 ? `<button type="button" data-give>${gatherText.give}</button>` : '') +
    (shelfToCome() ? `<p>${gatherText.shelf}</p>` : '') +
    '<button type="button" data-close aria-label="閉じる">×</button>';
}
