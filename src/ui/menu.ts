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
  /** a setting changed (save soon, re-render what depends on it) */
  onChange: (): void => {},
  /** the menu opened / closed (release held inputs, give focus back) */
  onOpen: (): void => {},
  onClose: (): void => {},
  renderMute: (): void => {},
};

const dom = { root: null as HTMLElement | null, rows: null as HTMLElement | null, rec: null as HTMLElement | null, recList: null as HTMLElement | null, nosave: null as HTMLElement | null };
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
  <div class="ch2-menu-head"><span class="ch2-menu-tag">PAUSE</span><b>一時停止</b></div>
  <div class="ch2-menu-rows">
    <div class="ch2-mrow"><span>ヒントの早さ</span>${seg('hint', [['soon', 'すぐ'], ['normal', 'ふつう'], ['off', 'なし']])}</div>
    <div class="ch2-mrow"><span>音</span>${seg('sound', [['on', 'ON'], ['off', 'OFF']])}</div>
    ${volumeRowsHTML()}
    <div class="ch2-mrow"><span>画面を回す速さ</span>${seg('cam', CAM_SPEEDS.map((v, i) => [String(v), ['ゆっくり', 'ふつう', 'はやい'][i] || String(v)] as [string, string]))}</div>
    <div class="ch2-mrow"><span>動きを減らす</span>${seg('rm', [['on', 'ON'], ['off', 'OFF']])}</div>
    <div class="ch2-mrow"><span>きろく</span><button type="button" class="ch2-mbtn" data-act="rec">見る</button></div>
  </div>
  <div class="ch2-menu-rec" hidden><dl class="stats ch2-rec-list"></dl><button type="button" class="ch2-mbtn" data-act="back">もどる</button></div>
  <p class="ch2-nosave" hidden>この端末では、続きを保存できません</p>
  <button type="button" class="btn ch2-menu-close" data-act="close">つづける</button>
</div>`;
  stage.appendChild(root);
  dom.root = root;
  dom.rows = root.querySelector('.ch2-menu-rows');
  dom.rec = root.querySelector('.ch2-menu-rec');
  dom.recList = root.querySelector('.ch2-rec-list');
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
    if (act === 'back') return showRecords(false);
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
  if (k === 'hint') SETTINGS.hintSpeed = v as HintSpeed;
  else if (k === 'sound') {
    setSound(v === 'on');
    menuHooks.renderMute();
  } else if (k === 'cam') SETTINGS.camSpeed = Number(v) || 1;
  else if (k === 'rm') {
    SETTINGS.reducedMotion = v === 'on';
    document.getElementById('stage')?.classList.toggle('ch2-rm', SETTINGS.reducedMotion);
  }
  render();
  menuHooks.onChange();
}

function render(): void {
  if (!dom.root) return;
  const cur: Record<string, string> = {
    hint: SETTINGS.hintSpeed,
    sound: audio.muted ? 'off' : 'on',
    cam: String(CAM_SPEEDS.reduce((a, b) => (Math.abs(b - SETTINGS.camSpeed) < Math.abs(a - SETTINGS.camSpeed) ? b : a), CAM_SPEEDS[1] as number)),
    rm: SETTINGS.reducedMotion ? 'on' : 'off',
  };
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
    dt.textContent = 'ミラと話した回数';
    dd.textContent = menuHooks.talks() + '回';
    dom.recList.append(dt, dd);
    (dom.rec.querySelector('button') as HTMLButtonElement | null)?.focus();
  } else (dom.rows.querySelector('button') as HTMLButtonElement | null)?.focus();
}

export const menuOpen = (): boolean => open;

/** Tab while the menu is open: it goes round inside the panel, never to what lies behind. */
export function menuTab(e: KeyboardEvent): void {
  if (!dom.root) return;
  const all = [...dom.root.querySelectorAll<HTMLElement>('button, input')].filter((el) => el.offsetParent !== null);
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
