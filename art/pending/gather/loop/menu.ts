// The bench's menu: one panel, eight tiles in the order of the pegs. A press buys at once, or marks what he saves for.
import { G } from '../game/state';
import { D } from '../ui/dom';
import * as snd from '../audio/sfx';
import { bench, benchHooks, buildLine, buildShare, building, closeBench, rush, waiting, working } from './bench';
import { burn, mayBurn } from './finds';
import { comb } from './comb';
import { seen } from './gear';
import { L, canBuy, gate, isMax, missing, offered, opened, price, shownMax } from './state';
import { KEYS, LINES, type LineKey } from './table';

/** Drawn in one colour; 40 x 40. */
const ICON: Record<LineKey, string> = {
  width: '<path d="M5 14h30v5H5z"/><path d="M8 19v13M14 19v13M20 19v13M26 19v13M32 19v13" class="l"/>',
  basket: '<path d="M8 13h24l-3 20H11z" class="o"/><path d="M5 9h30v5H5z"/><circle cx="15" cy="23" r="2"/><circle cx="20" cy="23" r="2"/><circle cx="25" cy="23" r="2"/>',
  throw: '<circle cx="29" cy="12" r="6"/><path d="M5 33C8 24 13 18 20 15" class="d"/><path d="M4 24c3-6 7-10 12-13" class="d"/>',
  legs: '<path d="M14 5h9v14l10 8v5H12V20z"/><path d="M5 14h5M3 21h6M5 28h4" class="l"/>',
  teeth: '<path d="M7 6h26v5H7z"/><path d="M11 11h4l-2 23zM18 11h4l-2 23zM25 11h4l-2 23z"/>',
  pull: '<path d="M10 7h7v13a3 3 0 0 0 6 0V7h7v13a10 10 0 0 1-20 0z"/><path d="M3 35h5M12 35h4M24 35h4M32 35h5" class="l"/>',
  aim: '<circle cx="20" cy="20" r="12" class="o"/><circle cx="20" cy="20" r="4"/><path d="M20 3v8M20 29v8M3 20h8M29 20h8" class="l"/>',
  auto: '<path d="M9 34h13" class="l"/><path d="M15 32L25 13" class="o"/><path d="M19 8l12 5-3 5-12-5z"/><path d="M30 20c4 3 5 8 3 13M33 33l-4-3M33 33l3-4" class="l"/>',
};
const GRAIN = '<svg class="gr" viewBox="0 0 16 16"><path d="M8 1l5 3 2 5-4 5-6 1-4-5 2-6z"/></svg>';
interface Tile { k: LineKey; el: HTMLElement; b: HTMLButtonElement; pips: HTMLElement; say: HTMLElement; has: HTMLElement; cost: HTMLElement; paidAt: number; bar: HTMLElement; soon: HTMLElement; fill: HTMLElement; far: HTMLElement; sw: HTMLButtonElement | null; was: string }
const tiles: Tile[] = [];
let bank = 0, shownBank = '', shownBag = '', sel = -1, joyT = 0, armed = false, begun = false, openT = 0, restT = 0, settled = false;
const fmt = (n: number): string => Math.floor(n + 1e-3).toLocaleString('en-US');

export function initMenu(): void {
  // The menu opens while the finger is still down on the bench button, and the click of that same tap lands on the tile that
  // now lies under it: only a tap that began on the open menu counts. (Clicks without a pointer, detail 0, are the keyboard's.)
  // The second half of a double tap, and the taps of someone who tapped on through the build, begin on the open menu too: nothing
  // is taken until it has stood for half a second and the finger has rested. From then on every tap counts.
  D.bench.addEventListener('pointerdown', () => {
    settled ||= openT >= 0.5 && restT >= 0.35;
    restT = 0;
    begun = settled;
  }, true);
  D.bench.addEventListener('click', (e) => {
    if (begun || e.detail === 0) return void (begun = false);
    e.stopPropagation();
    e.preventDefault();
  }, true);
  for (const k of KEYS) {
    const el = document.createElement('div');
    el.className = 'tile';
    el.dataset.k = k;
    el.innerHTML = `<button type="button" class="buy"><i class="fill"></i><svg class="ic" viewBox="0 0 40 40" aria-hidden="true">${ICON[k]}</svg><b class="nm">${LINES[k].name}</b><span class="pips"></span><span class="say"></span><span class="has"></span><i class="more"></i><span class="cost"></span><small class="far"></small><u class="bar"><i></i><s></s></u></button>`;
    if (k === 'aim' || k === 'auto') el.insertAdjacentHTML('beforeend', '<button type="button" class="sw"></button>');
    D.bTiles.appendChild(el);
    const f = <T extends HTMLElement>(c: string): T => el.querySelector(c) as T;
    const t: Tile = { k, el, b: f('.buy'), pips: f('.pips'), say: f('.say'), has: f('.has'), paidAt: -1e9, cost: f('.cost'), bar: f('.bar s'), soon: f('.bar i'), fill: f('.fill'), far: f('.far'), sw: el.querySelector('.sw'), was: '' };
    tiles.push(t);
    t.b.addEventListener('click', (e) => {
      e.stopPropagation();
      t.b.blur(); // so that Enter means the tile the arrows are on
      press(k);
    });
    t.sw?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (k === 'aim') L.aimOn = !L.aimOn;
      else L.autoOn = !L.autoOn;
      snd.menuTick();
      draw();
    });
  }
  D.bClose.addEventListener('click', (e) => (e.stopPropagation(), closeBench()));
  D.bBurn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!mayBurn()) return;
    closeBench();
    burn();
  });
  // a tap beside the tiles: what lies on the bench is ready at once
  D.bench.addEventListener('click', () => working() && rush());
}
/** A tile is pressed: buy it, or make it the wish. */
export function press(k: LineKey): void {
  if (!bench.open || !opened(k)) return;
  const t = tiles.find((x) => x.k === k)!, now = performance.now();
  if (now - t.paidAt < 350) return; // the second half of a double tap buys nothing
  if (buildLine(k)) {
    t.paidAt = now;
    t.el.classList.remove('hit');
    void t.el.offsetWidth;
    t.el.classList.add('hit');
  } else if (offered(k)) {
    if (L.wish !== k || !L.picked) {
      L.wish = k;
      L.picked = true;
      snd.menuTick();
    }
  } else if (working()) rush();
  draw();
}
/** Arrow keys and Enter. */
export function menuKey(k: string): boolean {
  if (!bench.open) return false;
  const live = tiles.map((t, i) => (opened(t.k) ? i : -1)).filter((i) => i >= 0);
  if (k === 'enter') {
    if (sel >= 0) press(tiles[sel]!.k);
    return true;
  }
  const d = { arrowleft: -1, arrowright: 1, arrowup: -4, arrowdown: 4 }[k];
  if (!d) return false;
  if (sel < 0) sel = live[0] ?? 0;
  else if (live.includes(sel + d)) sel += d;
  else sel = (Math.abs(d) === 1 ? live[(live.indexOf(sel) + d + live.length) % live.length] : undefined) ?? sel;
  draw();
  return true;
}
function draw(): void {
  const on = building(), queued = waiting(), deep = comb.thinT > 8 && offered('teeth');
  tiles.forEach((t, i) => {
    const k = t.k, op = opened(k), max = op && isMax(k), g = op ? gate(k) : null, can = op && canBuy(k), p = max || !op ? 0 : price(k);
    // while a piece is on the bench the tile shows what was paid for, not the next price
    const line = LINES[k], lv = L.lv[k], made = on === k || queued.includes(k), n = op ? (made ? seen[k] : lv) + line.lv0 : 0, far = L.wish === k && L.picked && !can && !max && !g && p - L.bank > 90 * Math.max(1, L.flow);
    const cls = `tile${op ? '' : ' none'}${max ? ' max' : ''}${can ? ' can' : ''}${g ? ' gate' : ''}${on === k ? ' busy' : ''}${queued.includes(k) ? ' next' : ''}${L.wish === k && !can && op && !max ? ' wish' : ''}${sel === i ? ' sel' : ''}${deep && k === 'teeth' && !made ? ' deep' : ''}`;
    const sig = `${cls}|${n}|${p}|${g && missing(k)}|${L.aimOn}${L.autoOn}|${far}`;
    if (!max && op) {
      t.bar.style.transform = `scaleX(${Math.min(1, p ? bank / p : 1).toFixed(3)})`;
      t.soon.style.transform = `scaleX(${Math.min(1, p ? (bank + L.bag + L.hand) / p : 1).toFixed(3)})`; // with what is still on his back
    }
    if (sig === t.was) return;
    t.was = sig;
    t.el.className = cls + (t.el.classList.contains('hit') ? ' hit' : '');
    t.b.disabled = !op;
    t.b.setAttribute('aria-label', op ? `${line.name} レベル${n}` : 'まだ、ない');
    if (!op) return;
    t.pips.innerHTML = Array.from({ length: shownMax(k) }, (_, q) => `<i${q < n ? ' class="on"' : made && q < lv + line.lv0 ? ' class="new"' : ''}></i>`).join('');
    t.say.textContent = max ? '' : line.say(line.v[lv]!, line.v[lv + 1]!, lv);
    t.has.textContent = made ? line.has(line.v[lv]!) : '';
    t.cost.innerHTML = max ? 'MAX' : g ? `部品が あと${missing(k)}つ` : p ? GRAIN + p.toLocaleString('en-US') : 'つくれる';
    t.far.textContent = far ? 'まだ先' : '';
    if (t.sw) {
      const v = k === 'aim' ? L.aimOn : L.autoOn;
      t.sw.hidden = !lv;
      t.sw.innerHTML = `<b class="${v ? 'on' : ''}">入</b><b class="${v ? '' : 'on'}">切</b>`;
      t.sw.setAttribute('aria-pressed', String(v));
    }
  });
  const b = tiles.find((t) => t.k === on);
  b?.pips.style.setProperty('--k', buildShare().toFixed(2));
  for (const t of tiles) t.fill.style.transform = `scaleY(${t === b ? buildShare().toFixed(2) : 0})`;
  D.bBurn.hidden = !mayBurn();
}
/** x, y: the stick; wasd: a walking key is down. */
export function updateMenu(dt: number, push: boolean): void {
  bank += (L.bank - bank) * Math.min(1, dt * 7);
  if (Math.abs(L.bank - bank) < 0.6) bank = L.bank;
  D.stage.classList.toggle('benching', G.benchLook);
  if (!bench.open) return;
  openT += dt;
  restT += dt;
  if (!push) armed = true; // a thumb still on the stick from walking up must be lifted once before it can close
  joyT = push && armed ? joyT + dt : 0;
  if (joyT > 0.12) return closeBench();
  const s = fmt(bank);
  if (s !== shownBank) D.bBank.innerHTML = GRAIN + (shownBank = s);
  // only what the ship holds can pay; what is still on his back is named, or the low number would be a riddle
  const back = Math.floor(L.bag + L.hand + 1e-3), b = back ? `${fmt(back)}|${mayBurn()}` : '';
  if (b !== shownBag) {
    shownBag = b;
    D.bBag.innerHTML = back ? `背中に<b> ${fmt(back)}</b><i>ロケットにわたすと使える</i>` : '';
    D.bBag.classList.toggle('short', mayBurn());
  }
  draw();
}
benchHooks.opened = () => {
  sel = -1;
  joyT = 0;
  openT = restT = 0;
  armed = begun = settled = false;
  D.bench.hidden = false;
  void D.bench.offsetWidth;
  D.bench.classList.add('on');
  for (const t of tiles) t.was = '';
  draw();
};
benchHooks.closed = () => {
  D.bench.classList.remove('on');
  D.bench.hidden = true;
};
export const tileOf = (k: LineKey): HTMLButtonElement => tiles.find((t) => t.k === k)!.b;
