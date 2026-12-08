// The widget slot (chapter2.md 1 promise 1, 3.8, 9 #15): exactly one puzzle widget under the compass (where chapter
// 1's signal arc and clock sit), with a small owner icon at its left. The owner is the puzzle the player is working
// on: the checklist row tapped last (for 60 s or until solved), else the nearest anchor, switching only when
// another anchor is 8 m nearer and at least 5 s after the last switch. Only the owner's sound feedback plays
// (isOwner); the goal panel follows the owner (widgetHooks.onOwnerChange). The DOM is built in initWidget(), so the
// owner rule (pickOwner) can be unit-tested without a document.
import { WIDGET_OWNER } from '../config/tuning';
import type { Vec3Like, WidgetSpec } from '../game/puzzle';

export interface WidgetCandidate {
  key: string;
  widget?: WidgetSpec;
  anchor?(): Vec3Like | null;
}
export interface OwnerState {
  key: string | null;
  /** seconds when the owner last changed */
  since: number;
  /** the checklist row tapped last, and when */
  tapKey: string | null;
  tapT: number;
}

/** The current owner (seconds on the caller's clock). */
export const owner: OwnerState = { key: null, since: -1e9, tapKey: null, tapT: -1e9 };

/**
 * The owner rule (pure). cands: the active puzzles (in authored order). Returns the key that should own the slot.
 */
export function pickOwner(st: OwnerState, cands: readonly WidgetCandidate[], bx: number, bz: number, now: number): string | null {
  if (!cands.length) return null;
  let tapOk = false, curIn = false;
  for (const c of cands) {
    if (c.key === st.tapKey) tapOk = true;
    if (c.key === st.key) curIn = true;
  }
  if (st.tapKey && tapOk && now - st.tapT < WIDGET_OWNER.tapHold) return st.tapKey;
  let best: string | null = null, bd = Infinity, curD = Infinity;
  for (const c of cands) {
    const a = c.anchor ? c.anchor() : null;
    if (!a) continue;
    const d = Math.hypot(a.x - bx, a.z - bz);
    if (d < bd) {
      bd = d;
      best = c.key;
    }
    if (c.key === st.key) curD = d;
  }
  if (best == null) return curIn ? st.key : cands[0].key;
  if (!curIn || curD === Infinity) return best;
  if (best !== st.key && curD - bd >= WIDGET_OWNER.hysteresis && now - st.since >= WIDGET_OWNER.minSwitch) return best;
  return st.key;
}

/** onOwnerChange: the goal panel follows (and glows once); onPlaced: the slot moved or resized. The game wires them. */
export const widgetHooks = {
  onOwnerChange: (key: string | null): void => {
    void key;
  },
  onPlaced: (): void => {},
};

interface Mounted {
  el: HTMLElement;
  spec: WidgetSpec;
}
const dom = { root: null as HTMLElement | null, icon: null as HTMLElement | null, body: null as HTMLElement | null };
const mounted = new Map<string, Mounted>();
let shownKey: string | null = null;
let shownWant: string | null | undefined;

/** Build the slot (once, after the HUD exists). */
export function initWidget(): void {
  if (dom.root) return;
  const hud = document.querySelector('.hud');
  if (!hud) return;
  const root = document.createElement('div');
  root.className = 'ch2-widget';
  root.hidden = true;
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = '<span class="ch2-widget-icon"></span><div class="ch2-widget-body"></div>';
  hud.appendChild(root);
  dom.root = root;
  dom.icon = root.querySelector('.ch2-widget-icon');
  dom.body = root.querySelector('.ch2-widget-body');
  // place it again when it, the goal panel (its text, the ask button) or the status box change size, or on resize
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => layoutWidget());
    ro.observe(root);
    for (const sel of ['#goal', '#status']) {
      const el = document.querySelector(sel);
      if (el) ro.observe(el);
    }
  }
  window.addEventListener('resize', () => layoutWidget());
}

const GAP = 8;
const shownRect = (sel: string): DOMRect | null => {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el || el.hidden || el.closest('[hidden]')) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
};
const hits = (x: number, y: number, w: number, h: number, o: DOMRect | null): boolean => !!o && x < o.right && o.left < x + w && y < o.bottom && o.top < y + h;

/**
 * Keep the slot where 1 puts it (top centre, under the compass) unless that would cover the status box or the goal
 * panel (with its ask button): on narrow screens it then drops to just below them, still centred, and moves right
 * of the left cards (photo, checklist, tab) if they are there. Runs on changes only (ResizeObserver, resize, show,
 * left-card layout), never per frame.
 */
export function layoutWidget(): void {
  const root = dom.root, hud = root?.offsetParent;
  if (!root || root.hidden || !hud) return;
  root.style.top = root.style.left = root.style.transform = '';
  const r = root.getBoundingClientRect(), base = hud.getBoundingClientRect();
  const w = r.width, h = r.height;
  let x = r.left, y = r.top;
  const status = shownRect('#status'), goal = shownRect('#goal');
  if (hits(x, y, w, h, status) || hits(x, y, w, h, goal)) {
    y = Math.max(status ? status.bottom : 0, goal ? goal.bottom : 0) + GAP;
    let right = 0;
    for (const sel of ['#photo', '.ch2-check', '.ch2-tab']) {
      const o = shownRect(sel);
      if (hits(x, y, w, h, o)) right = Math.max(right, o!.right + GAP);
    }
    if (right > 0) x = Math.min(right, base.right - 16 - w);
    root.style.left = Math.round(x - base.left) + 'px';
    root.style.top = Math.round(y - base.top) + 'px';
    root.style.transform = 'none';
  }
  widgetHooks.onPlaced();
}

function show(key: string | null, cands: readonly WidgetCandidate[]): void {
  if (!dom.root || !dom.body || !dom.icon) return;
  let spec: WidgetSpec | undefined;
  for (const c of cands) if (c.key === key) spec = c.widget;
  for (const [k, m] of mounted) m.el.hidden = k !== key;
  if (key && spec) {
    let m = mounted.get(key);
    if (!m || m.spec !== spec) {
      if (m) m.el.remove();
      const el = document.createElement('div');
      el.className = 'ch2-widget-pane';
      dom.body.appendChild(el);
      spec.mount(el);
      m = { el, spec };
      mounted.set(key, m);
    }
    m.el.hidden = false;
    dom.icon.innerHTML = spec.icon;
    dom.root.hidden = false;
    layoutWidget();
  } else if (!dom.root.hidden) {
    dom.root.hidden = true;
    widgetHooks.onPlaced();
  }
  shownKey = key && spec ? key : null;
}

/**
 * Per frame: pick the owner among `cands` (Bolt at bx,bz; `now` in seconds), show its widget while `visible`, and
 * update it. Allocation-free in the steady state.
 */
export function updateWidget(rdt: number, cands: readonly WidgetCandidate[], bx: number, bz: number, now: number, visible: boolean): void {
  const k = pickOwner(owner, cands, bx, bz, now);
  if (owner.tapKey && (k !== owner.tapKey || now - owner.tapT >= WIDGET_OWNER.tapHold)) owner.tapKey = null;
  if (k !== owner.key) {
    owner.key = k;
    owner.since = now;
    widgetHooks.onOwnerChange(k);
  }
  const want = visible ? k : null;
  if (want !== shownWant) {
    shownWant = want;
    show(want, cands);
  }
  if (shownKey) mounted.get(shownKey)?.spec.update?.(rdt);
}

/** A checklist row was tapped: that puzzle owns the slot for 60 s (or until it is solved). */
export function tapOwner(key: string, now: number): void {
  owner.tapKey = key;
  owner.tapT = now;
}

export const widgetOwner = (): string | null => owner.key;
/** Only the owner's sound feedback plays (event sounds always do). With no owner, everyone may sound. */
export const isOwner = (key: string): boolean => owner.key === null || owner.key === key;

/** Empty the slot (a chapter ends, a new game). */
export function resetWidget(): void {
  Object.assign(owner, { key: null, since: -1e9, tapKey: null, tapT: -1e9 });
  for (const m of mounted.values()) m.el.remove();
  mounted.clear();
  shownKey = null;
  shownWant = undefined;
  if (dom.root) dom.root.hidden = true;
}
