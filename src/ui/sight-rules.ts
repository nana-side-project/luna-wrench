// The rules of Bolt's sight in play (ui/sight.ts draws it): when a circle comes and goes, how large it is, and where its
// word has room. Pure, unit-tested (tests/unit/sight.test.ts). Lengths on the screen are CSS pixels.
import { SIGHT } from '../config/tuning';

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export const meet = (a: Box, b: Box, m = 0): boolean => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m;
/** From a point to the nearest edge of a box (0 inside it). */
export const gapTo = (x: number, y: number, b: Box): number => Math.hypot(Math.max(b.x0 - x, x - b.x1, 0), Math.max(b.y0 - y, y - b.y1, 0));

/** What he remembers of one thing. */
export interface Look {
  /** s in full view without a break */
  ok: number;
  /** s its circle has been there since he found it */
  shown: number;
  /** s out of view */
  gone: number;
  on: boolean;
}
export const newLook = (): Look => ({ ok: 0, shown: 0, gone: 0, on: false });

/**
 * One step of one thing. sees: it could be framed now; holds: it is still on the picture and clear of Bolt; room: one of
 * the two circles is free; stays: its circle does not leave by itself. Nothing flashes up: a circle comes after a moment
 * in full view and stays long enough to be read. It leaves once it has been read, and comes back when the thing was out
 * of view for a while and is found again.
 */
export function stepLook(l: Look, dt: number, sees: boolean, holds: boolean, room: boolean, stays: boolean): void {
  l.ok = sees ? l.ok + dt : 0;
  l.gone = sees || holds ? 0 : l.gone + dt;
  if (l.gone > SIGHT.forget) l.shown = 0;
  const spent = !stays && l.shown >= SIGHT.show;
  if (l.on) {
    l.shown += dt;
    if (!sees && !(holds && l.shown < SIGHT.least)) l.on = false;
    else if (spent) l.on = false;
  } else if (room && !spent && l.ok >= SIGHT.sure) l.on = true;
}

/** px radius of a thing of r m at a distance of z m; pxm: px of one metre seen from one metre. */
export const circleSize = (r: number, z: number, pxm: number, h: number): number => Math.max(h > SIGHT.bigH ? SIGHT.minR.pc : SIGHT.minR.phone, (r * pxm) / Math.max(0.5, z) + SIGHT.pad);

/**
 * Where the circle of a direction stands when something is before it. Under a small panel at the top it comes down a
 * little; where Bolt stands it goes straight over his head, and smaller if the room up to the top of the picture or to
 * such a panel asks for it (not smaller than least); if the words above his head are there, over them, or beside them
 * where that is too tight.
 */
export function slideUp(x: number, y: number, r: number, least: number, bolt: readonly Box[], words: Box | null, panels: readonly Box[] = []): { x: number; y: number; r: number } {
  const R = r + SIGHT.slide, near = (b: Box, m: number): boolean => gapTo(x, y, b) < m;
  /** The lowest edge of what stands above `under` there. */
  const topOver = (under: number): number => Math.max(SIGHT.slideTop, ...panels.filter((b) => b.y1 < under && b.y1 - y < SIGHT.slideDown && x > b.x0 - r && x < b.x1 + r).map((b) => b.y1 + 3));
  const fit = (under: number, gap: number): boolean => {
    const top = topOver(under), s = Math.max(least, Math.min(r, (under - gap - top) / 2));
    if (under - gap - 2 * s < top - 1) return false;
    r = s;
    y = Math.max(top + s, Math.min(y, under - gap - s));
    return true;
  };
  const head = Math.min(1e9, ...bolt.filter((b) => x > b.x0 - R && x < b.x1 + R).map((b) => b.y0)), top = topOver(head);
  const under = top > SIGHT.slideTop && y - r < top;
  if (bolt.some((b) => near(b, R)) || (under && head < 1e9)) {
    if (!fit(head, SIGHT.slide)) r = least;
  } else if (under) y = top + r;
  if (words && near(words, r + 3) && !fit(words.y0, 4)) {
    r = least;
    y = (words.y0 + words.y1) / 2;
    x = x < (words.x0 + words.x1) / 2 ? words.x0 - r - 6 : words.x1 + r + 6;
  }
  return { x, y, r };
}

/** The sides a word may stand on: right, left, right and left a little lower (under a panel), above, below. */
export type Side = 1 | 2 | 3 | 4 | 5 | 6;
export function wordBox(s: Side, x: number, y: number, r: number, w: number, h: number): Box {
  const g = 7, side = s === 5 ? 1 : s === 6 ? 2 : s, x0 = side === 1 ? x + r + g : side === 2 ? x - r - g - w : x - w / 2;
  const y0 = side === 3 ? y - r - h - 3 : side === 4 ? y + r + 3 : y - Math.min(r * 0.55, 26) * (s > 4 ? -1 : 1) - h / 2;
  return { x0, y0, x1: x0 + w, y1: y0 + h };
}
/** The side for the word, the one it has if that is still free; 0 when there is room nowhere. */
export function wordSide(now: Side | 0, free: (b: Box, pad: number) => boolean, x: number, y: number, r: number, w: number, h: number): Side | 0 {
  if (now && free(wordBox(now, x, y, r, w, h), 2)) return now;
  return ([1, 2, 5, 6, 3, 4] as const).find((s) => free(wordBox(s, x, y, r, w, h), 8)) ?? 0;
}

/**
 * Top edge of the words above Bolt's head: a little over it, in the upper middle, below what stands at the top (`top`).
 * null: there is no room between the two (he hops), so they wait.
 */
export function overHead(boltTop: number, top: number, h: number, tall: number): number | null {
  const y = Math.max(top, Math.min(h * SIGHT.headRest, boltTop - SIGHT.headGap - tall));
  return y + tall <= boltTop - 2 ? y : null;
}
