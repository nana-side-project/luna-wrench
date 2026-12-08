// The checklist card (やることカード, chapter2.md 3.8): top-left in the place and look of chapter 1's 「ミラの言葉」
// card. Rows are tappable (tap = ask Mira about that row's puzzle; on touch screens 44 px tall, or as tall as fits
// above the joystick's box); a done row is a cyan dot with its text struck through. On phones (screens under 500 px
// high) only one of the photo card and the checklist shows; the other becomes a 44 px tab (「写真」 / 「やること」)
// that swaps them. A checklist that would not fit above the joystick's
// box folds to one line 「やること ●●○○」. Screens 500 px or taller stack both cards.
// New elements use ch2- class names.
import { chapterText } from '../game/chapters';

export interface ChecklistRow {
  key: string;
  label: string;
  sub: string;
  done: boolean;
}

/** onTap: a row was tapped (the game asks Mira about it and gives it the widget for 60 s); onLayout: the cards moved. */
export const checklistHooks = {
  onTap: (key: string): void => {
    void key;
  },
  onLayout: (): void => {},
};

/**
 * Which puzzle uses the photo card (its owner shows the photo instead of the list on phones), and what the player
 * chose with the tab since the owner last changed.
 */
export const leftCards = { photoKey: null as string | null, pick: null as 'photo' | 'list' | null, owner: null as string | null };

const dom = {
  card: null as HTMLElement | null,
  title: null as HTMLElement | null,
  list: null as HTMLUListElement | null,
  fold: null as HTMLElement | null,
  tab: null as HTMLButtonElement | null,
};
let rows: ChecklistRow[] = [];
let rowsSig = '';

// the tab's labels are UI chrome (button text); the card's default title comes from content (chapterText)
const TAB_PHOTO = '写真';
const TAB_LIST = 'やること';
/** px: the shortest a checklist row gets on a touch screen before the list folds to one line */
const ROW_MIN = 26;

export function initChecklist(): void {
  if (dom.card) return;
  const hud = document.querySelector('.hud');
  if (!hud) return;
  const card = document.createElement('div');
  card.className = 'photo box words ch2-check';
  card.hidden = true;
  card.innerHTML = `<div class="wt ch2-check-title"></div><ul class="ch2-check-list"></ul><div class="ch2-check-fold" hidden></div>`;
  hud.appendChild(card);
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'ch2-tab';
  tab.hidden = true;
  hud.appendChild(tab);
  dom.card = card;
  dom.title = card.querySelector('.ch2-check-title');
  dom.list = card.querySelector('.ch2-check-list');
  dom.fold = card.querySelector('.ch2-check-fold');
  dom.tab = tab;
  card.addEventListener('click', (e) => {
    const li = (e.target as HTMLElement).closest('li[data-k]') as HTMLElement | null;
    if (li && li.dataset.k) checklistHooks.onTap(li.dataset.k);
  });
  tab.addEventListener('click', () => {
    leftCards.pick = tab.dataset.to === 'photo' ? 'photo' : 'list';
    layoutLeftCards();
  });
  window.addEventListener('resize', () => layoutLeftCards());
}

/** Show these rows (null hides the card). Rebuilds only when something changed. */
export function setChecklist(next: ChecklistRow[] | null, title?: string): void {
  if (!dom.card || !dom.list || !dom.title) return;
  rows = next ? next.map((r) => ({ ...r })) : [];
  const sig = next ? (title || '') + '|' + next.map((r) => `${r.key}:${r.label}:${r.sub}:${r.done ? 1 : 0}`).join('|') : '';
  if (sig === rowsSig) return;
  rowsSig = sig;
  dom.title.textContent = title || chapterText.checklistTitle;
  dom.list.innerHTML = '';
  for (const r of rows) {
    const li = document.createElement('li');
    li.dataset.k = r.key;
    li.className = 'ch2-check-row' + (r.done ? ' done' : '');
    li.innerHTML = '<i></i><b></b><span></span>';
    (li.children[1] as HTMLElement).textContent = r.label;
    (li.children[2] as HTMLElement).textContent = r.sub;
    li.setAttribute('role', 'button');
    li.tabIndex = 0;
    dom.list.appendChild(li);
  }
  if (dom.fold) dom.fold.textContent = TAB_LIST + ' ' + rows.map((r) => (r.done ? '●' : '○')).join('');
  layoutLeftCards();
}

/** The widget owner changed: on phones the photo puzzle's owner shows the photo, everyone else the list. */
export function setLeftOwner(key: string | null): void {
  if (key === leftCards.owner) return;
  leftCards.owner = key;
  leftCards.pick = null;
  layoutLeftCards();
}

const rectOf = (el: Element | null): DOMRect | null => (el && !(el as HTMLElement).hidden ? el.getBoundingClientRect() : null);

/** Decide which left card shows, where the tab goes, and whether the list folds. Cheap; called on changes and resize. */
export function layoutLeftCards(): void {
  const card = dom.card, tab = dom.tab, photo = document.getElementById('photo');
  if (!card || !tab || !photo) return;
  const hasList = rows.length > 0;
  const hasPhoto = leftCards.photoKey != null;
  card.style.top = card.style.bottom = '';
  tab.style.left = tab.style.top = '';
  card.classList.remove('ch2-folded');
  if (dom.fold) dom.fold.hidden = true;
  if (!hasList) {
    card.hidden = true;
    tab.hidden = true;
    if (hasPhoto) photo.hidden = false;
    checklistHooks.onLayout();
    return;
  }
  const tall = window.innerHeight >= 500;
  let showPhoto = hasPhoto, showList = true;
  if (hasPhoto && !tall) {
    const ownerWantsPhoto = leftCards.owner === leftCards.photoKey;
    const pick = leftCards.pick ?? (ownerWantsPhoto ? 'photo' : 'list');
    showPhoto = pick === 'photo';
    showList = !showPhoto;
  }
  if (hasPhoto) photo.hidden = !showPhoto;
  card.hidden = !showList;
  // both on a tall screen: stack the list beyond the photo (below it under the status, above it at the bottom)
  if (showPhoto && showList) {
    const pr = photo.getBoundingClientRect(), stage = document.getElementById('stage')!.getBoundingClientRect();
    const cs = getComputedStyle(photo);
    if (cs.top !== 'auto' && pr.top - stage.top < stage.height / 2) card.style.top = pr.bottom - stage.top + 8 + 'px';
    else card.style.bottom = stage.bottom - pr.top + 8 + 'px';
  }
  // the tab under the shown card (beside it when there is no room above the joystick)
  const joy = document.getElementById('joy');
  const jr = joy && !joy.closest('[hidden]') ? joy.getBoundingClientRect() : null;
  const limit = jr ? jr.top - 6 : window.innerHeight - 8;
  if (hasPhoto && !(showPhoto && showList)) {
    tab.hidden = false;
    tab.textContent = showPhoto ? TAB_LIST : TAB_PHOTO;
    tab.dataset.to = showPhoto ? 'list' : 'photo';
  } else tab.hidden = true;
  // touch screens: rows are 44 px tap targets, or as tall as fits above the joystick's box; fold the list when even
  // ROW_MIN px rows would reach into it
  card.style.removeProperty('--ch2-row-h');
  if (showList) {
    let cr = card.getBoundingClientRect();
    const touchUI = !!card.closest('.touchui');
    if (cr.bottom > limit && touchUI && dom.list && dom.list.children.length) {
      const items = dom.list.children, n = items.length;
      const first = items[0].getBoundingClientRect(), last = items[n - 1].getBoundingClientRect();
      const gaps = last.bottom - first.top - n * first.height; // the gaps between rows (rows share one height)
      const h = Math.floor((limit - (cr.bottom - last.bottom) - first.top - gaps) / n);
      if (h >= ROW_MIN) {
        card.style.setProperty('--ch2-row-h', h + 'px');
        cr = card.getBoundingClientRect();
      }
    }
    if (cr.bottom > limit) {
      card.style.removeProperty('--ch2-row-h');
      card.classList.add('ch2-folded');
      if (dom.fold) dom.fold.hidden = false;
    }
  }
  if (!tab.hidden) {
    const shown = rectOf(showPhoto ? photo : card);
    if (shown) {
      const stage = document.getElementById('stage')!.getBoundingClientRect();
      if (shown.bottom + 6 + 44 <= limit) {
        tab.style.left = shown.left - stage.left + 'px';
        tab.style.top = shown.bottom - stage.top + 6 + 'px';
      } else {
        tab.style.left = shown.right - stage.left + 6 + 'px';
        tab.style.top = Math.max(shown.top, shown.bottom - 44) - stage.top + 'px';
      }
    }
  }
  checklistHooks.onLayout();
}

/** Hide the card and the tab (a chapter ends). */
export function resetChecklist(): void {
  leftCards.photoKey = null;
  leftCards.pick = null;
  leftCards.owner = null;
  setChecklist(null);
  if (dom.card) dom.card.hidden = true;
  if (dom.tab) dom.tab.hidden = true;
}
