// The thin in-world HUD: status box, mission goal (with chapter 2's 「？ ミラに聞く」 button), toasts, hints, cues, the
// action prompt with its hold ring, the action/jump button labels, the compass strip and the clock pill.
import { HOLD, HOLD_CH2, TOAST } from '../config/tuning';
import { azOf } from '../world/layout';
import { inShadow } from '../world/terrain';
import { lunarClock, sunEl, sunState } from '../world/sky';
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { S, reduced, type HoldKind, type Interaction } from '../game/state';
import { touch } from '../input/controls';
import { D } from './dom';

/* ---------- toast ---------- */
export const toastState = { timer: 0 };
export function toast(text: string, kind?: string, ms?: number): void {
  const t = D.toast;
  t.textContent = text;
  t.className = 'toast box' + (kind ? ' ' + kind : '');
  t.hidden = false;
  clearTimeout(toastState.timer);
  toastState.timer = window.setTimeout(() => {
    t.hidden = true;
  }, ms || TOAST.defaultMs);
}

/* ---------- hint, cue ---------- */
export function showHint(h: string): void {
  const el = D.hint;
  if (el.dataset.h !== h) {
    el.innerHTML = h;
    el.dataset.h = h;
  }
  el.hidden = false;
}
export function hideHint(): void {
  D.hint.hidden = true;
  D.hint.dataset.h = '';
}
/** Hide the hint after ms, if it still shows text containing `key` (so a newer hint is left alone). */
export function hideHintLater(key: string, ms: number): void {
  setTimeout(() => {
    if ((D.hint.textContent || '').includes(key)) hideHint();
  }, ms);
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
}
/** The game sets `get` to the current puzzle's goal text. */
export const goalSource = { get: (): Goal => ({ t: '', p: '' }) };
export function renderGoal(): void {
  const g = goalSource.get();
  let p = g.p;
  if (touch.mode) p = p.replace('E を長押し', '「掘る」を長押し').replace('E を長押しすると', '「取付」を長押しすると');
  D.goalT.textContent = g.t;
  D.goalP.textContent = p;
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
export const glowAsk = (): void => glowOnce(D.ask);

/* ---------- action labels (chapter2.md 1, promise 9) ---------- */

/**
 * Verbs of the action button from chapter 2 on. Holds read 「長押しで　拾う」, taps the bare verb (「向ける」), and
 * nothing to do reads 「…」 (chapter 1's own labels 「長押しで取付」「長押しで掘る」「ミラの声」 are unchanged).
 */
export type ActVerb = 'pickup' | 'stand' | 'put' | 'trace' | 'receive' | 'dig' | 'install' | 'aim' | 'nod' | 'wave' | 'talk';
const VERBS: Record<ActVerb, string> = {
  pickup: '拾う',
  stand: '立てる',
  put: '置く',
  trace: 'たどる',
  receive: '受け取る',
  dig: '掘る',
  install: '取り付ける',
  aim: '向ける',
  nod: 'うなずく',
  wave: '手をふる',
  talk: 'ミラの声',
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
export const actionNow = (): ActionLabel | null => (action.cur && action.cur.verb ? action.cur : action.dflt ?? action.cur);
/** Seconds a verb is held for (0 = a tap). */
export const holdSecs = (v: ActVerb): number => HOLD_VERBS[v] ?? 0;
/** The action button's text for a label: 「長押しで　拾う」, 「向ける」 or 「…」. */
export function actText(l: ActionLabel | null): string {
  if (!l || !l.verb) return '…';
  return holdSecs(l.verb) > 0 ? `長押しで　${VERBS[l.verb]}` : VERBS[l.verb];
}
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
export function updatePrompt(inter: Interaction | null, holdKind: HoldKind | null, holdT: number, partName: string): void {
  const pr = D.prompt, ring = D.ring;
  const ov = actionNow();
  if (ov) {
    // chapter 2 on: the interactions say what Bolt can do here (centre bottom: 「長押しで　受け取る」, M1-10)
    if (!ov.verb || S.phase !== 'play') {
      pr.hidden = true;
      return;
    }
    const K = touch.mode ? '' : '<kbd>E</kbd> ';
    const v = ov.verb === 'talk' ? 'ミラの声を聞く' : VERBS[ov.verb], obj = ov.what ? ov.what + 'を' : '';
    const txt = holdSecs(ov.verb) > 0 ? `${K}長押しで　${obj}${v}` : `${K}${obj}${v}`;
    if (D.promptT.dataset.t !== txt) {
      D.promptT.innerHTML = txt;
      D.promptT.dataset.t = txt;
    }
    pr.hidden = false;
    ring.hidden = ov.holdP == null;
    if (ov.holdP != null) ring.style.setProperty('--p', Math.min(100, ov.holdP * 100) + '%');
    return;
  }
  if (inter && S.phase === 'play' && (inter.type !== 'dig' || inter.near || holdKind)) {
    const K = touch.mode ? '' : '<kbd>E</kbd> ';
    let txt: string;
    if (inter.type === 'talk') txt = K + 'ミラの声を聞く';
    else if (inter.type === 'install') txt = `${K}長押し　${partName}を取り付ける`;
    else txt = inter.near ? `${K}長押し　ここを掘る` : `${K}長押し　掘る`;
    if (D.promptT.dataset.t !== txt) {
      D.promptT.innerHTML = txt;
      D.promptT.dataset.t = txt;
    }
    pr.hidden = false;
    ring.hidden = !holdKind;
    if (holdKind) ring.style.setProperty('--p', Math.min(100, (holdT / HOLD[holdKind]) * 100) + '%');
  } else pr.hidden = true;
}

/* ---------- compass ---------- */
interface CItem {
  az: number;
  el: HTMLDivElement;
}
const compassItems: CItem[] = [];
let rkItem: CItem | null = null;
function cItem(az: number, html: string, cls?: string): CItem {
  const d = document.createElement('div');
  d.className = 'c ' + (cls || '');
  d.innerHTML = html;
  D.compass.appendChild(d);
  const it = { az, el: d };
  compassItems.push(it);
  return it;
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
}
export function updateCompass(): void {
  const w = D.compass.clientWidth, facing = (((-cam.yaw * 180) / Math.PI) % 360 + 360) % 360, span = 150;
  if (rkItem) rkItem.az = azOf(-B.pos.x, -B.pos.z);
  compassItems.forEach((it) => {
    const d = ((it.az - facing + 540) % 360) - 180;
    const vis = Math.abs(d) < span / 2;
    it.el.style.display = vis ? '' : 'none';
    if (vis) it.el.style.left = w / 2 + (d / span) * w + 'px';
  });
  if (rkItem) rkItem.el.style.display = Math.hypot(B.pos.x, B.pos.z) < 4 ? 'none' : rkItem.el.style.display;
}

/* ---------- status box and clock pill ---------- */
export function updateHud(): void {
  const sh = inShadow(B.pos.x, B.pos.z), e = sunEl(), tc = e < -2 ? -170 : Math.round(-40 + Math.max(0, e - 7) * 4.2);
  const te = D.temp;
  te.textContent = sh ? '−231°C（永久影）' : (tc < 0 ? '−' : '+') + Math.abs(tc) + '°C';
  te.classList.toggle('freeze', sh);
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
