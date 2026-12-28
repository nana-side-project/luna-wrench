// What Bolt sees with: thin light-blue lines over the picture while the camera is in his eyes. His eyes open as two
// windows (the shape they have from outside), the lens finds its focus, he checks himself, a level line follows his
// real pitch, and one small frame shows what he is looking at. A system: every word comes from the caller
// (story/bolt-sight.ts). Everything is drawn from play time, so it holds with the pause and is the same at any frame rate.
import '../styles/robot-view.css';
import { DPR } from '../core/env';
import { lerp } from '../core/math';
import { V } from '../core/three-helpers';
import { playNow, reduced } from '../game/state';
import { camera } from '../render/renderer';
import { B } from '../actors/bolt';
import { D } from './dom';
import { WAKE, checkRow, eyeRect, labelX, screenRadius, seg, sightRect, sleepEyes, wakeBlur, wakeEyes, type Eyes, type Rect } from './robot-view-timing';

/** Something Bolt looks at. */
export interface SightTarget {
  /** Its middle in the world, asked every frame. */
  at: () => { x: number; y: number; z: number };
  /** Half its width and height (m). The frame is never smaller than 11 px (15 on a big screen). */
  hw: number;
  hh: number;
  /** The word beside the frame. */
  name?: string;
  /** How far it is (m), under the name. */
  metres?: () => number;
  /** Amber: Mira and the rocket only. */
  warm?: boolean;
}
export interface SelfCheck {
  title: string;
  /** One line under the title, before the rows. */
  word: string;
  rows: string[];
  /** The row that hesitates (index), or -1. */
  shy: number;
}

const BLUE = '126,243,255', AMBER = '255,179,92';
const css = getComputedStyle(document.documentElement);
const BODY = css.getPropertyValue('--f-body') || 'sans-serif', MONO = css.getPropertyValue('--f-mono') || 'monospace';

const root = document.createElement('div'), scan = document.createElement('div'), canvas = document.createElement('canvas'), probe = document.createElement('div');
root.className = 'rv';
root.setAttribute('aria-hidden', 'true');
scan.className = 'rv-scan';
probe.className = 'rv-safe';
root.append(scan, canvas, probe);
root.hidden = true;
D.lids.after(root);
const X = canvas.getContext('2d')!;

let W = 0, H = 0, R: Rect = { x: 0, y: 0, w: 0, h: 0, r: 0 };
let dirty = true;
new ResizeObserver(() => (dirty = true)).observe(root.parentElement!);
function fit(): void {
  dirty = false;
  W = D.stage.clientWidth;
  H = D.stage.clientHeight;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  const p = getComputedStyle(probe), n = (s: string): number => parseFloat(s) || 0;
  R = sightRect(W, H, { l: n(p.paddingLeft), r: n(p.paddingRight), t: n(p.paddingTop), b: n(p.paddingBottom) });
}

/* ---------- state ---------- */
type Mode = 'off' | 'wake' | 'sight' | 'sleep' | 'leave';
const st = {
  mode: 'off' as Mode,
  t0: 0,
  dur: 0,
  check: null as SelfCheck | null,
  checkEnd: 0,
  /** the whole sight, for fade() */
  fadeT0: 0,
  fadeDur: 0,
  lens: false,
  jobs: [] as { t: number; fn: () => void }[],
};
const fr = {
  to: null as SightTarget | null,
  t0: 0, // this target since
  on: 0, // 0..1, eased
  x: 0,
  y: 0,
  hw: 0,
  hh: 0,
  fx: 0, // where the hop started
  fy: 0,
  fw: 0,
  fh: 0,
};
/** The level line: how visible, his last pitch, and the glint when he is level. */
const lvl = { on: 0, pitch: 9, still: 0 };
let last = 0;

function begin(mode: Mode, dur = 0): void {
  st.mode = mode;
  st.t0 = last = playNow();
  st.dur = dur;
  st.fadeDur = 0;
  root.hidden = false;
}
function lens(px: number): void {
  if (px > 0.05) {
    if (!st.lens) D.canvas.classList.add('rv-lens');
    st.lens = true;
    // a star spread wide would vanish: an unfocused lens shows it as a soft, brighter disc
    D.canvas.style.filter = `blur(${px.toFixed(1)}px) brightness(${(1 + px * 0.3).toFixed(2)})`;
  } else if (st.lens) {
    st.lens = false;
    D.canvas.style.filter = '';
    D.canvas.classList.remove('rv-lens');
  }
}

export const robotView = {
  /** His eyes open (from black); with a self-check if given. */
  wake(check: SelfCheck | null = null): void {
    robotView.off();
    st.check = check;
    st.checkEnd = 0;
    begin('wake');
    D.stage.classList.add('rv-eyes');
    if (reduced()) {
      // no hunting lens: the picture is sharp from the start
      st.lens = true;
      D.canvas.classList.add('rv-lens');
      D.canvas.style.filter = 'none';
    }
    if (check) void document.fonts?.load(`500 14px ${BODY}`, check.word + check.rows.join('')).catch(() => undefined);
    drawRobotView();
  },
  /** His eyes close, the left one first, and it stays black until wake() or off(). */
  sleep(ms = 2600): void {
    st.jobs.length = 0;
    fr.to = null;
    st.check = null;
    begin('sleep', reduced() ? 300 : ms);
    D.stage.classList.add('rv-eyes');
  },
  /** The sight comes up without opening the eyes (he looks through them already). */
  show(): void {
    robotView.off();
    begin('sight');
  },
  /** Look at something (the frame hops there), or at nothing. */
  frame(to: SightTarget | null): void {
    if (to) {
      Object.assign(fr, { fx: fr.x, fy: fr.y, fw: fr.hw, fh: fr.hh });
      if (!fr.to) fr.on = 0;
      fr.t0 = playNow();
    }
    fr.to = to;
  },
  /** The self-check has been read: it goes. */
  endCheck(): void {
    if (!st.checkEnd) st.checkEnd = playNow();
  },
  /** Do something ms later, in play time; dropped when the sight ends. */
  after(ms: number, fn: () => void): void {
    st.jobs.push({ t: playNow() + (reduced() ? 0 : ms), fn });
  },
  /** The camera leaves his eyes: the edge of the sight draws together into two eyes and goes home to his head. */
  leave(ms: number): void {
    if (st.mode === 'off') return;
    st.jobs.length = 0;
    fr.to = null;
    robotView.endCheck();
    begin('leave', reduced() ? 200 : ms);
    D.stage.classList.remove('rv-eyes');
    D.lids.classList.add('open');
  },
  /** Everything fades where it is. */
  fade(ms = 450): void {
    st.fadeT0 = playNow();
    st.fadeDur = reduced() ? 1 : ms;
  },
  /** Gone at once (skip, end of the scene). */
  off(): void {
    st.mode = 'off';
    st.jobs.length = 0;
    st.check = null;
    fr.to = null;
    fr.on = lvl.on = 0;
    lvl.pitch = 9;
    lens(0);
    D.stage.classList.remove('rv-eyes');
    scan.style.opacity = '0';
    root.hidden = true;
  },
  mode: (): Mode => st.mode,
};

/* ---------- drawing ---------- */
const p3 = V(0, 0, 0), fwd = V(0, 0, 0), right = V(0, 0, 0);
/** World point to screen px, or null behind him. depth in m. */
function project(p: { x: number; y: number; z: number }): { x: number; y: number; d: number } | null {
  p3.set(p.x, p.y, p.z).applyMatrix4(camera.matrixWorldInverse);
  const d = -p3.z;
  if (d < 0.05) return null;
  p3.applyMatrix4(camera.projectionMatrix);
  return { x: (p3.x * 0.5 + 0.5) * W, y: (0.5 - p3.y * 0.5) * H, d };
}

function box(q: Rect): void {
  const r = Math.min(q.r, q.w / 2, q.h / 2), x2 = q.x + q.w, y2 = q.y + q.h;
  X.moveTo(q.x + r, q.y);
  X.arcTo(x2, q.y, x2, y2, r);
  X.arcTo(x2, y2, q.x, y2, r);
  X.arcTo(q.x, y2, q.x, q.y, r);
  X.arcTo(q.x, q.y, x2, q.y, r);
  X.closePath();
}
/** A thin line with a breath of glow, without the cost of a shadow blur. */
function glowStroke(rgb: string, a: number, w = 1.2): void {
  if (a <= 0.004) return;
  X.strokeStyle = `rgba(3,6,14,${a * 0.3})`; // holds the line on sunlit ground
  X.lineWidth = w + 2;
  X.stroke();
  X.strokeStyle = `rgba(${rgb},${a * 0.16})`;
  X.lineWidth = w + 4;
  X.stroke();
  X.strokeStyle = `rgba(${rgb},${a})`;
  X.lineWidth = w;
  X.stroke();
}
function text(s: string, x: number, y: number, rgb: string, a: number, align: CanvasTextAlign = 'left'): void {
  if (a <= 0.004) return;
  X.textAlign = align;
  X.strokeStyle = `rgba(3,6,14,${0.6 * a})`;
  X.lineWidth = 3;
  X.strokeText(s, x, y);
  X.fillStyle = `rgba(${rgb},${a})`;
  X.fillText(s, x, y);
}
/** Four corners of a box; len is the length of their arms. */
function corners(q: Rect, len: number): void {
  const x2 = q.x + q.w, y2 = q.y + q.h, r = Math.min(q.r, len);
  X.beginPath();
  for (const [cx, cy, sx, sy] of [[q.x, q.y, 1, 1], [x2, q.y, -1, 1], [x2, y2, -1, -1], [q.x, y2, 1, -1]] as const) {
    X.moveTo(cx + sx * len, cy);
    X.arcTo(cx, cy, cx, cy + sy * len, r);
    X.lineTo(cx, cy + sy * len);
  }
}

/** The picture seen through his eyes: black round two windows that may have grown into the whole screen. */
function drawEyes(e: Eyes, dark: number): void {
  const eyes = [eyeRect(-1, e.open[0], e.grow, W, H), eyeRect(1, e.open[1], e.grow, W, H)];
  X.fillStyle = `rgba(0,0,0,${dark})`;
  X.fillRect(0, 0, W, H);
  X.beginPath();
  for (const q of eyes) if (q.h > 3) box(q);
  // the rim first; clearing the windows leaves only the outline of both together
  const rim = (1 - seg(e.grow, 0.75, 1)) * seg(Math.max(...e.open), 0.02, 0.1);
  glowStroke(BLUE, rim * 0.95, 2.6);
  X.globalCompositeOperation = 'destination-out';
  X.fillStyle = '#000';
  for (const q of eyes) {
    if (q.h <= 3) continue;
    X.beginPath();
    box(q);
    X.fill();
  }
  X.globalCompositeOperation = 'source-over';
  // the light of a lens that has just come on
  const veil = 0.16 * (1 - seg(e.grow, 0, 0.5)) * (1 - 0.75 * Math.max(...e.open)) * rim;
  if (veil > 0.004) {
    X.beginPath();
    for (const q of eyes) if (q.h > 3) box(q);
    X.fillStyle = `rgba(${BLUE},${veil})`;
    X.fill();
  }
  eyes.forEach((q, i) => {
    const o = e.open[i]!;
    const l = e.line * (1 - seg(o, 0.02, 0.16)) * (1 - e.grow);
    if (l > 0.004) {
      const w = Math.max(3, q.w * e.line), cy = q.y + q.h / 2, cx = q.x + q.w / 2;
      X.beginPath();
      X.moveTo(cx - w / 2, cy);
      X.lineTo(cx + w / 2, cy);
      X.lineCap = 'round';
      X.strokeStyle = `rgba(${BLUE},${0.12 * l})`;
      X.lineWidth = 12;
      X.stroke();
      glowStroke(BLUE, l, 2.4);
      X.lineCap = 'butt';
    }
  });
}

/** One mark of the self-check: a small eye. It opens when the part answers; the hesitant one smiles. */
function mark(x: number, y: number, ok: number, shy: boolean, a: number, t: number): void {
  const w = 5.5, h = 11;
  if (ok < 1) {
    // waiting: a closed eye; the hesitant one tries, half open, and sinks back
    const tryK = shy && !reduced() ? 0.45 * Math.max(0, Math.sin(t / 170)) * (1 - ok) : 0;
    X.beginPath();
    box({ x: x - w / 2, y: y - (1 + tryK * h) / 2, w, h: 1.4 + tryK * h, r: 2.4 });
    X.fillStyle = `rgba(${BLUE},${a * (1 - ok) * 0.6})`;
    X.fill();
  }
  if (ok <= 0) return;
  X.beginPath();
  if (shy) {
    X.lineCap = 'round';
    X.moveTo(x - 5, y + 2.6);
    X.quadraticCurveTo(x, y - 7.4 * ok, x + 5, y + 2.6);
    glowStroke(BLUE, a * ok, 2.2);
    X.lineCap = 'butt';
    return;
  }
  const hh = Math.max(1.4, h * ok);
  box({ x: x - w / 2, y: y - hh / 2, w, h: hh, r: 2.4 });
  X.fillStyle = `rgba(${BLUE},${a * 0.16})`;
  X.save();
  X.fill();
  X.lineWidth = 4;
  X.strokeStyle = X.fillStyle;
  X.stroke();
  X.restore();
  X.fillStyle = `rgba(${BLUE},${a * ok})`;
  X.fill();
}

function drawCheck(c: SelfCheck, t: number, a: number): void {
  const big = H > 560, row = big ? 32 : 25, x = R.x + (big ? 44 : 34), y = R.y + (big ? 48 : 36);
  const head = reduced() ? 1 : seg(t, WAKE.list, WAKE.list + 260);
  X.font = `${big ? 18 : 14}px ${MONO}`;
  X.textBaseline = 'middle';
  // letter by letter, wide apart
  [...c.title].forEach((ch, i) => text(ch, x + i * (big ? 13.5 : 10.5), y, BLUE, 0.9 * a * seg(head, i / 8, i / 8 + 0.2)));
  X.beginPath();
  X.moveTo(x, y + row * 0.55);
  X.lineTo(x + (big ? 108 : 84) * head, y + row * 0.55);
  glowStroke(BLUE, 0.4 * a, 1);
  X.font = `500 ${big ? 18 : 14}px ${BODY}`;
  text(c.word, x, y + row * 1.2, BLUE, 0.95 * a * (reduced() ? 1 : seg(t, WAKE.word, WAKE.word + 240)));
  c.rows.forEach((label, i) => {
    const q = reduced() ? { show: 1, ok: 1, shy: i === c.shy } : checkRow(t, i, c.shy), ry = y + row * (i + 2.2);
    text(label, x + 20 - 6 * (1 - q.show), ry, BLUE, a * q.show * lerp(0.62, 0.95, q.ok));
    mark(x + 5, ry, q.ok, q.shy, a * q.show, t);
  });
}

/** Lines at fixed heights over the real horizon, on both sides of the middle: they pass by as he sits up. */
function drawLevel(dt: number, a: number): void {
  camera.getWorldDirection(fwd);
  const pitch = Math.asin(Math.max(-1, Math.min(1, fwd.y))), moving = lvl.pitch < 9 && Math.abs(pitch - lvl.pitch) > 0.02 * dt;
  lvl.pitch = pitch;
  lvl.still = moving ? 0 : lvl.still + dt;
  const want = !reduced() && lvl.still < 0.7 && st.mode !== 'leave' ? 1 : 0;
  lvl.on += (want - lvl.on) * Math.min(1, dt * (want ? 5 : 3));
  if (lvl.on < 0.01 || a < 0.01) return;
  right.setFromMatrixColumn(camera.matrixWorld, 0);
  const roll = Math.asin(Math.max(-1, Math.min(1, right.y))), fl = Math.hypot(fwd.x, fwd.z) || 1e-3;
  const inner = Math.min(W * 0.13, 150), px = W / 2, py = H / 2;
  // his own level: two short lines that stay
  const met = 1 - seg(Math.abs(pitch), 0.02, 0.12);
  X.beginPath();
  for (const s of [-1, 1]) {
    X.moveTo(px + s * inner * 0.62, py);
    X.lineTo(px + s * inner * 0.86, py);
  }
  glowStroke(BLUE, a * lvl.on * lerp(0.5, 1, met), 1.6);
  for (let deg = 0; deg <= 90; deg += 10) {
    const e = (deg * Math.PI) / 180, c = Math.cos(e) / fl;
    const p = project({ x: camera.position.x + fwd.x * c, y: camera.position.y + Math.sin(e), z: camera.position.z + fwd.z * c });
    if (!p) continue;
    const edge = seg(p.y, H * 0.1, H * 0.26) * (1 - seg(p.y, H * 0.74, H * 0.88));
    if (edge < 0.01) continue;
    const len = deg === 0 ? Math.min(W * 0.2, 230) : deg % 30 === 0 ? 26 : 12;
    X.save();
    X.translate(p.x, p.y);
    X.rotate(-roll);
    X.beginPath();
    for (const s of [-1, 1]) {
      X.moveTo(s * inner, 0);
      X.lineTo(s * (inner + len), 0);
    }
    glowStroke(BLUE, a * lvl.on * edge * (deg === 0 ? 0.85 : 0.5), 1.1);
    X.restore();
  }
}

/** The small frame round what he looks at, with its word. */
function drawFrame(now: number, dt: number, a: number): void {
  const q = fr.to, t = now - fr.t0;
  fr.on += ((q ? 1 : 0) - fr.on) * Math.min(1, dt * 9);
  const p = q && project(q.at());
  const hop = reduced() ? 1 : seg(t, 0, 420), first = fr.fw <= 0;
  if (q && first && (!p || p.x < 0 || p.x > W || p.y < 0 || p.y > H)) {
    // not in sight yet: he finds it when it comes into the picture
    fr.t0 = now;
    fr.on = 0;
    return;
  }
  if (q && p) {
    const k = H / 2 / Math.tan((camera.fov * Math.PI) / 360) / p.d, small = H > 560 ? 15 : 11;
    const hw = Math.max(small, q.hw * k + 7), hh = Math.max(small, q.hh * k + 7);
    const from = first ? { x: p.x, y: p.y, w: hw * 2.4, h: hh * 2.4 } : { x: fr.fx, y: fr.fy, w: fr.fw, h: fr.fh };
    fr.x = lerp(from.x, p.x, hop);
    fr.y = lerp(from.y, p.y, hop);
    fr.hw = lerp(from.w, hw, hop);
    fr.hh = lerp(from.h, hh, hop);
  }
  const vis = a * fr.on * (st.mode === 'sight' ? 0.8 : 1);
  if (vis < 0.01) {
    fr.fw = fr.hw = 0;
    return;
  }
  const rgb = q?.warm ? AMBER : BLUE;
  corners({ x: fr.x - fr.hw, y: fr.y - fr.hh, w: fr.hw * 2, h: fr.hh * 2, r: 3 }, Math.max(5, Math.min(14, fr.hw * 0.5)));
  glowStroke(rgb, vis * 0.95, 1.4);
  if (!q?.name) return;
  const big = H > 560, chars = [...q.name], n = reduced() ? chars.length : Math.max(0, Math.floor((t - 260) / 70)), size = big ? 21 : 16;
  X.textBaseline = 'middle';
  X.font = `500 ${size}px ${BODY}`;
  const step = size * 1.12, l = labelX(fr.x, fr.hw, chars.length * step, R.x + R.w - 8), x0 = l.side > 0 ? l.x : l.x - chars.length * step;
  const y = Math.max(R.y + 24, fr.y - Math.min(fr.hh - size * 0.5, 40));
  chars.slice(0, n).forEach((ch, i) => text(ch, x0 + i * step, y, rgb, vis));
  if (q.metres && t > 200) {
    X.font = `${big ? 17 : 14}px ${MONO}`;
    text(`${Math.round(q.metres())} m`, l.x, y + size * 1.25, rgb, vis * 0.8 * (reduced() ? 1 : seg(t, 200, 500)), l.side > 0 ? 'left' : 'right');
  }
}

/** Leaving: the outline of the sight closes into two eyes that sink to Bolt's head as he comes into the picture, and go out there. */
function drawLeave(k: number): void {
  const g = 1 - seg(k, 0.02, 0.36), home = seg(k, 0.2, 0.66), a = seg(k, 0, 0.04) * (1 - seg(k, 0.55, 0.63)); // out as the top of his head reaches them: later they would sit on the back of it
  if (a < 0.01) return;
  // his head comes up from under the picture: the eyes wait above the skip button until it meets them
  const h = project({ x: B.pos.x, y: B.pos.y + 1.24, z: B.pos.z });
  const hx = h ? h.x : W / 2, hy = h ? Math.min(h.y, H * 0.8) : H * 0.8;
  const sc = lerp(1, h ? Math.min(1, ((H / 2 / Math.tan((camera.fov * Math.PI) / 360) / h.d) * 0.19) / Math.min(H * 0.4, W * 0.24)) : 0.3, home);
  const eyes = [-1, 1].map((s) => {
    const q = eyeRect(s, 1, g, W, H), cx = lerp(W / 2, hx, home), cy = lerp(H / 2, hy, home);
    return { x: cx + (q.x - W / 2) * sc, y: cy + (q.y - H / 2) * sc, w: q.w * sc, h: q.h * sc, r: q.r * sc };
  });
  X.beginPath();
  eyes.forEach(box);
  glowStroke(BLUE, a, lerp(2.4, 1.6, home));
  X.globalCompositeOperation = 'destination-out';
  X.fillStyle = '#000';
  for (const q of eyes) {
    X.beginPath();
    box(q);
    X.fill();
  }
  X.globalCompositeOperation = 'source-over';
  // they fill with light as they become his eyes
  X.beginPath();
  eyes.forEach(box);
  X.fillStyle = `rgba(${BLUE},${a * 0.55 * seg(home, 0.3, 0.8)})`;
  X.fill();
}

/** Black in the rounded corners of the picture only. */
function drawBezel(a: number): void {
  if (a < 0.01) return;
  X.fillStyle = `rgba(0,0,0,${a})`;
  X.beginPath();
  X.rect(0, 0, W, H);
  box({ x: 0, y: 0, w: W, h: H, r: screenRadius(H) });
  X.fill('evenodd');
}

/** Once per frame, after the camera has moved (main.ts). Costs nothing while the sight is off. */
export function drawRobotView(): void {
  const now = playNow(), dt = Math.min(0.25, Math.max(0, now - last) / 1000);
  last = now;
  for (let i = 0; i < st.jobs.length; i++) {
    if (now < st.jobs[i]!.t) continue;
    st.jobs.splice(i--, 1)[0]!.fn();
  }
  if (st.mode === 'off') return;
  if (dirty || !W) fit();
  camera.updateMatrixWorld();
  X.setTransform(DPR, 0, 0, DPR, 0, 0);
  X.clearRect(0, 0, W, H);
  const t = now - st.t0, k = st.dur ? Math.min(1, t / st.dur) : 1, still = reduced();
  const fade = st.fadeDur ? 1 - seg(now - st.fadeT0, 0, st.fadeDur) : 1;
  if (st.fadeDur && fade <= 0) {
    robotView.off();
    return;
  }
  let sight = 1; // corners, scan texture, frame, level line
  if (st.mode === 'wake') {
    if (still) {
      X.fillStyle = `rgba(0,0,0,${1 - seg(t, 0, 300)})`;
      X.fillRect(0, 0, W, H);
      drawBezel(1);
    } else {
      sight = seg(t, WAKE.sight, WAKE.sight + 500);
      lens(wakeBlur(t));
      drawEyes(wakeEyes(t), 1);
    }
  } else if (st.mode === 'sight') sight = still ? 1 : seg(t, 0, 400);
  else if (st.mode === 'sleep') {
    sight = 1 - seg(k, 0, 0.15);
    if (still) {
      X.fillStyle = `rgba(0,0,0,${k})`;
      X.fillRect(0, 0, W, H);
    } else drawEyes(sleepEyes(k), 1);
  } else if (st.mode === 'leave') sight = 1 - seg(k, 0, 0.09);
  sight *= fade;
  const soft = st.mode === 'sight' ? 0 : 1;
  scan.style.opacity = (sight * (soft ? 1 : 0.4)).toFixed(2);
  if (st.mode === 'leave') drawBezel(sight);
  corners(R, lerp(10, 34, sight));
  glowStroke(BLUE, (soft ? 0.6 : 0.4) * sight, 1.3);
  drawLevel(dt, sight * soft);
  if (st.check) {
    const a = st.checkEnd ? 1 - seg(now - st.checkEnd, 0, 500) : 1;
    if (a > 0) drawCheck(st.check, t, a * fade * (st.mode === 'wake' ? 1 : sight));
    else st.check = null;
  }
  drawFrame(now, dt, sight);
  if (st.mode === 'leave') {
    if (!still) drawLeave(k);
    if (k >= 1) robotView.off();
  }
}
