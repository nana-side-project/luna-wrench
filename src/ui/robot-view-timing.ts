// The numbers and shapes of Bolt's sight (ui/robot-view.ts), without a page or a picture: what his eyes, the focus
// and the self-check do at a given moment, and where the lines may go. Pure, so tests can walk through it.
import { lerp } from '../core/math';

/** Beats of waking up, in ms from 「目を開ける」 (story/opening.ts: he sits up at about 5000). */
export const WAKE = {
  lines: [60, 460], // two closed eyes: points that widen into lines
  slit: [460, 900], // the first, sleepy look
  doze: [940, 1180], // the lids sink again
  open: [1330, 1720], // open for good: two windows on the stars
  grow: [2000, 2900], // the windows grow into one view
  focus: [1330, 2000, 2650, 3300], // the lens hunts: blurred, nearly, too far, sharp
  sight: 2850, // corners, scan texture
  list: 2700, // the self-check begins
  word: 2820, // the one line under his name
  row: 420, // one line after the other
  think: 480, // what a line needs to pass
  shy: 1400, // what the hesitant one needs
} as const;
/** Largest blur (px), and where the lens turns back. */
export const BLUR = { asleep: 8, near: 1.2, over: 3 } as const;
/** Bolt's eyes (actors/bolt.ts EYE): width and distance from the middle, both in eye heights. */
export const EYE_SHAPE = { w: 0.46, x: 0.79 } as const;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
/** 0 before a, 1 after b, eased in between. */
export function seg(t: number, a: number, b: number): number {
  const k = clamp((t - a) / (b - a));
  return k * k * (3 - 2 * k);
}

export interface Eyes {
  /** Light of the line between the closed lids: 0 none, a point, 1 as wide as the eye. */
  line: number;
  /** How far each lid is open (his left, his right). */
  open: [number, number];
  /** 0: two eyes; 1: the whole screen. */
  grow: number;
}

/** His eyes t ms after he starts to open them. */
export function wakeEyes(t: number): Eyes {
  const first = 0.3 * seg(t, ...WAKE.slit) * (1 - seg(t, ...WAKE.doze));
  // the second lid is a little stiff
  const lid = (late: number): number => Math.min(1, first * (1 - late * 0.004) + seg(t, WAKE.open[0] + late, WAKE.open[1] + late));
  return { line: seg(t, ...WAKE.lines), open: [lid(0), lid(90)], grow: seg(t, ...WAKE.grow) };
}

/** Closing them again, k 0..1: the view draws back into two eyes, the left goes out, then the right. */
export function sleepEyes(k: number): Eyes {
  return { grow: 1 - seg(k, 0, 0.4), open: [1 - seg(k, 0.45, 0.68), 1 - seg(k, 0.58, 0.84)], line: 1 - seg(k, 0.86, 1) };
}

/** Blur of the picture (px): the lens goes past the sharp point once and comes back. */
export function wakeBlur(t: number): number {
  const f = WAKE.focus;
  if (t < f[1]) return lerp(BLUR.asleep, BLUR.near, seg(t, f[0], f[1]));
  if (t < f[2]) return lerp(BLUR.near, BLUR.over, seg(t, f[1], f[2]));
  return lerp(BLUR.over, 0, seg(t, f[2], f[3]));
}

export interface CheckRow {
  /** 0..1 visible */
  show: number;
  /** 0..1 passed */
  ok: number;
  /** this one hesitated and passes with a smile */
  shy: boolean;
}

/** The self-check t ms after waking began: n lines, of which line `shy` (or -1) hesitates; the others do not wait for it. */
export function checkRow(t: number, i: number, shy: number): CheckRow {
  const t0 = WAKE.list + 260 + i * WAKE.row, isShy = i === shy, done = t0 + (isShy ? WAKE.shy : WAKE.think);
  return { show: seg(t, t0, t0 + 240), ok: seg(t, done, done + 260), shy: isShy };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** corner radius */
  r: number;
}

/** Radius of the picture's rounded corners (px). */
export const screenRadius = (H: number): number => Math.min(34, H * 0.07);

/** One eye as a window: side -1 left, 1 right; it grows into the whole W x H screen. */
export function eyeRect(side: number, open: number, grow: number, W: number, H: number): Rect {
  const h0 = Math.min(H * 0.4, W * 0.24), w = h0 * EYE_SHAPE.w, h = Math.max(1.5, h0 * open);
  const cx = W / 2 + side * h0 * EYE_SHAPE.x, cy = H / 2;
  return {
    x: lerp(cx - w / 2, 0, grow),
    y: lerp(cy - h / 2, 0, grow),
    w: lerp(w, W, grow),
    h: lerp(h, H, grow),
    r: lerp(Math.min(w, h) * 0.46, screenRadius(H), grow),
  };
}

/** Where lines may go: inside the notch and home bar, a little outside the HUD's boxes and the
 * skip and sound buttons (which start at 16 / 12 px): the corner radius is small enough to pass round them. */
export function sightRect(W: number, H: number, safe: { l: number; r: number; t: number; b: number }): Rect {
  const x = Math.max(8, safe.l - 8), y = Math.max(7, safe.t - 5), r = Math.max(8, safe.r - 8), b = Math.max(7, safe.b - 5);
  return { x, y, w: W - x - r, h: H - y - b, r: 16 };
}

/** A label of width tw beside a frame that ends at half-width hw around x: on the right, or on the left if it would not fit. */
export function labelX(x: number, hw: number, tw: number, right: number): { x: number; side: 1 | -1 } {
  const gap = 12;
  return x + hw + gap + tw <= right ? { x: x + hw + gap, side: 1 } : { x: x - hw - gap, side: -1 };
}
