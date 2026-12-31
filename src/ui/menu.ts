// The pause and settings menu (chapter2.md 1, 7.2): opened by tapping the BOLT-7 status (top left) or with Esc.
// It pauses the game (game/state setPaused('menu')). Items: ヒントの早さ（すぐ／ふつう／なし）, 音 with the three
// volume sliders (全体の音量, 音楽, 効果音: ui/volume.ts),
// 画面を回す速さ, 動きを減らす, きろく (each puzzle's time and 「ミラと話した回数」; the word ヒント never appears
// there). When storage is blocked it says 「この端末では、続きを保存できません」. Works with touch and keys; the panel
// sits in the middle, clear of the joystick and the buttons.
import { CAM_SPEEDS } from '../config/tuning';
import { audio } from '../audio/sfx';
import { SETTINGS, setPaused, type HintSpeed } from '../game/state';
import { saveStatus } from '../game/save';
import { rocketName } from '../game/names';
import { words } from './words';
import { bindSliders, onSoundChange, setSound, volumeRowsHTML } from './volume';

export interface RecordRow {
  label: string;
  secs: number;
  done: boolean;
}

/** Wiring (the game sets these). */
export const menuHooks = {
  canOpen: (): boolean => true,
  records: (): RecordRow[] => [],
  talks: (): number => 0,
  /** 「思い出を見る」: the movies seen or gone past (none: the button is not there), whether one may be watched right now, and showing it */
  memories: (): { id: string; label: string }[] => [],
  canRecall: (): boolean => true,
  recall: (_id: string): void => {},
  /** a setting changed (save soon, re-render what depends on it) */
  onChange: (): void => {},
  /** the menu opened / closed (release held inputs, give focus back) */
  onOpen: (): void => {},
  onClose: (): void => {},
  renderMute: (): void => {},
  /**
   * the view (behind him, or his eyes), while its button on the screen is another one's: what the row and its choices are
   * called, or null where it has its own button
   */
  view: (): { name: string; behind: string; eyes: string; fp: boolean } | null => null,
  setView: (_fp: boolean): void => {},
  /** rows a chapter adds: its name, its choices, which one holds (null: a button), and choosing. `true` from set closes the menu */
  extra: [] as MenuRow[],
};
export interface MenuRow {
  key: string;
  /** shown just now? */
  on(): boolean;
  name: string;
  opts: [value: string, label: string][];
  now(): string | null;
  set(v: string): boolean | void;
  /** a page of the menu that the choice opens: a name and what is said of it, line by line (instead of now/set) */
  page?(): [name: string, text: string][];
}

const dom = { root: null as HTMLElement | null, rows: null as HTMLElement | null, rec: null as HTMLElement | null, recList: null as HTMLElement | null, memRow: null as HTMLElement | null, mem: null as HTMLElement | null, memList: null as HTMLElement | null, wordRow: null as HTMLElement | null, words: null as HTMLElement | null, nosave: null as HTMLElement | null };
let open = false;

const fmt = (x: number): string => {
  const s = Math.round(x);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const seg = (k: string, opts: [string, string][]): string =>
  `<div class="ch2-seg" role="group" data-k="${k}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="false">${l}</button>`).join('')}</div>`;

export function initMenu(): void {
  if (dom.root) return;
  const stage = document.getElementById('stage');
  if (!stage) return;
  const root = document.createElement('div');
  root.className = 'ch2-menu';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', '一時停止');
  root.innerHTML = `<div class="ch2-menu-panel">
  <div class="ch2-menu-head"><span class="ch2-menu-tag">PAUSE</span><b>一時停止</b><button type="button" class="ch2-mbtn ch2-word-row" data-act="words" hidden></button><button type="button" class="ch2-mbtn ch2-mem-row" data-act="mem" hidden>思い出を見る</button></div>
  <div class="ch2-menu-rows">
    <div class="ch2-mrow"><span>ヒントの早さ</span>${seg('hint', [['soon', 'すぐ'], ['normal', 'ふつう'], ['off', 'なし']])}</div>
    ${menuHooks.extra.map((x) => `<div class="ch2-mrow${x.opts.length < 2 ? ' solo' : ''}" data-extra="${x.key}" hidden><span>${x.name}</span>${seg(x.key, x.opts)}</div>`).join('')}
    <div class="ch2-mrow"><span>音</span>${seg('sound', [['on', 'ON'], ['off', 'OFF']])}</div>
    ${volumeRowsHTML()}
    <div class="ch2-mrow"><span>画面を回す速さ</span>${seg('cam', CAM_SPEEDS.map((v, i) => [String(v), ['ゆっくり', 'ふつう', 'はやい'][i] || String(v)] as [string, string]))}</div>
    <div class="ch2-mrow ch2-view-row" hidden><span></span>${seg('view', [['off', ''], ['on', '']])}</div>
    <div class="ch2-mrow"><span>動きを減らす</span>${seg('rm', [['on', 'ON'], ['off', 'OFF']])}</div>
    <div class="ch2-mrow"><span>きろく</span><button type="button" class="ch2-mbtn" data-act="rec">見る</button></div>
  </div>
  <div class="ch2-menu-rec" hidden><dl class="stats ch2-rec-list"></dl><button type="button" class="ch2-mbtn" data-act="back">もどる</button></div>
  <div class="ch2-menu-rec ch2-menu-mem" hidden><div class="ch2-memos"></div><button type="button" class="ch2-mbtn" data-act="back">もどる</button></div>
  <div class="ch2-menu-rec ch2-menu-words" hidden><p><b></b><span>新しい順</span></p><ol tabindex="0"></ol><button type="button" class="ch2-mbtn" data-act="back">もどる</button></div>
  <p class="ch2-nosave" hidden>この端末では、続きを保存できません</p>
  <button type="button" class="btn ch2-menu-close" data-act="close">つづける</button>
</div>`;
  stage.appendChild(root);
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.className = 'mv-pause';
  pause.setAttribute('aria-label', '一時停止');
  pause.innerHTML = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 3h3v12H4zM11 3h3v12h-3z"/></svg>';
  pause.addEventListener('click', openMenu);
  stage.insertBefore(pause, root);
  dom.root = root;
  dom.rows = root.querySelector('.ch2-menu-rows');
  dom.rec = root.querySelector('.ch2-menu-rec');
  dom.recList = root.querySelector('.ch2-rec-list');
  dom.memRow = root.querySelector('.ch2-mem-row');
  dom.mem = root.querySelector('.ch2-menu-mem');
  dom.memList = root.querySelector('.ch2-memos');
  dom.wordRow = root.querySelector('.ch2-word-row');
  dom.words = root.querySelector('.ch2-menu-words');
  dom.nosave = root.querySelector('.ch2-nosave');
  let downOn: EventTarget | null = null;
  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === root) {
      if (downOn === root) closeMenu(); // a tap outside the panel resumes (not a slider drag that ends there)
      return;
    }
    const b = t.closest('button') as HTMLButtonElement | null;
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'close') return closeMenu();
    if (act === 'rec') return showRecords(true);
    if (act === 'mem') return showMemories();
    if (act === 'words') return showWords();
    if (act === 'back') return showRecords(false);
    if (b.dataset.memory) {
      closeMenu();
      menuHooks.recall(b.dataset.memory);
      return;
    }
    const g = b.closest('.ch2-seg') as HTMLElement | null;
    if (!g || b.dataset.v == null) return;
    applySetting(g.dataset.k || '', b.dataset.v);
  });
  // the pointer and keys stay in the menu while it is open
  root.addEventListener('pointerdown', (e) => {
    downOn = e.target;
    e.stopPropagation();
  });
  bindSliders(root);
  onSoundChange(render);
}

function applySetting(k: string, v: string): void {
  const own = menuHooks.extra.find((x) => x.key === k);
  if (own?.page) return showPage(own.page());
  if (own?.set(v)) return closeMenu();
  if (k === 'hint') SETTINGS.hintSpeed = v as HintSpeed;
  else if (k === 'sound') {
    setSound(v === 'on');
    menuHooks.renderMute();
  } else if (k === 'view') menuHooks.setView(v === 'on');
  else if (k === 'cam') SETTINGS.camSpeed = Number(v) || 1;
  else if (k === 'rm') {
    SETTINGS.reducedMotion = v === 'on';
    document.getElementById('stage')?.classList.toggle('ch2-rm', SETTINGS.reducedMotion);
  }
  render();
  menuHooks.onChange();
}

function render(): void {
  if (!dom.root) return;
  const view = menuHooks.view(), row = dom.root.querySelector<HTMLElement>('.ch2-view-row')!;
  row.hidden = !view;
  if (view) [view.name, view.behind, view.eyes].forEach((t, i) => (row.querySelectorAll('span, button')[i]!.textContent = t));
  const cur: Record<string, string> = {
    view: view?.fp ? 'on' : 'off',
    hint: SETTINGS.hintSpeed,
    sound: audio.muted ? 'off' : 'on',
    cam: String(CAM_SPEEDS.reduce((a, b) => (Math.abs(b - SETTINGS.camSpeed) < Math.abs(a - SETTINGS.camSpeed) ? b : a), CAM_SPEEDS[1] as number)),
    rm: SETTINGS.reducedMotion ? 'on' : 'off',
  };
  for (const x of menuHooks.extra) {
    cur[x.key] = x.now() ?? '';
    const r = dom.root.querySelector<HTMLElement>(`[data-extra="${x.key}"]`);
    if (r) r.hidden = !x.on();
  }
  dom.root.querySelectorAll<HTMLElement>('.ch2-seg').forEach((g) => {
    const want = cur[g.dataset.k || ''];
    g.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const on = b.dataset.v === want;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  });
  if (dom.nosave) dom.nosave.hidden = saveStatus.available;
}

function showRecords(on: boolean): void {
  if (!dom.rows || !dom.rec || !dom.recList) return;
  if (dom.mem) dom.mem.hidden = true;
  if (dom.words) dom.words.hidden = true;
  dom.rows.hidden = on;
  dom.rec.hidden = !on;
  if (on) {
    dom.recList.innerHTML = '';
    for (const r of menuHooks.records()) {
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = r.label;
      dd.textContent = r.done ? fmt(r.secs) : '—';
      dom.recList.append(dt, dd);
    }
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = `${rocketName()}と話した回数`;
    dd.textContent = menuHooks.talks() + '回';
    dom.recList.append(dt, dd);
    (dom.rec.querySelector('button') as HTMLButtonElement | null)?.focus();
  } else (dom.rows.querySelector('button') as HTMLButtonElement | null)?.focus();
}

/** A chapter's own page (MenuRow.page), drawn like きろく. */
function showPage(rows: [string, string][]): void {
  if (!dom.rows || !dom.rec || !dom.recList) return;
  dom.rows.hidden = true;
  dom.rec.hidden = false;
  dom.recList.replaceChildren(...rows.flatMap(([name, text]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = name;
    dd.textContent = text;
    dd.className = 'said';
    return [dt, dd];
  }));
  dom.rec.querySelector('button')?.focus();
}

/** One button for each movie that may be watched again. */
export const memoryButtons = (cls: string): HTMLButtonElement[] =>
  menuHooks.memories().map((m) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.dataset.memory = m.id;
    b.textContent = m.label;
    return b;
  });

function showMemories(): void {
  if (!dom.rows || !dom.mem || !dom.memList) return;
  if (dom.words) dom.words.hidden = true;
  dom.rows.hidden = true;
  if (dom.rec) dom.rec.hidden = true;
  dom.mem.hidden = false;
  dom.memList.replaceChildren(...memoryButtons('ch2-mbtn'));
  dom.memList.querySelector('button')?.focus();
}

/** 「ミラのことば」: what she has said so far, newest first. */
function showWords(): void {
  if (!dom.rows || !dom.words) return;
  dom.rows.hidden = true;
  if (dom.rec) dom.rec.hidden = true;
  if (dom.mem) dom.mem.hidden = true;
  dom.words.hidden = false;
  const list = dom.words.querySelector('ol')!;
  dom.words.querySelector('b')!.textContent = `${rocketName()}のことば`;
  list.replaceChildren(
    ...words().map((w) => {
      const li = document.createElement('li');
      li.textContent = w;
      return li;
    }),
  );
  list.scrollTop = 0;
  list.focus();
}

export const menuOpen = (): boolean => open;

/** Tab while the menu is open: it goes round inside the panel, never to what lies behind. */
export function menuTab(e: KeyboardEvent): void {
  if (!dom.root) return;
  const all = [...dom.root.querySelectorAll<HTMLElement>('button, input, ol[tabindex]')].filter((el) => el.offsetParent !== null);
  const i = all.indexOf(document.activeElement as HTMLElement), next = e.shiftKey ? i - 1 : i + 1;
  if (i >= 0 && next >= 0 && next < all.length) return; // the browser's own step stays inside
  e.preventDefault();
  all[e.shiftKey ? all.length - 1 : 0]?.focus();
}

export function openMenu(): void {
  if (open || !dom.root || !menuHooks.canOpen()) return;
  open = true;
  setPaused('menu', true);
  showRecords(false);
  if (dom.memRow) dom.memRow.hidden = !menuHooks.memories().length || !menuHooks.canRecall();
  if (dom.wordRow) {
    dom.wordRow.hidden = !words().length;
    dom.wordRow.textContent = `${rocketName()}のことば`;
  }
  render();
  dom.root.hidden = false;
  menuHooks.onOpen();
  (dom.root.querySelector('.ch2-seg button.on') as HTMLButtonElement | null)?.focus();
}

export function closeMenu(): void {
  if (!open || !dom.root) return;
  open = false;
  dom.root.hidden = true;
  setPaused('menu', false);
  menuHooks.onClose();
}

export function toggleMenu(): void {
  if (open) closeMenu();
  else openMenu();
}
