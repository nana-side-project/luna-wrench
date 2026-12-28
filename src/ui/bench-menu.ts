// The one page of the workbench: a card for each tool he can make, in the order of the pegs, and handing in the sand that
// is still on his back. A tap makes it at once. Bolt and the bench are seen beside it (game/bench.ts turns the view), and
// a card fills while he works at its tool. The words come from content (chapters/ch1/gather-text.ts).
import '../styles/bench.css';
import { BENCH_FEEL } from '../config/bench';
import { TOOLS, type ToolId } from '../config/tools';
import { worn } from '../actors/bolt-gear';
import { cue } from '../audio/sfx';
import { busy, madeShare, making, rush, waiting } from '../fx/bench-work';
import { closeBench } from '../game/bench';
import { gatherText, gathering } from '../game/gather';
import { actDown, actUp } from '../game/interact';
import { iron, pour } from '../game/iron';
import { make, offers, shelfToCome, story, tools, valueOf, type Offer } from '../game/tools';
import { touch } from '../input/controls';
import { D } from './dom';

/** What the page says of a tool: what it is good for, and what the next level gives (from: what he has, 0: nothing yet). */
export interface ToolWords {
  what: string;
  gives: (from: number, to: number) => string;
}
/** Registered by content. */
export const benchText = {
  tools: {} as Partial<Record<ToolId, ToolWords>>,
  /** over the ship's sand, on the button that hands in, and on the one that closes */
  bank: '', give: '', close: '',
  /** on a card: so many grains are wanting; it costs nothing; no further for now; its last level */
  missing: (_n: number): string => '', free: '', later: '', max: '',
};

/** In one colour, 40 x 40. */
const ICON: Record<ToolId, string> = {
  width: '<path d="M5 13h30v5H5z"/><path d="M8 18v13M14 18v13M20 18v13M26 18v13M32 18v13" class="l"/>',
  basket: '<path d="M8 14h24l-3 19H11z" class="o"/><path d="M5 10h30v5H5z"/><circle cx="15" cy="23" r="2"/><circle cx="20" cy="23" r="2"/><circle cx="25" cy="23" r="2"/>',
  throw: '<circle cx="29" cy="12" r="6"/><path d="M5 33C8 24 13 18 20 15M4 24c3-6 7-10 12-13" class="d"/>',
  pull: '<path d="M10 7h7v13a3 3 0 0 0 6 0V7h7v13a10 10 0 0 1-20 0z"/><path d="M3 35h5M12 35h4M24 35h4M32 35h5" class="l"/>',
  legs: '<path d="M14 5h9v14l10 8v5H12V20z"/><path d="M5 14h5M3 21h6M5 28h4" class="l"/>',
  teeth: '<path d="M7 6h26v5H7z"/><path d="M11 11h4l-2 23zM18 11h4l-2 23zM25 11h4l-2 23z"/>',
  aim: '<circle cx="20" cy="20" r="12" class="o"/><circle cx="20" cy="20" r="4"/><path d="M20 3v8M20 29v8M3 20h8M29 20h8" class="l"/>',
  auto: '<path d="M9 34h13" class="l"/><path d="M15 32L25 13" class="o"/><path d="M19 8l12 5-3 5-12-5z"/><path d="M30 20c4 3 5 8 3 13" class="l"/>',
};
const GRAIN = '<svg class="gr" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1l5 3 2 5-4 5-6 1-4-5 2-6z"/></svg>';
const fmt = (n: number): string => Math.floor(n + 1e-3).toLocaleString('en-US');

interface Card {
  el: HTMLButtonElement;
  sig: string;
  paid: number;
}
const cards = new Map<ToolId, Card>();
let root: HTMLElement | null = null, bankEl: HTMLElement, giveEl: HTMLButtonElement, row: HTMLElement, note: HTMLElement;
/** open: s since it opened; rest: s since the last touch; settled: taps count; begun: this one began on the open page; early: s in which nothing counts; after: it is back after a scene. */
const at = { open: 0, rest: 0, settled: false, begun: false, early: BENCH_FEEL.noBuy as number, after: false, bank: 0, head: '', list: '', left: 0, w: 0 };
const q = <T extends HTMLElement>(el: HTMLElement, s: string): T => el.querySelector<T>(s)!;

function build(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'bench-page';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', gatherText.bench);
  el.innerHTML = `<div class="bp-head"><div class="bp-bank"><small>${benchText.bank}</small>${GRAIN}<b class="num"></b></div>
    <button type="button" class="bp-give" data-give><i></i><span></span></button><button type="button" class="bp-close" data-close>${benchText.close}</button></div><div class="bp-row"></div><p class="bp-note"></p>`;
  bankEl = q(el, '.bp-bank b');
  giveEl = q(el, '.bp-give');
  row = q(el, '.bp-row');
  note = q(el, '.bp-note');
  // The page opens while the finger is still down, and a double tap may end on a card: only a tap that began on the open
  // page counts, and none before the finger has rested. From then on every tap does. (detail 0: the keyboard.)
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    at.settled ||= at.open >= at.early && at.rest >= BENCH_FEEL.rest;
    at.rest = 0;
    at.begun = at.settled;
    if ((e.target as HTMLElement).closest('[data-give]') && (at.begun || !at.after)) actDown();
  });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave'] as const) el.addEventListener(n, () => actUp());
  el.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press hands in
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement, card = t.closest<HTMLElement>('[data-tool]');
    if (e.detail !== 0 && !at.begun && (at.after || !t.closest('[data-close]'))) return;
    if (t.closest('[data-close]')) return closeBench();
    if (card) press(card.dataset.tool as ToolId);
    else if (!t.closest('[data-give]') && busy()) rush(); // beside the cards: what lies on the bench is ready at once
  });
  D.stage.insertBefore(el, D.sub);
  return el;
}
function press(id: ToolId): void {
  const c = cards.get(id)!, now = performance.now();
  if (now - c.paid < BENCH_FEEL.rest * 1000) return;
  if (make(id)) {
    c.paid = now;
    again(c.el, 'hit');
  } else if (making() === id || waiting(id)) rush();
  else {
    cue('tick', { level: 0.6 });
    again(c.el, 'no');
  }
}
function again(el: HTMLElement, cls: string): void {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}
/** Arrows go from card to card, Enter (the browser's own click) or E, his own key, makes it. Before the game's keys: walking is WASD here. */
function keys(e: KeyboardEvent): void {
  if ((e.key === 'Enter' || e.key === ' ') && (e.repeat || at.open < at.early)) return e.preventDefault(); // one press, one level; and none with the press that has left a scene
  if (e.key.toLowerCase() === 'e' && !e.repeat && at.open >= at.early && row.contains(document.activeElement)) return (document.activeElement as HTMLElement).click();
  const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
  if (!d) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const all = [...row.querySelectorAll<HTMLElement>('[data-tool]')], i = all.indexOf(document.activeElement as HTMLElement);
  all[i < 0 ? 0 : (i + d + all.length) % all.length]?.focus();
}

/** It is there with its cards and its size, but not to be seen or touched yet: the view can be set for it. */
export function layBenchPage(): void {
  root ??= build();
  root.hidden = false;
  Object.assign(at, { open: 0, rest: 0, settled: false, begun: false, early: BENCH_FEEL.noBuy, after: false, bank: iron.ship, head: '', list: '', w: 0 });
  for (const c of cards.values()) (c.sig = ''), c.el.classList.remove('hit', 'no');
  stepBenchPage(0);
}
/** After layBenchPage(). */
export function showBenchPage(): void {
  if (!root) return;
  Object.assign(at, { open: 0, rest: 0 });
  window.addEventListener('keydown', keys, true);
  if (!root.classList.contains('on')) {
    void root.offsetWidth;
    root.classList.add('on');
  }
  if (!touch.mode && row.children.length === 1) (row.firstElementChild as HTMLElement).focus({ preventScroll: true }); // the only one: the keys are on it
}
export function hideBenchPage(): void {
  window.removeEventListener('keydown', keys, true);
  if (!root) return;
  root.classList.remove('on');
  if (root.contains(document.activeElement)) D.canvas.focus();
  root.hidden = true;
}
/** After a scene in which it was away: as it was, the keys on the card of that tool again. */
export function backBenchPage(id: ToolId): void {
  if (!root) return;
  root.hidden = false;
  Object.assign(at, { settled: false, begun: false, early: BENCH_FEEL.back, after: true, w: 0 });
  stepBenchPage(0);
  showBenchPage();
  if (!touch.mode) cards.get(id)?.el.focus({ preventScroll: true });
}
/** Where it begins, as a share of the picture's width: what lies left of it is Bolt's. */
export function benchPageLeft(): number {
  if (root && at.w !== innerWidth) {
    at.w = innerWidth;
    at.left = (innerWidth - root.offsetWidth - (parseFloat(getComputedStyle(root).right) || 12)) / innerWidth;
  }
  return at.left;
}

/** Levels there are as far as the story has come; what is beyond is not told. */
const known = (id: ToolId): number => Math.max(tools.lv[id], TOOLS[id].levels.filter((l) => l.ch <= story.now().chapter).length);
function cardOf(id: ToolId): Card {
  let c = cards.get(id);
  if (!c) {
    const el = document.createElement('button');
    el.type = 'button';
    el.dataset.tool = id;
    el.innerHTML = `<i class="fill"></i><svg class="ic" viewBox="0 0 40 40" aria-hidden="true">${ICON[id]}</svg><b class="nm">${gatherText.tools[id]}</b><span class="pips"></span><span class="what">${benchText.tools[id]?.what ?? ''}</span><span class="say"></span><small class="miss"></small><span class="cost"></span><u class="bar"><i></i><s></s></u>`;
    cards.set(id, (c = { el, sig: '', paid: -1e9 }));
  }
  return c;
}
function draw(o: Offer): void {
  const c = cardOf(o.id), { el } = c, now = making() === o.id, next = waiting(o.id), work = now || next, T = benchText.tools[o.id], price = o.state === 'can' || o.state === 'short';
  if (now) q(el, '.fill').style.transform = `scaleY(${madeShare().toFixed(3)})`;
  if (o.state === 'short') {
    q(el, '.bar s').style.transform = `scaleX(${Math.min(1, at.bank / o.price).toFixed(3)})`;
    q(el, '.bar i').style.transform = `scaleX(${Math.min(1, (at.bank + iron.back) / o.price).toFixed(3)})`; // with what is still on his back
  }
  const sig = [o.state, o.lv, o.missing, now, next].join();
  if (sig === c.sig) return;
  c.sig = sig;
  for (const s of ['can', 'short', 'later', 'max', 'now', 'next']) el.classList.toggle(s, s === 'now' ? now : s === 'next' ? next : !work && o.state === s);
  if (!now) q(el, '.fill').style.transform = '';
  // while it lies on the bench the card shows what is being made, not the next price
  const lv = work ? worn[o.id] : o.lv, n = known(o.id);
  q(el, '.pips').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < lv ? 'on' : work && i < o.lv ? 'new' : ''}"></i>`).join('');
  q(el, '.say').textContent = !T ? '' : work ? T.gives(0, valueOf(o.id)) : price ? T.gives(o.from, o.to) : T.gives(0, o.from);
  q(el, '.cost').innerHTML = work ? '' : price ? (o.price ? GRAIN + fmt(o.price) : benchText.free) : o.state === 'max' ? benchText.max : benchText.later;
  q(el, '.miss').textContent = o.state === 'short' && !work ? benchText.missing(o.missing) : '';
  el.setAttribute('aria-disabled', String(o.state !== 'can'));
}
/** Once a frame while it is open. */
export function stepBenchPage(rdt: number): void {
  if (!root) return;
  at.open += rdt;
  at.rest += rdt;
  at.bank += (iron.ship - at.bank) * Math.min(1, rdt * 8);
  if (Math.abs(iron.ship - at.bank) < 0.6) at.bank = iron.ship;
  const list = offers(), ids = list.map((o) => o.id).join();
  if (ids !== at.list) {
    at.list = ids;
    const chosen = document.activeElement;
    row.replaceChildren(...list.map((o) => cardOf(o.id).el));
    if (chosen instanceof HTMLElement && row.contains(chosen)) chosen.focus(); // a card more: the keys stay on theirs
    root.dataset.n = String(list.length);
    at.w = 0;
  }
  list.forEach(draw);
  // in the first iron there is one thing to do here: nothing to hand in, nothing to come
  const back = gathering() ? 0 : pour.on ? pour.whole - pour.out : iron.back, head = `${fmt(at.bank)}|${back}|${pour.on}|${shelfToCome()}`;
  if (head === at.head) return;
  at.head = head;
  bankEl.textContent = fmt(at.bank);
  giveEl.classList.toggle('gone', back < 1 && !pour.on);
  giveEl.disabled = back < 1 && !pour.on;
  q(giveEl, 'span').innerHTML = `${gatherText.back} <b class="num">${fmt(back)}</b>　${benchText.give}`;
  q(giveEl, 'i').style.transform = `scaleX(${pour.on ? (pour.out / Math.max(1, pour.whole)).toFixed(3) : 0})`;
  note.textContent = shelfToCome() ? gatherText.shelf : '';
  note.hidden = !note.textContent;
}
