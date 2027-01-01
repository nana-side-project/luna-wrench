// The thin in-world HUD: status box, mission goal (with chapter 2's 「？ ミラに聞く」 button), toasts, hints, cues, the
// action prompt with its hold ring, the action/jump button labels, the compass strip and the clock pill.
import { HOLD_CH2, TOAST } from '../config/tuning';
import { azOf } from '../world/layout';
import { inShadow } from '../world/terrain';
import { lunarClock, sunEl, sunState } from '../world/sky';
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { camera } from '../render/renderer';
import { V } from '../core/three-helpers';
import { G, OP, S, playNow, reduced, type HoldKind, type Interaction } from '../game/state';
import { place } from '../game/place';
import { rocketName } from '../game/names';
import { touch } from '../input/controls';
import { D } from './dom';
import { readMs } from './line-queue';

/* ---------- toast ---------- */
export const toastState = { timer: 0 };
export function toast(text: string, kind?: string, ms?: number): void {
  const t = D.toast;
  t.textContent = text;
  t.className = 'toast' + (kind ? ' ' + kind : '');
  t.hidden = false;
  clearTimeout(toastState.timer);
  toastState.timer = window.setTimeout(() => {
    t.hidden = true;
  }, ms || TOAST.defaultMs);
}

/* ---------- hint, cue ---------- */
/** jump: it is about jumping, and as long as it stands a soft light lies on 「ジャンプ」 (main.css). */
export function showHint(h: string, jump = false): void {
  const el = D.hint;
  D.stage.classList.toggle('jump-lit', jump);
  if (el.dataset.h !== h) {
    el.innerHTML = h;
    el.dataset.h = h;
  }
  el.hidden = false;
}
export function hideHint(): void {
  D.hint.hidden = true;
  D.hint.dataset.h = '';
  D.stage.classList.remove('jump-lit');
}
/** On a phone there is no room for hint and prompt beside a subtitle: they are out of sight while a line stands (main.css). */
export const hintWaits = (): boolean => getComputedStyle(D.hint).visibility === 'hidden';
const leaving = { h: '', left: 0 };
/**
 * Hide the hint that stands now after ms in sight, or as long as its length needs to be read if that is more. Only the
 * time it can really be seen counts, and a newer hint is left alone.
 */
export function hideHintLater(ms: number): void {
  leaving.h = D.hint.dataset.h || '';
  leaving.left = Math.max(ms, readMs((D.hint.textContent || '').length)) / 1000;
}
/** One stands there that will leave by itself: it is still being read. */
export const hintLeaves = (): boolean => !D.hint.hidden && !!leaving.h && D.hint.dataset.h === leaving.h;
/** Once a frame (not while the game is paused). */
export function stepHint(rdt: number): void {
  if (!leaving.h) return;
  if (D.hint.hidden || D.hint.dataset.h !== leaving.h) leaving.h = '';
  else if (!hintWaits() && (leaving.left -= rdt) <= 0) {
    leaving.h = '';
    hideHint();
  }
}
export function showCue(h: string): void {
  D.cue.innerHTML = h;
  D.cue.hidden = false;
}
export function hideCue(): void {
  D.cue.hidden = true;
}

/* ---------- mission goal ---------- */
export interface Goal {
  t: string;
  p: string;
  /** one more line under it, also where p has no room: the way to the first tool of the workbench */
  lead?: string;
}
/** The game sets `get` to the current puzzle's goal text. */
export const goalSource = { get: (): Goal => ({ t: '', p: '' }) };
export function renderGoal(): void {
  const g = goalSource.get();
  let p = g.p;
  if (touch.mode) p = p.replace('E を押すと', '「取り付ける」を押すと').replace('E を長押し', '「掘る」を長押し');
  D.goal.classList.toggle('bare', !g.t); // nothing to say: no empty box
  D.goalT.textContent = g.t;
  D.goalP.textContent = p;
  D.goalLead.hidden = !g.lead;
  D.goalLead.textContent = g.lead || '';
}

/** One line over the goal for whoever skipped a movie: what it told (null: gone). */
export function goalRecap(text: string | null): void {
  let el = D.goal.querySelector<HTMLElement>('.recap');
  if (!el) {
    if (text === null) return;
    el = document.createElement('p');
    el.className = 'recap';
    D.goalT.before(el);
  }
  el.hidden = text === null;
  if (text !== null) el.textContent = text;
}

/** One soft glow on an element (the goal panel when its owner changes, the ask button on a nudge). */
export function glowOnce(el: HTMLElement): void {
  el.classList.remove('ch2-glow', 'ch2-glow-still');
  void el.offsetWidth;
  const cls = reduced() ? 'ch2-glow-still' : 'ch2-glow';
  el.classList.add(cls);
  window.setTimeout(() => el.classList.remove(cls), 1400);
}
export const glowGoal = (): void => glowOnce(D.goal);

/* ---------- 「？ ミラに聞く」 (chapter 2 on; hidden in chapter 1 and during cinematics) ---------- */
/** shown: set each frame by the game (chapter >= 2, the ask ability, in play, no cinematic, not paused). */
export function showAsk(shown: boolean): void {
  if (D.ask.hidden === shown) D.ask.hidden = !shown;
}
/** In a place where nobody looks at the card, it stands by his thumb instead (and goes back into the card). */
export function askNear(near: boolean): void {
  D.ask.classList.toggle('ch2-near', near);
  const home = near ? document.querySelector('.hud') : document.querySelector('#goal');
  if (home && D.ask.parentElement !== home) home.append(D.ask);
}
export const glowAsk = (): void => glowOnce(D.ask);

/* ---------- action labels (chapter2.md 1, promise 9) ---------- */

/**
 * Verbs of the action button from chapter 2 on. Holds read 「長押しで　拾う」, taps the bare verb (「向ける」), and
 * nothing to do reads 「…」 (chapter 1's own labels 「取り付ける」「長押しで掘る」「ミラの声」 are unchanged).
 */
export type ActVerb = 'pickup' | 'stand' | 'put' | 'trace' | 'receive' | 'dig' | 'install' | 'aim' | 'nod' | 'wave' | 'talk' | 'throw' | 'leave' | 'raise' | 'turn' | 'take' | 'lay' | 'mend' | 'tug' | 'hail';
const VERBS: Record<ActVerb, string> = {
  pickup: '拾う',
  stand: '立てる',
  mend: '直す',
  tug: '引く',
  hail: '手を上げる',
  put: '置く',
  trace: 'たどる',
  receive: '受け取る',
  dig: '掘る',
  install: '取り付ける',
  aim: '向ける',
  nod: 'うなずく',
  wave: '手をふる',
  talk: 'ミラの声',
  throw: '砂を投げる',
  leave: 'はなれる',
  raise: '起こす',
  turn: '回す',
  take: '持つ',
  lay: '置く',
};
const HOLD_VERBS: Partial<Record<ActVerb, number>> = {
  pickup: HOLD_CH2.pickup,
  trace: HOLD_CH2.pickup,
  receive: HOLD_CH2.pickup,
  dig: HOLD_CH2.pickup,
  stand: HOLD_CH2.place,
  put: HOLD_CH2.place,
  install: HOLD_CH2.place,
};
/** What the action button offers now (set by the chapter-2 interactions; null = chapter 1's own labels). */
export interface ActionLabel {
  verb: ActVerb | null; // null: nothing applies here (「…」)
  /** the object, for the prompt (「長押しで　中継器を立てる」) */
  what?: string;
  /** the word itself, from the chapter that offers it */
  say?: string;
  /** only on the button: it can be done anywhere, so no line stands in the picture for it (with keys there is no button: a word of its own, `say`, is written there all the same, or nobody would know of it) */
  quiet?: boolean;
  /** a second thing that can be done here, with the view's button (F) */
  also?: ActVerb | null;
  /** 0..1 progress of a hold in progress (shows the ring) */
  holdP?: number;
}
/**
 * cur: set by the chapter's interactions (null = nothing of theirs applies); dflt: the framework's own offer, set by
 * the game each frame (from chapter 2 on, 「ミラの声」 by the rocket, which asks Mira).
 */
export const action = { cur: null as ActionLabel | null, dflt: null as ActionLabel | null };
/** The framework's 「ミラの声」 label (7.1: by the rocket the action button asks Mira, as in chapter 1). */
export const TALK: ActionLabel = { verb: 'talk' };
/** The label in effect: the chapter's when it offers a verb, else the framework's default, else the chapter's 「…」. */
export const actionNow = (): ActionLabel | null => (action.cur && (action.cur.verb || action.cur.say) ? action.cur : action.dflt ?? action.cur);
/** Seconds a verb is held for (0 = a tap). */
export const holdSecs = (v: ActVerb): number => HOLD_VERBS[v] ?? 0;
/** The action button's text for a label: 「長押しで　拾う」, 「向ける」 or 「…」. */
export function actText(l: ActionLabel | null): string {
  if (l?.say) return l.say;
  if (!l || !l.verb) return '…';
  return holdSecs(l.verb) > 0 ? `長押しで　${VERBS[l.verb]}` : VERBS[l.verb];
}
/** What the view's button is just now: a verb of the chapter in its place, 'none' (nothing: it is away), or null (the view). */
export const secondNow = (): string | null => (action.cur?.also ? VERBS[action.cur.also] : action.cur?.also === null ? 'none' : null);
/** Set (or clear with null) what the action button and the prompt offer. */
export function setAction(l: ActionLabel | null): void {
  action.cur = l;
}

const jump = { base: '' };
/** Relabel the jump button (「スラスター」 in the air, with `pips` charge dots); null goes back to 「ジャンプ」. */
export function setJumpLabel(text: string | null, pips = 0): void {
  if (!jump.base) jump.base = D.tJump.textContent || '';
  const t = text ?? jump.base;
  if (D.tJump.textContent !== t) D.tJump.textContent = t;
  const p = pips > 0 ? '●'.repeat(pips) : '';
  if ((D.tJump.dataset.pips || '') !== p) {
    if (p) D.tJump.dataset.pips = p;
    else delete D.tJump.dataset.pips;
  }
}

/* ---------- action prompt + hold ring ---------- */
/** The words for gathering, which game/gather.ts has from content. */
export const promptText = { dig: (): string => '', give: (): string => '', bench: (_raise: boolean): string => '', teach: (): boolean => false,
  /** something is being shown just now: words that only offer to dig wait for it */
  waits: (): boolean => false };
/** What Bolt can do here is only to listen to her. */
export const talkPrompt = (): boolean => {
  const ov = actionNow();
  return ov ? ov.verb === 'talk' : G.inter?.type === 'talk';
};
export function updatePrompt(inter: Interaction | null, holdKind: HoldKind | null, holdP: number, partName: string): void {
  const pr = D.prompt, ring = D.ring;
  const ov = actionNow();
  // while a line is on the screen she cannot be asked again: the subtitle has the place of 「…の声を聞く」
  if (talkPrompt() && D.stage.classList.contains('sub-on')) {
    pr.hidden = true;
    return;
  }
  if (ov) {
    // chapter 2 on: the interactions say what Bolt can do here (centre bottom: 「長押しで　受け取る」, M1-10)
    if (!(ov.verb || ov.say) || (ov.quiet && (touch.mode || !ov.say)) || S.phase !== 'play') {
      pr.hidden = true;
      return;
    }
    const K = touch.mode ? '' : '<kbd>E</kbd> ';
    const v = ov.say ?? (ov.verb === 'talk' ? 'ミラの声を聞く' : VERBS[ov.verb!]), obj = ov.what ? ov.what + 'を' : '';
    const txt = (ov.verb && !ov.say && holdSecs(ov.verb) > 0 ? `${K}長押しで　${obj}${v}` : `${K}${obj}${v}`) + (ov.also && K ? `　<kbd>F</kbd> ${VERBS[ov.also]}` : '');
    if (D.promptT.dataset.t !== txt) {
      D.promptT.innerHTML = txt;
      D.promptT.dataset.t = txt;
    }
    pr.hidden = false;
    ring.hidden = ov.holdP == null;
    if (ov.holdP != null) ring.style.setProperty('--p', Math.min(100, ov.holdP * 100) + '%');
    return;
  }
  if (inter && S.phase === 'play' && (holdKind || inter.type !== 'dig' || !promptText.waits()) && (inter.type !== 'dig' || inter.here || holdKind || (inter.iron && promptText.teach()))) {
    const K = touch.mode ? '' : '<kbd>E</kbd> ';
    let txt: string;
    if (inter.type === 'talk') txt = `${K}${rocketName()}の声を聞く`;
    else if (inter.type === 'bench') txt = `${K}${promptText.bench(!!inter.raise)}`;
    else if (inter.type === 'give') txt = `${K}長押し　${promptText.give()}`;
    else if (inter.type === 'install') txt = `${K}${partName}を取り付ける`;
    else txt = `${K}長押し　${inter.here ? 'ここを掘る' : inter.iron ? promptText.dig() : '掘る'}`;
    if (D.promptT.dataset.t !== txt) {
      D.promptT.innerHTML = txt;
      D.promptT.dataset.t = txt;
    }
    pr.hidden = false;
    ring.hidden = !holdKind;
    if (holdKind) ring.style.setProperty('--p', Math.min(100, holdP * 100) + '%');
  } else if (!pr.hidden) pr.hidden = true;
}

/* ---------- compass ---------- */
interface CItem {
  az: number;
  el: HTMLDivElement;
  /** its small label */
  sub: HTMLElement | null;
}
const compassItems: CItem[] = [];
let rkItem: CItem | null = null, stripBare = false;
function cItem(az: number, html: string, cls?: string): CItem {
  const d = document.createElement('div');
  d.className = 'c ' + (cls || '');
  d.innerHTML = html;
  D.compass.appendChild(d);
  const it = { az, el: d, sub: d.querySelector<HTMLElement>('.sub') };
  compassItems.push(it);
  return it;
}
/** The strip fades out before the goal panel: through that thin shade its letters would mix with the panel's (main.css, --cut: px of its right end that are not shown, --fade: over how much it goes). */
function endStrip(): void {
  const c = D.compass.getBoundingClientRect(), g = D.goal.getBoundingClientRect();
  const cut = g.width && !D.goal.classList.contains('bare') && g.top < c.bottom && g.bottom > c.top ? Math.max(0, Math.round(c.right - g.left)) : 0;
  D.compass.style.setProperty('--cut', cut + 'px');
  D.compass.style.setProperty('--fade', cut ? '18px' : ''); // cut short it ends more quickly, and keeps what it can
  panel.at = cut ? c.width - cut : Infinity;
  rk.w = 0; // where the lit mark may stand is measured anew
}
/** Where on the strip the goal panel begins (px), Infinity: beside it. gap: px that stay free before it; fade: over so many a word goes before that. */
const panel = { at: Infinity, gap: 8, fade: 22 };
const widths = new WeakMap<HTMLElement, { text: string; w: number }>();
/** How far a word of the strip really reaches to the right of its place, its small label too; measured when its text is a new one. */
function reachOf(el: HTMLElement): number {
  let m = widths.get(el);
  const text = el.textContent || '';
  if (!m || m.text !== text || !m.w) {
    const r = el.getBoundingClientRect(), right = Math.max(r.right, ...[...el.children].map((e) => e.getBoundingClientRect().right));
    widths.set(el, (m = { text, w: right - (r.left + r.right) / 2 }));
  }
  return m.w;
}
/** Before the panel a word goes as a whole: never half of one is left. Last of all in a frame, when everything has its place and its own light. */
function clearOfPanel(el: HTMLElement): void {
  if (el.style.display === 'none' || panel.at === Infinity) return;
  const k = Math.max(0, Math.min(1, (panel.at - panel.gap - parseFloat(el.style.left) - reachOf(el)) / panel.fade));
  if (k < 1) el.style.opacity = ((el.style.opacity === '' ? 1 : parseFloat(el.style.opacity)) * k).toFixed(2);
}
export function initCompass(): void {
  for (let a = 0; a < 360; a += 15) {
    if (a % 90 === 0) continue;
    cItem(a, '<span class="tick"></span>');
  }
  cItem(0, '<span class="cd">北</span>');
  cItem(90, '<span class="cd">東</span><span class="sub sun">日の出</span>');
  cItem(180, '<span class="cd">南</span>');
  cItem(270, '<span class="cd">西</span><span class="sub sun">日の入り</span>');
  cItem(15, '<span class="sub earth">● 地球</span>', 'lo');
  rkItem = cItem(0, '<span class="rk">▲ロケット</span>', 'lo');
  if (typeof ResizeObserver === 'undefined') return;
  const ro = new ResizeObserver(endStrip);
  for (const el of [D.goal, D.compass, D.stage]) ro.observe(el);
}
/** Pixels between a clamped mark and the end of the strip: the strip's ends fade out over 14 % of it. */
const EDGE = 62;
/** The way to the ship is wanted for another reason than her voice: its mark is lit then too (game/gather.ts: the first iron is to be brought). */
export const shipMark = { home: (): boolean => false };
/** 0..1: the rocket's mark is lit; w: how wide the strip was when it was measured; clock: when it was last stepped; looked: when it was measured for a way mark; lo, hi: where it may stand. */
const rk = { lit: 0, w: 0, clock: 0, looked: -1e4, side: 0, x: 0, lo: EDGE, hi: 0 };
/** Where the lit mark may stand: inside the strip's fading ends, and clear of the panels that cover the strip on a phone. */
function measureMark(w: number): void {
  const c = D.compass.getBoundingClientRect(), half = 42, own = rkItem ? reachOf(rkItem.el) : half;
  const beside = (el: HTMLElement): DOMRect | null => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.top < c.bottom && r.bottom > c.bottom - 14 ? r : null;
  };
  rk.lo = Math.max(EDGE, (beside(D.status)?.right ?? -1e3) - c.left + half);
  rk.hi = Math.min(w - EDGE, panel.at - panel.gap - panel.fade - Math.max(own, half));
}
/** While Mira's line is on the screen, or he has something to bring her, the rocket's mark glows, and stands at the nearer end of the strip if the ship is out of view. */
function lightRocketMark(it: CItem, w: number, d: number, vis: boolean): void {
  const now = playNow(), dt = Math.min(0.25, (now - rk.clock) / 1000), on = D.sub.dataset.who === 'mira' || shipMark.home();
  rk.clock = now;
  if ((on || rk.lit > 0) && (rk.lit === 0 || rk.w !== w)) measureMark((rk.w = w));
  rk.lit = Math.max(0, Math.min(1, rk.lit + (on ? dt / 0.15 : -dt / 0.6)));
  const st = it.el.style, near = Math.hypot(B.pos.x, B.pos.z) < 4, x = w / 2 + (d / 150) * w, in2 = Math.max(rk.lo, Math.min(rk.hi, x));
  const side = near || (rk.lit === 0) || vis ? 0 : d < 0 ? -1 : 1;
  st.display = near || (!vis && rk.lit === 0) ? 'none' : '';
  rk.x = vis ? x + (in2 - x) * rk.lit : in2;
  st.left = rk.x + 'px';
  st.opacity = vis ? '' : rk.lit.toFixed(2);
  st.setProperty('--lit', rk.lit.toFixed(2));
  if (side !== rk.side) {
    rk.side = side;
    it.el.innerHTML = `<span class="rk">${side < 0 ? '◀ ' : ''}▲ロケット${side > 0 ? ' ▶' : ''}</span>`;
  }
}
/** Another place he is on his way to. name: '' for a mere dot; clamps: it stands at the nearer end of the strip while the place is out of view. */
export interface WayMark {
  name: () => string;
  at: () => { x: number; z: number } | null;
  clamps: boolean;
}
/** Filled by the content (story/sight-things.ts). */
export const wayMarks: WayMark[] = [];
const ways = new Map<WayMark, { el: HTMLDivElement; side: number }>();
/** They stand in the strip like the ship's mark. Where the two meet, the ship's is seen only while it is lit. */
function drawWays(w: number, facing: number): void {
  for (const t of wayMarks) {
    const p = t.at();
    let m = ways.get(t);
    if (!m && !p) continue;
    if (!m) {
      const el = document.createElement('div'), name = t.name();
      el.className = name ? 'c lo way' : 'c way dot';
      el.innerHTML = `<span>${name || '●'}</span>`;
      D.compass.appendChild(el);
      ways.set(t, (m = { el, side: 0 }));
    }
    const d = p ? ((azOf(p.x - B.pos.x, p.z - B.pos.z) - facing + 540) % 360) - 180 : 0, vis = Math.abs(d) < 75, st = m.el.style;
    st.display = p && (vis || t.clamps) ? '' : 'none';
    if (!p || (!vis && !t.clamps)) continue;
    if (rk.w !== w || rk.clock - rk.looked > 500) {
      measureMark((rk.w = w)); // the goal's panel grows and shrinks with its line
      rk.looked = rk.clock;
    }
    const at = w / 2 + (d / 150) * w, x = t.clamps ? Math.max(rk.lo, Math.min(rk.hi, vis ? at : d < 0 ? -1e4 : 1e4)) : at, side = !t.clamps || Math.abs(at - x) < 1 ? 0 : d < 0 ? -1 : 1;
    st.left = x + 'px';
    if (side !== m.side) {
      m.side = side;
      m.el.innerHTML = `<span>${side < 0 ? '◀ ' : ''}${t.name()}${side > 0 ? ' ▶' : ''}</span>`;
    }
    const meets = t.clamps && rkItem && rkItem.el.style.display !== 'none' && Math.abs(x - rk.x) < 60, ship = place.now ? 0 : rk.lit; // away from the plain what he is on his way to goes before the ship
    st.opacity = meets ? (1 - ship).toFixed(2) : '';
    if (meets) rkItem!.el.style.opacity = ship.toFixed(2);
    // the small names of the sky step back for it
    if (t.clamps) for (const it of compassItems) if (it.sub && it !== rkItem && Math.abs(parseFloat(it.el.style.left) - x) < 56) it.sub.style.opacity = '0';
  }
}
const look = V(0, 0, 0);
export function updateCompass(): void {
  // in a scripted shot, and on the way back from it, the strip shows where the picture looks, not where Bolt's camera will
  const shot = OP.cineCam || OP.release ? camera.getWorldDirection(look) : null, az = shot ? azOf(shot.x, shot.z) : (-cam.yaw * 180) / Math.PI;
  const w = D.compass.clientWidth, facing = ((az % 360) + 360) % 360, span = 150;
  if (rkItem) rkItem.az = azOf(-B.pos.x, -B.pos.z);
  // in a place with a ground of its own it tells directions and nothing else
  const bare = !!place.now?.ground;
  if (bare !== stripBare) for (const it of compassItems) if (it.sub) it.sub.style.visibility = bare ? 'hidden' : '';
  stripBare = bare;
  compassItems.forEach((it) => {
    const d = ((it.az - facing + 540) % 360) - 180;
    const vis = Math.abs(d) < span / 2 && !(bare && it === rkItem);
    it.el.style.display = vis ? '' : 'none';
    if (vis) it.el.style.left = w / 2 + (d / span) * w + 'px';
    if (it !== rkItem && it.el.style.opacity) it.el.style.opacity = '';
  });
  if (rkItem && !bare) {
    const d = ((rkItem.az - facing + 540) % 360) - 180;
    lightRocketMark(rkItem, w, d, Math.abs(d) < span / 2);
    // a small label under the mark gives way to it
    for (const it of compassItems) {
      if (it === rkItem || !it.sub) continue;
      const o = rkItem.el.style.display !== 'none' && Math.abs(parseFloat(it.el.style.left) - rk.x) < 64 ? '0' : '';
      if (it.sub.style.opacity !== o) it.sub.style.opacity = o;
    }
    drawWays(w, facing);
    for (const m of ways.values()) clearOfPanel(m.el);
  }
  for (const it of compassItems) clearOfPanel(it.el);
}

/* ---------- status box and clock pill ---------- */
export function updateHud(): void {
  const sh = inShadow(B.pos.x, B.pos.z), e = sunEl(), tc = e < -2 ? -170 : Math.round(-40 + Math.max(0, e - 7) * 4.2);
  const te = D.temp, here = place.now?.cold?.(B.pos.x, B.pos.z);
  te.textContent = here != null ? '−' + -here + '°C' + (here < -200 ? '（永久影）' : '') : sh ? '−231°C（永久影）' : (tc < 0 ? '−' : '+') + Math.abs(tc) + '°C';
  te.classList.toggle('freeze', here != null ? here < -200 : sh);
  if (S.p === 3) {
    const ct = lunarClock(sunState.tau);
    if (D.clockT.textContent !== ct) D.clockT.textContent = ct;
  } else if (S.p === 4) {
    const ct = sh ? '−231°C 永久影' : (tc < 0 ? '−' : '+') + Math.abs(tc) + '°C';
    if (D.clockT.textContent !== ct) {
      D.clockT.textContent = ct;
      D.clockT.classList.toggle('chill', sh);
    }
  }
  D.toRk.textContent = Math.round(Math.hypot(B.pos.x, B.pos.z)) + ' m';
}

/** Puzzle 3's "wait" controls (touch button, key help line) and the clock pill. */
export function showWaitUI(on: boolean): void {
  D.tWait.hidden = !on;
  D.kWait.hidden = !on;
  D.clock.hidden = !on && S.p !== 3;
}
