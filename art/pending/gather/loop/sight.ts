// What Bolt's own eyes pick out while he plays: a thin circle that settles round the workbench, a part's place, a ball that lies,
// the ship's mouth, with one word beside it. He does not know everything at sight: 「？」 turns into the word when he is near.
// The look is that of the wake-up scene's sight (src/ui/robot-view.ts). Also the place of the words above his head.
import type * as THREE from 'three';
import { V as V3 } from '../core/three-helpers';
import { smooth } from '../core/math';
import { B } from '../actors/bolt';
import { G, S, reduced } from '../game/state';
import { losTest, losHit } from '../game/los';
import { camera } from '../render/renderer';
import { D } from '../ui/dom';
import { nearText } from '../ui/hud';
import { COLLIDERS } from '../world/props';
import { heightAt } from '../world/terrain';
import { bench, benchAt, benchDist } from './bench';
import { mounds } from './comb';
import { find, isOut, places } from './finds';
import { glancing } from './glance';
import { portFrom } from './ship';
import { L, V, dist, full } from './state';
import { N, PARTS } from './table';
import { hand, lying } from './throw';

interface Thing {
  id: string;
  name: string;
  /** false: he sees something there and does not know what. */
  known: boolean;
  /** Its middle, and how large the circle is (m). */
  p: THREE.Vector3;
  r: number;
  /** Seen, understood, and done with: the circle leaves after a few seconds. */
  brief: boolean;
}
interface Box { x0: number; y0: number; x1: number; y1: number }

/* ---------- drawing: two circles, two words ---------- */
const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
svg.setAttribute('aria-hidden', 'true');
D.sight.append(svg);
class Mark {
  t: Thing | null = null;
  /** 0..1 there; age: s since it began; x, y, r on the screen. */
  on = 0;
  age = 0;
  x = 0;
  y = 0;
  r = 0;
  edge = 1;
  /** The word: which side it stands on, how visible, since when it is known. */
  side = 0;
  word = 0;
  text = '';
  since = 0;
  lx = 0;
  ly = 0;
  readonly dark = document.createElementNS(NS, 'circle');
  readonly light = document.createElementNS(NS, 'circle');
  readonly label = document.createElement('b');
  constructor() {
    this.dark.setAttribute('class', 'dk');
    this.light.setAttribute('class', 'lt');
    svg.append(this.dark, this.light);
    D.sight.append(this.label);
    this.hide();
  }
  hide(): void {
    this.dark.style.display = this.light.style.display = this.label.style.display = 'none';
  }
}
const marks = [new Mark(), new Mark()];
export const sightMarks = (): { id: string; text: string; on: number; word: number; x: number; y: number; r: number }[] => marks.filter((m) => m.t && m.on * m.edge > 0.02).map((m) => ({ id: m.t!.id, text: m.text, on: +(m.on * m.edge).toFixed(2), word: +m.word.toFixed(2), x: Math.round(m.x), y: Math.round(m.y), r: Math.round(m.r) }));

/* ---------- what there is to see ---------- */
const at = { bench: V3(benchAt.x, benchAt.y + 1.2, benchAt.z), pile: V3(benchAt.x, benchAt.y + 0.75, benchAt.z), part: places.map((p) => V3(p.x, heightAt(p.x, p.z) + 0.4, p.z)), port: V3(0, 0, 0), tmp: V3(0, 0, 0) };
const knew = new Set<string>(), away = (p: { x: number; z: number }): number => Math.hypot(p.x - B.pos.x, p.z - B.pos.z);
let ballId = 0;
const ballIds = new WeakMap<object, string>();
/** In the order of what matters most now. */
function things(): Thing[] {
  const list: Thing[] = [], add = (id: string, name: string, p: THREE.Vector3, r: number, o: { near: number; far: number; know?: number; brief?: boolean }): void => {
    const d = away(p), k = o.know ?? Infinity;
    if (d < o.near || d > o.far) return;
    if (d < k) knew.add(id);
    list.push({ id, name, known: o.know === undefined || knew.has(id), p, r, brief: !!o.brief });
  };
  const port = portFrom(B.pos.x, B.pos.z, at.port), load = L.bag + L.hand;
  if (S.carry) add('ship', 'ロケット', port, 1.3, { near: N.reach + 1, far: 999 });
  else {
    for (let i = 0; i < places.length; i++) {
      if (isOut(i)) continue;
      const told = find.i === i && !find.wait;
      // one that Mira has not spoken of stays 「？」, and only shows from near by
      if (told && find.settled) add('part' + i, PARTS[i]!.clue, at.part[i]!, 0.95, { near: 2.6, far: 999, know: 13 });
      else if (!told) add('part' + i, '', at.part[i]!, 0.95, { near: 2.6, far: 17, know: 0 });
    }
    if (!L.hits && !L.benchUp && load >= 12 - 1e-3) add('port', '砂の入れ口', port, 1, { near: N.giveR, far: 60 });
  }
  if (!L.benchUp) {
    if (bench.lit) add('pile', '作業台になりそう', at.pile, 1.25, { near: 3.4, far: 90, know: 11 });
  } else if (bench.lit && !S.carry) add('bench', '作業台', at.bench, 1.5, { near: 3.6, far: 90 });
  if (!S.carry) {
    let lump = -1, ld = 15;
    mounds.forEach((m, i) => { const d = away(m); if (d < ld) (ld = d), (lump = i); });
    if (lump >= 0) add(`lump${mounds[lump]!.x.toFixed(1)},${mounds[lump]!.z.toFixed(1)}`, '鉄のかたまり', mounds[lump]!, 0.7, { near: 1.8, far: 15, know: 7 });
    if (L.benchUp && full() && dist() <= V('throw') + N.hull) add('port', '砂の入れ口', port, 1, { near: N.giveR + 1, far: 90 });
    // of the balls the nearest; the one he sees already is kept unless another is much nearer
    let ball: object | null = null, bp = at.tmp, bd = 45;
    for (const b of lying()) {
      if (b.way !== 'lie' || b.t < 1 || Math.hypot(b.p.x, b.p.z) < N.magnet) continue;
      const id = ballIds.get(b) ?? (ballIds.set(b, 'ball' + ballId++), ballIds.get(b)!), d = away(b.p) - (marks.some((m) => m.t?.id === id) ? 4 : 0);
      if (d < bd) (bd = d), (ball = b), (bp = b.p);
    }
    if (ball) add(ballIds.get(ball)!, '投げた砂', bp, 0.45, { near: N.touch + 0.6, far: 45 });
  }
  // once he knows the bench its circle comes only when something can be made
  if (L.benchUp && !bench.lit && !S.carry && L.opens < 3) add('bench', '作業台', at.bench, 1.5, { near: 3.6, far: 60, brief: true });
  return list;
}

/* ---------- where it is on the screen, and whether he can see it ---------- */
const v = V3(0, 0, 0), hit = losHit();
let W = 1, H = 1, pxm = 1;
/** Screen place of a world point; z: metres before the camera (<= 0 behind it). */
function project(p: THREE.Vector3): { x: number; y: number; z: number } {
  v.copy(p).applyMatrix4(camera.matrixWorldInverse);
  const z = -v.z, k = pxm / Math.max(0.05, z);
  return { x: W / 2 + v.x * k, y: H / 2 - v.y * k, z };
}
/** Something large stands between: the land, the ship, a great rock. */
function hidden(p: THREE.Vector3): boolean {
  const c = camera.position, dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, l2 = dx * dx + dz * dz || 1;
  for (const q of COLLIDERS) {
    if (q.r < 1.2 || Math.hypot(p.x - q.x, p.z - q.z) < q.r + 1.2) continue;
    const k = ((q.x - c.x) * dx + (q.z - c.z) * dz) / l2;
    if (k < 0.02 || k > 0.98 || Math.hypot(c.x + dx * k - q.x, c.z + dz * k - q.z) > q.r) continue;
    const tall = !q.x && !q.z ? 14 : (q.h ?? q.r * 1.25);
    if (c.y + dy * k < heightAt(q.x, q.z) + tall) return true;
  }
  return !losTest(c.x, c.y, c.z, p.x, p.y + 0.3, p.z, hit).clear;
}
const bolt: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };
/** Bolt with what he wears, on the screen. */
function boltBox(): void {
  const s = Math.sin(B.face), c = Math.cos(B.face);
  bolt.x0 = bolt.y0 = 1e9;
  bolt.x1 = bolt.y1 = -1e9;
  for (const [x, z] of [[-0.55, -0.85], [0.55, -0.85], [-0.55, 0.4], [0.55, 0.4]] as const)
    for (const y of [0, S.carry || B.carryMesh ? 2.7 : 1.7]) {
      const q = project(at.tmp.set(B.pos.x + x * c + z * s, B.pos.y + y, B.pos.z - x * s + z * c));
      if (q.z < 0.3) continue;
      bolt.x0 = Math.min(bolt.x0, q.x);
      bolt.x1 = Math.max(bolt.x1, q.x);
      bolt.y0 = Math.min(bolt.y0, q.y);
      bolt.y1 = Math.max(bolt.y1, q.y);
    }
}
/** The HUD's pieces: no word lies over them. Read now and then, not every frame. */
let boxes: Box[] = [], boxT = 0;
function readBoxes(): void {
  const o = D.stage.getBoundingClientRect();
  W = D.stage.clientWidth;
  H = D.stage.clientHeight;
  boxes = [D.status, D.goal, D.mute, D.compass, D.sand, D.hint, D.sub, D.joy, D.tThrow, D.tJump, D.tAct, D.keys].flatMap((e) => {
    const r = e.getBoundingClientRect();
    return r.width && !((e === D.sub || e === D.hint) && getComputedStyle(e).opacity === '0') ? [{ x0: r.left - o.left - 4, y0: r.top - o.top - 2, x1: r.right - o.left + 4, y1: r.bottom - o.top + 2 }] : [];
  });
}
const meet = (a: Box, b: Box, m = 0): boolean => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m;
/** Does the circle touch the box? */
const touches = (x: number, y: number, r: number, b: Box, m: number): boolean => Math.hypot(Math.max(b.x0 - x, x - b.x1, 0), Math.max(b.y0 - y, y - b.y1, 0)) < r + m;

/* ---------- per step ---------- */
const looked = new Map<string, { seen: number; gone: number; /** s framed without a break */ ok: number; /** where it was on the screen, and how fast it moves there (px/s) */ x: number; y: number; vx: number; vy: number; out: number; blocked: boolean }>();
let list: Thing[] = [], listT = 0, calm = 0;
/** Nothing is drawn while his hands or the menu have the eyes. */
const busy = (): boolean => S.phase !== 'play' || hand.down || (hand.out && !hand.fired) || !!G.holdKind || G.benchLook || !!(B.carryMesh && !S.carry) || D.stage.classList.contains('above');
const size = (r: number, z: number): number => Math.max(H > 560 ? 17 : 13, (r * pxm) / Math.max(0.5, z) + 5);
/** May it be framed? kept: it is framed already, so it is given a little more room before it is let go. */
function framed(t: Thing, kept: boolean): boolean {
  const q = project(t.p), s = looked.get(t.id)!;
  if (q.z < 1 || s.blocked) return false;
  const r = size(t.r, q.z), m = kept ? 10 : 34;
  if (q.x < m || q.x > W - m || q.y < m || q.y > H - m || r > H * 0.3) return false;
  // about to run behind Bolt or out of the picture: not worth beginning
  if (!kept) {
    const x = q.x + s.vx * AHEAD, y = q.y + s.vy * AHEAD;
    if (x < 20 || x > W - 20 || y < 20 || y > H - 20 || touches(x, y, r, bolt, 2)) return false;
  }
  return !touches(q.x, q.y, r, bolt, kept ? 2 : 9) && !boxes.some((b) => q.x > b.x0 && q.x < b.x1 && q.y > b.y0 && q.y < b.y1);
}
/** s: in view before a circle comes; s it stays at least. */
const SURE = 0.35, STAY = 0.9, AHEAD = 0.8;
/** How it moves over the screen, smoothed. */
function drift(t: Thing, dt: number): void {
  const q = project(t.p), s = looked.get(t.id)!, k = Math.min(1, dt * 8);
  if (q.z < 1 || dt <= 0) return void (s.x = NaN);
  const x = s.x, y = s.y;
  s.x = q.x;
  s.y = q.y;
  if (Number.isNaN(x)) return void (s.vx = s.vy = 0);
  // a jump of the camera is no movement
  if (Math.hypot(q.x - x, q.y - y) > W * 0.2) return;
  s.vx += ((q.x - x) / dt - s.vx) * k;
  s.vy += ((q.y - y) / dt - s.vy) * k;
}
/** A circle that has only just come: it goes early only for Bolt, or when its thing leaves the picture. */
function holds(t: Thing): boolean {
  const q = project(t.p);
  return q.z > 1 && q.x > 0 && q.x < W && q.y > 0 && q.y < H && !touches(q.x, q.y, size(t.r, q.z), bolt, 2);
}
export function stepSight(dt: number): void {
  pxm = H / 2 / Math.tan((camera.fov * Math.PI) / 360);
  camera.updateMatrixWorld();
  if ((boxT -= dt) < 0) (boxT = 0.6), readBoxes();
  boltBox();
  calm = busy() ? 0 : calm + dt;
  if ((listT -= dt) < 0) {
    listT = 0.12;
    list = things();
    for (const t of list) {
      const s = looked.get(t.id) ?? { seen: 0, gone: 0, ok: 0, x: NaN, y: 0, vx: 0, vy: 0, out: 0, blocked: false };
      looked.set(t.id, s);
      // hidden for a moment behind a stone is not hidden
      s.out = hidden(t.p) ? Math.min(0.4, s.out + 0.12) : Math.max(0, s.out - 0.12);
      s.blocked = s.blocked ? s.out > 0.05 : s.out > 0.3;
    }
    for (const m of marks) {
      const t = m.t && list.find((q) => q.id === m.t!.id);
      if (t) m.t = t;
    }
  }
  /* --- which two --- */
  for (const t of list) drift(t, dt);
  // nothing flashes up: a thing takes a circle only after a moment in full view, and one that has begun stays long enough to be read
  const want: Thing[] = marks.filter((m) => m.t && m.age < STAY && calm > 0 && holds(m.t)).map((m) => m.t!), held = want.map((t) => t.id);
  if (calm > (glancing() ? 0.6 : 0.25))
    for (const t of list) {
      const s = looked.get(t.id)!, shown = marks.some((m) => m.t?.id === t.id), sees = framed(t, shown), kept = held.includes(t.id);
      s.ok = sees ? s.ok + dt : 0;
      const ok = kept || (want.length < 2 && sees && (shown || s.ok > SURE));
      s.gone = ok ? 0 : s.gone + dt;
      if (s.gone > 7) s.seen = 0;
      if (t.brief && s.seen > 4) continue;
      if (ok) s.seen += dt;
      if (ok && !kept) want.push(t);
    }
  for (const m of marks) {
    const i = m.t ? want.findIndex((t) => t.id === m.t!.id) : -1;
    if (i >= 0) want.splice(i, 1);
    m.on += ((i >= 0 ? 1 : 0) - m.on) * Math.min(1, dt * (i >= 0 ? 9 : 11));
    if (i < 0 && m.on < 0.02) m.t = null;
  }
  for (const m of marks) if (!m.t && want.length) Object.assign(m, { t: want.shift()!, on: 0, age: 0, word: 0, side: 0, text: '', since: 0 });
  for (const m of marks) if (m.t) follow(m, dt);
}
/** The circle on its thing, the word where there is room. */
function follow(m: Mark, dt: number): void {
  const t = m.t!, q = project(t.p);
  m.age += dt;
  if (q.z < 0.5) return void (m.on = 0);
  const r = size(t.r, q.z), k = reduced() ? 1 : smooth(0, 0.42, m.age);
  m.x = q.x;
  m.y = q.y;
  // it settles from outside, but never over Bolt
  const gap = Math.hypot(Math.max(bolt.x0 - q.x, q.x - bolt.x1, 0), Math.max(bolt.y0 - q.y, q.y - bolt.y1, 0));
  m.r = Math.min(r * (2.3 - 1.3 * k), Math.max(r, gap - 2));
  m.edge = Math.max(0, Math.min(1, (Math.min(q.x, W - q.x, q.y, H - q.y) - 8) / 30)) * smooth(0, 14, gap - r + 6);
  const text = t.known && t.name ? t.name : '？';
  if (text !== m.text) {
    m.text = text;
    m.since = m.age;
    m.side = 0;
    m.word = 0;
  }
  const big = H > 560 || !D.stage.classList.contains('touchui'), h = big ? 22 : 18, w = text.length * (big ? 17 : 13.9) + 2, g = 7;
  const place = (s: number): Box => {
    const x = s === 1 ? q.x + r + g : s === 2 ? q.x - r - g - w : q.x - w / 2, y = s === 3 ? q.y - r - h - 3 : s === 4 ? q.y + r + 3 : q.y - Math.min(r * 0.55, 26) - h / 2;
    return { x0: x, y0: y, x1: x + w, y1: y + h };
  };
  const good = (s: number, pad: number): boolean => {
    const b = place(s);
    return b.x0 > 6 && b.x1 < W - 6 && b.y0 > 4 && b.y1 < H - 4 && !meet(b, bolt, pad) && !boxes.some((o) => meet(b, o)) && !(nearText() && meet(b, near.box, 4)) && !marks.some((o) => o !== m && o.t && o.on > 0.2 && (touches(o.x, o.y, o.r, b, 3) || (o.side && meet(b, { x0: o.lx, y0: o.ly, x1: o.lx + 90, y1: o.ly + h }, 3))));
  };
  if (!m.side || !good(m.side, 2)) {
    const s = [1, 2, 3, 4].find((i) => good(i, 8)) ?? 0;
    if (s !== m.side) (m.side = s), (m.word = 0);
  }
  if (m.side) {
    const b = place(m.side);
    m.lx = b.x0;
    m.ly = b.y0;
    if (m.age > 0.3) m.word = Math.min(1, m.word + dt / 0.22);
  }
}
export function drawSight(): void {
  for (const m of marks) {
    const a = m.t ? m.on * m.edge : 0;
    if (a < 0.02) {
      m.hide();
      continue;
    }
    for (const c of [m.dark, m.light]) {
      c.style.display = '';
      c.style.opacity = (a * (c === m.dark ? 1 : 0.92)).toFixed(2);
      c.setAttribute('cx', m.x.toFixed(1));
      c.setAttribute('cy', m.y.toFixed(1));
      c.setAttribute('r', m.r.toFixed(1));
    }
    const wa = m.side ? a * m.word : 0;
    m.label.style.display = wa > 0.02 ? '' : 'none';
    if (wa <= 0.02) continue;
    // the word comes letter by letter
    const n = reduced() ? 99 : 1 + Math.floor(Math.max(0, m.age - Math.max(0.3, m.since)) / 0.07), s = m.text.slice(0, n);
    if (m.label.textContent !== s) m.label.textContent = s;
    m.label.style.opacity = wa.toFixed(2);
    m.label.style.transform = `translate(${m.lx.toFixed(1)}px,${m.ly.toFixed(1)}px)`;
  }
  drawNear();
}

/* ---------- the words above his head ---------- */
const near = { y: 0, w: 0, text: '', box: { x0: 0, y0: 0, x1: 0, y1: 0 } as Box };
/** Upper middle of the screen, a little over his head, and never on it: when he hops they rise, and with no room they go. */
function drawNear(): void {
  const t = nearText();
  if (!t) return;
  if (t !== near.text) {
    near.text = t;
    near.w = D.near.offsetWidth;
    near.y = 0;
  }
  const high = D.sub.classList.contains('high') && D.sub.classList.contains('on'), top = high ? 66 + D.sub.offsetHeight : D.hint.hidden ? (H > 560 ? 74 : 62) : (H > 560 ? 96 : 86), rest = Math.max(top, H * 0.235), want = Math.max(top, Math.min(rest, bolt.y0 - 28 - 12)), x = Math.max(120, Math.min(W - 120, (bolt.x0 + bolt.x1) / 2));
  near.y = near.y ? near.y + (want - near.y) * 0.35 : want;
  const y = Math.min(near.y, Math.max(top, want)), mid = Math.abs(x - W / 2) < 60 ? W / 2 : x, room = y + 28 <= bolt.y0 - 2 || Math.abs(mid - (bolt.x0 + bolt.x1) / 2) > near.w / 2 + (bolt.x1 - bolt.x0) / 2;
  D.near.style.opacity = room ? '' : '0';
  D.near.style.transform = `translate(${(mid - near.w / 2).toFixed(1)}px,${y.toFixed(1)}px)`;
  Object.assign(near.box, { x0: mid - near.w / 2, y0: y, x1: mid + near.w / 2, y1: y + 28 });
}
export function resetSight(): void {
  looked.clear();
  knew.clear();
  list = [];
  for (const m of marks) (m.t = null), (m.on = 0);
}
