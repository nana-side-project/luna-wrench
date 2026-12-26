// What Bolt's eyes pick out while he plays: a thin pale circle that settles round something he knows, with one short
// word beside it, for a moment. The look is that of the wake-up scene (ui/robot-view.ts); here the camera stands behind
// him. A system: what there is to see, its words, and when he has no eyes for it come from the content
// (story/sight-things.ts). A circle never lies over Bolt, the panels, the subtitle or the words above his head, there are
// at most two, and it costs no draw call (it is SVG over the picture).
import type * as THREE from 'three';
import '../styles/sight.css';
import { SIGHT } from '../config/tuning';
import { smooth } from '../core/math';
import { B } from '../actors/bolt';
import { G, OP, S, isPaused, reduced } from '../game/state';
import { losHit, losTest } from '../game/los';
import { camera } from '../render/renderer';
import { COLLIDERS } from '../world/props';
import { heightAt } from '../world/terrain';
import { D } from './dom';
import { headWords } from './overhead';
import { circleSize, gapTo, meet, newLook, slideUp, stepLook, wordBox, wordSide, type Box, type Look, type Side } from './sight-rules';
import { boltBox, boltBoxes, project, view } from './view';

/** Something Bolt knows. */
export interface SightThing {
  id: string;
  /** one short word */
  name: () => string;
  /** its middle in the world now, or null while it is not there (or not worth a circle) */
  at: () => THREE.Vector3 | null;
  /** m: the size of the circle */
  r: number;
  /** m from Bolt between which it gets one */
  near: number;
  far: number;
  /** its circle stays as long as at() gives a place (the others leave once they have been read) */
  stays?: boolean;
  /**
   * a direction rather than a thing: the land does not hide it (the ship and the great rocks do: it would frame them), and
   * where Bolt stands before it its circle slides up over his head instead of giving way
   */
  through?: boolean;
  /** he knows where it is: nothing hides it, the ship neither (its circle leads him round her) */
  known?: boolean;
}
/** Filled by the content, the most important first. */
export const sightThings: SightThing[] = [];
export const sightHooks = {
  /** the puzzle gives a sign, or his hands are full: no circle now */
  busy: (): boolean => false,
};

/* ---------- drawing ---------- */
const NS = 'http://www.w3.org/2000/svg', root = document.createElement('div'), svg = document.createElementNS(NS, 'svg');
root.className = 'sight';
root.setAttribute('aria-hidden', 'true');
root.append(svg);
D.stage.insertBefore(root, D.sub);

class Mark {
  t: SightThing | null = null;
  /** 0..1 there; age: s since it came; x, y, r on the screen; a: how visible */
  on = 0;
  age = 0;
  x = 0;
  y = 0;
  r = 0;
  a = 0;
  /** the word: its side, its own 0..1, its size and its box */
  side: Side | 0 = 0;
  word = 0;
  text = '';
  w = 0;
  h = 0;
  box: Box | null = null;
  readonly dark = document.createElementNS(NS, 'circle');
  readonly light = document.createElementNS(NS, 'circle');
  readonly label = document.createElement('b');
  constructor() {
    this.dark.setAttribute('class', 'dk');
    this.light.setAttribute('class', 'lt');
    svg.append(this.dark, this.light);
    root.append(this.label);
    this.show(false);
  }
  show(on: boolean): void {
    this.dark.style.display = this.light.style.display = this.label.style.display = on ? '' : 'none';
  }
}
const marks = Array.from({ length: SIGHT.most }, () => new Mark());

/* ---------- what can be seen ---------- */
interface Track extends Look {
  t: SightThing;
  p: THREE.Vector3 | null;
  /** s it has been hidden, 0..0.4, and whether that counts (a stone passing by does not) */
  out: number;
  blocked: boolean;
  /** where it was on the screen, and how fast it moves there (px/s) */
  x: number;
  y: number;
  vx: number;
  vy: number;
}
const tracks = new Map<string, Track>();
const hit = losHit();
/** Something large stands between: the ship, a great rock, and the land unless `through`. */
function hidden(p: THREE.Vector3, through: boolean): boolean {
  const c = camera.position, dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, l2 = dx * dx + dz * dz || 1;
  for (const q of COLLIDERS) {
    if (q.r < SIGHT.hideR || Math.hypot(p.x - q.x, p.z - q.z) < q.r + 1.2) continue;
    const k = ((q.x - c.x) * dx + (q.z - c.z) * dz) / l2;
    if (k < 0.02 || k > 0.98 || Math.hypot(c.x + dx * k - q.x, c.z + dz * k - q.z) > q.r) continue;
    if (c.y + dy * k < heightAt(q.x, q.z) + (!q.x && !q.z ? 14 : (q.h ?? q.r * 1.25))) return true;
  }
  return !through && !losTest(c.x, c.y, c.z, p.x, p.y + 0.3, p.z, hit).clear;
}

/** all: every panel; few: without the compass, for a circle that stays (the strip is only a thin veil of ticks). */
const boxes = { all: [] as Box[], few: [] as Box[] };
const panels = (t: SightThing): Box[] => (t.stays ? boxes.few : boxes.all);
/** How far it may draw in beside a panel. */
const tight = (t: SightThing): number => (t.stays ? SIGHT.tightStays : SIGHT.tight);
const clock = { boxes: 0, things: 0, calm: 0 };
/** The panels, buttons and words on the screen (the signal of puzzle 2 is an open arc: it covers nothing). */
function readBoxes(): void {
  const o = D.stage.getBoundingClientRect();
  boxes.all = [];
  boxes.few = [];
  for (const e of [D.status, D.goal, D.vol, D.compass, D.photo, D.words, D.clock, D.sigL, D.hint, D.toast, D.sub, D.joy, D.tEye, D.tThrow, D.tJump, D.tAct, D.tWait, D.keys]) {
    const r = e.getBoundingClientRect();
    if (!r.width || getComputedStyle(e).visibility === 'hidden') continue;
    const b = { x0: r.left - o.left - 4, y0: r.top - o.top - 2, x1: r.right - o.left + 4, y1: r.bottom - o.top + 2 };
    boxes.all.push(b);
    if (e !== D.compass) boxes.few.push(b);
  }
}
/** Is the place of the circle's middle free of words and panels? */
const open = (t: SightThing, x: number, y: number, r: number): boolean => !panels(t).some((b) => gapTo(x, y, b) < r * tight(t)) && !(headWords.box && gapTo(x, y, headWords.box) < r);
const toBolt = (x: number, y: number): number => (boltBox.there ? Math.min(...boltBoxes.map((b) => gapTo(x, y, b))) : 1e9);

/** Where the circle of a thing at p stands on the screen, and how large it is; z: m before the camera. */
function placeOf(t: SightThing, p: THREE.Vector3): { x: number; y: number; r: number; z: number } {
  const q = project(p), r = Math.min(circleSize(t.r, q.z, view.pxm, view.h), t.through ? view.h * SIGHT.wayR : 1e9);
  if (!t.through || !boltBox.there || q.z < 1) return { ...q, r };
  return { ...slideUp(q.x, q.y, r, circleSize(0, q.z, view.pxm, view.h), boltBoxes, headWords.box, panels(t)), z: q.z };
}

/** May it be framed? on: it is already, so it is given a little more room before it is let go. */
function framed(t: Track): boolean {
  if (!t.p || t.blocked) return false;
  const q = placeOf(t.t, t.p), { w, h } = view, { r } = q;
  if (q.z < 1) return false;
  const m = t.on ? 10 : t.t.through ? 20 : 34;
  if (q.x < m || q.x > w - m || q.y < m || q.y > h - m || r > h * SIGHT.maxR) return false;
  if (!t.on && !t.t.through) {
    const x = q.x + t.vx * SIGHT.ahead, y = q.y + t.vy * SIGHT.ahead;
    if (x < 20 || x > w - 20 || y < 20 || y > h - 20 || toBolt(x, y) < r + 2) return false;
  }
  return toBolt(q.x, q.y) >= r + (t.on ? 2 : 9) && open(t.t, q.x, q.y, r) && !crosses(t.t, q.x, q.y, r);
}
/** Does the circle of something more important lie there? */
const crosses = (t: SightThing, x: number, y: number, r: number): boolean => marks.some((m) => m.t && m.a > 0.1 && sightThings.indexOf(m.t) < sightThings.indexOf(t) && Math.hypot(m.x - x, m.y - y) < m.r + r + 4);
/** One that has only just come goes early only for Bolt, for words, or when its thing leaves the picture. */
function holds(t: Track): boolean {
  if (!t.p) return false;
  const q = placeOf(t.t, t.p), { r } = q;
  return q.z > 1 && q.x > 0 && q.x < view.w && q.y > 0 && q.y < view.h && toBolt(q.x, q.y) >= r + 2 && open(t.t, q.x, q.y, r);
}
/** How it moves over the screen, smoothed; a jump of the camera is no movement. */
function drift(t: Track, dt: number): void {
  if (!t.p || dt <= 0) return;
  const q = project(t.p), k = Math.min(1, dt * 8), x = t.x, y = t.y;
  t.x = q.z < 1 ? NaN : q.x;
  t.y = q.y;
  if (Number.isNaN(x) || Number.isNaN(t.x) || Math.hypot(q.x - x, q.y - y) > view.w * 0.2) {
    t.vx = t.vy = 0;
    return;
  }
  t.vx += ((q.x - x) / dt - t.vx) * k;
  t.vy += ((q.y - y) / dt - t.vy) * k;
}
function look(dt: number): void {
  for (const t of sightThings) {
    let k = tracks.get(t.id);
    if (!k) tracks.set(t.id, (k = { ...newLook(), t, p: null, out: 0, blocked: false, x: NaN, y: 0, vx: 0, vy: 0 }));
    k.p = t.at();
    if (!k.p) continue;
    const d = Math.hypot(k.p.x - B.pos.x, k.p.z - B.pos.z);
    if (d < t.near || d > t.far) {
      k.p = null;
      continue;
    }
    k.out = !t.known && hidden(k.p, !!t.through) ? Math.min(0.4, k.out + dt) : Math.max(0, k.out - dt);
    k.blocked = k.blocked ? k.out > 0.05 : k.out > 0.3;
  }
}

const away = (): boolean => S.phase !== 'play' || !!OP.cineCam || !!G.holdKind || S.waiting || !!(B.carryMesh && !S.carry) || isPaused() || !D.toast.hidden || sightHooks.busy();

/** Per frame, after updateView() and placeHeadWords(). */
export function stepSight(dt: number): void {
  if (!sightThings.length) return;
  clock.calm = away() ? 0 : clock.calm + dt;
  const still = clock.calm >= SIGHT.calm;
  if (!still && marks.every((m) => !m.t)) return;
  if ((clock.boxes -= dt) < 0) {
    clock.boxes = SIGHT.boxes;
    readBoxes();
  }
  if ((clock.things -= dt) < 0) {
    look(SIGHT.things);
    clock.things = SIGHT.things;
  }
  let n = 0;
  for (const t of tracks.values()) if (t.on) n++;
  for (const { id } of sightThings) {
    const t = tracks.get(id);
    if (!t) continue;
    drift(t, dt);
    const was = t.on;
    stepLook(t, dt, still && framed(t), still && holds(t), n < SIGHT.most, !!t.t.stays);
    n += +t.on - +was;
  }
  for (const m of marks) {
    const on = !!m.t && !!tracks.get(m.t.id)?.on;
    m.on += ((on ? 1 : 0) - m.on) * Math.min(1, dt * (on ? 9 : 11));
    if (!on && m.on < 0.03) m.t = null;
  }
  for (const t of tracks.values()) {
    if (!t.on || marks.some((m) => m.t === t.t)) continue;
    const m = marks.find((q) => !q.t);
    if (m) Object.assign(m, { t: t.t, on: 0, age: 0, word: 0, side: 0, text: '', w: 0, box: null });
  }
  for (const m of marks) {
    follow(m, dt);
    draw(m);
  }
}

/** The circle on its thing, the word where there is room. */
function follow(m: Mark, dt: number): void {
  const p = m.t && tracks.get(m.t.id)!.p, q = m.t && p && placeOf(m.t, p);
  if (!m.t || !q || q.z < 0.5) {
    m.a = 0;
    if (m.t && !tracks.get(m.t.id)!.on) m.t = null;
    return;
  }
  // one that has slid up over his head comes down again gently
  if (m.t.through && m.age && m.y < q.y) q.y = m.y + (q.y - m.y) * Math.min(1, dt * 5);
  m.age += dt;
  const { w, h } = view, { r } = q, k = reduced() ? 1 : smooth(0, SIGHT.settle, m.age), gap = toBolt(q.x, q.y);
  m.x = q.x;
  m.y = q.y;
  // it settles from outside, but never over Bolt; and it draws in a little beside a panel
  const room = Math.max(r * tight(m.t), Math.min(...panels(m.t).map((b) => gapTo(q.x, q.y, b))));
  m.r = Math.min(r * (2.3 - 1.3 * k), Math.max(r, gap - 2), room);
  m.a = m.on * Math.max(0, Math.min(1, (Math.min(q.x, w - q.x, q.y, h - q.y) - 8) / SIGHT.edge)) * smooth(0, 14, gap - r + 6);
  const text = m.t.name();
  if (text !== m.text) {
    m.text = text;
    m.label.textContent = text;
    m.label.style.display = '';
    m.w = m.label.offsetWidth;
    m.h = m.label.offsetHeight;
    m.side = 0;
    m.word = 0;
    m.label.textContent = '';
  }
  const free = (b: Box, pad: number): boolean =>
    b.x0 > 6 && b.x1 < w - 6 && b.y0 > 4 && b.y1 < h - 4 && !(boltBox.there && boltBoxes.some((o) => meet(b, o, pad))) && !boxes.all.some((o) => meet(b, o)) && !(headWords.box && meet(b, headWords.box, 4)) && !marks.some((o) => o !== m && o.t && o.a > 0.1 && (gapTo(o.x, o.y, b) < o.r + 4 || (o.box && meet(b, o.box, 4))));
  const side = wordSide(m.side, free, q.x, q.y, r, m.w, m.h);
  if (side !== m.side) m.word = 0;
  m.side = side;
  m.box = side ? wordBox(side, q.x, q.y, r, m.w, m.h) : null;
  if (side && m.age > 0.3) m.word = Math.min(1, m.word + dt / 0.22);
}
function draw(m: Mark): void {
  if (m.a < 0.02) {
    m.show(false);
    return;
  }
  for (const c of [m.dark, m.light]) {
    c.style.display = '';
    c.style.opacity = m.a.toFixed(2);
    c.setAttribute('cx', m.x.toFixed(1));
    c.setAttribute('cy', m.y.toFixed(1));
    c.setAttribute('r', m.r.toFixed(1));
  }
  const a = m.box ? m.a * m.word : 0, st = m.label.style;
  st.display = a > 0.02 ? '' : 'none';
  if (!m.box || a <= 0.02) return;
  const s = reduced() ? m.text : m.text.slice(0, 1 + Math.floor(Math.max(0, m.age - 0.3) / SIGHT.letter)); // letter by letter
  if (m.label.textContent !== s) m.label.textContent = s;
  st.opacity = a.toFixed(2);
  st.transform = `translate(${m.box.x0.toFixed(1)}px,${m.box.y0.toFixed(1)}px)`;
}

/** What is framed now (tests). */
export const sightMarks = (): { id: string; text: string; a: number; x: number; y: number; r: number; box: Box | null }[] =>
  marks.filter((m) => m.t && m.a > 0.02).map((m) => ({ id: m.t!.id, text: m.box && m.word > 0 ? m.text : '', a: m.a, x: m.x, y: m.y, r: m.r, box: m.box }));
/** Why a thing has no circle (for whoever adds one): is this a moment for circles at all, and what becomes of each. */
export const sightState = (): { away: boolean; calm: number; things: { id: string; there: boolean; blocked: boolean; framed: boolean; shown: number; r: number; bolt: number; panel: number }[] } => ({
  away: away(),
  calm: clock.calm,
  // r: the circle in px; bolt, panel: how far its middle is from him and from the nearest panel
  things: [...tracks.values()].map((t) => {
    const at = t.p ? placeOf(t.t, t.p) : { x: 0, y: 0, r: 0 };
    return { id: t.t.id, there: !!t.p, blocked: t.blocked, framed: framed(t), shown: t.shown, r: at.r, bolt: toBolt(at.x, at.y), panel: Math.min(...panels(t.t).map((b) => gapTo(at.x, at.y, b))) };
  }),
});
/** One thing he has read already is framed once more when it is in view. */
export function lookAgain(id: string): void {
  const t = tracks.get(id);
  if (t) t.shown = 0;
}
/** He forgets what he has seen (a new game). */
export function resetSight(): void {
  tracks.clear();
  clock.calm = 0;
  for (const m of marks) {
    m.t = null;
    m.on = m.a = 0;
    m.show(false);
  }
}
