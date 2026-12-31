// What Mira remembers, as lines on the round wall: the cabin of the ship before the fall. Only places and strokes (m along the wall, m up;
// plan.ts); lines-mesh.ts makes one mesh of them. A stroke that has no part goes with the room and never changes.
import { SEAT, FIT, along } from './plan';
import { GAP } from './gap';
import { LAMPS } from './past';

/** A part whose brightness is set by itself (lines-mesh.ts: light). */
export const PART = { room: 0, seat: 1, him: 2, strap: 3, pillar: 4, slats: 5, box: 6, edge: 7, lamps: 8, glows: 8 + LAMPS } as const;
export const PARTS = PART.glows + LAMPS;
export type UV = readonly [u: number, v: number];
export interface Stroke {
  pts: UV[];
  /** half the width of its core, m; how bright */
  r: number; k: number; part: number;
  /** it may lie in the gap: what lies there can be missing */
  cut?: boolean;
  /** 0..1 at a point: how far it goes with the pillar when that bends */
  bend?: (u: number, v: number) => number;
}
/** A soft round light on the wall. */
export interface Glow { u: number; v: number; r: number; k: number; part: number }

export const PILLAR = { u: along(FIT.phi), half: 0.34, foot: 0.42, top: 3.78 } as const;
/** Where the loose strap hangs. */
export const STRAP: UV = [SEAT.u + 0.3, 2.14];
const LINE = 0.017, FLOOR = PILLAR.foot;

const round = (u: number, v: number, w: number, h: number, r: number): UV[] => {
  const o: UV[] = [];
  for (const [x, y, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const) for (let i = 0; i <= 4; i++) { const t = (a + i / 4) * Math.PI / 2; o.push([u + x * (w - r) + r * Math.cos(t), v + y * (h - r) + r * Math.sin(t)]); }
  return [...o, o[0]!];
};
const oval = (u: number, v: number, a: number, b: number, n = 40): UV[] => Array.from({ length: n + 1 }, (_, i) => [u + a * Math.cos((i / n) * 2 * Math.PI), v + b * Math.sin((i / n) * 2 * Math.PI)]);
const smooth = (a: number, b: number, x: number): number => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export const RING = { v: PILLAR.top, a: 4.75, b: 0.3 } as const;
/** The lamps on the ring, in the order in which they go out; the first is the one over his seat. */
export const LAMP_AT: UV[] = ((): UV[] => {
  const all: UV[] = [];
  for (const u of [-4, -2.45, -0.85, 0.85, 2.45, 4]) for (const s of [-1, 1]) all.push([u, RING.v + s * RING.b * Math.sqrt(1 - (u / RING.a) ** 2) - 0.09]);
  const his = all.shift()!; // the near rail, over his seat
  const far = ([u, v]: UV): number => Math.abs(u - SEAT.u) + (v > RING.v - 0.09 ? 0 : 0.5);
  return [his, ...all.sort((a, b) => far(b) - far(a))];
})();

export function cabin(): { strokes: Stroke[]; glows: Glow[] } {
  const S: Stroke[] = [], add = (pts: UV[], part: number = PART.room, r = LINE, k = 1, more: Partial<Stroke> = {}): void => void S.push({ pts, r, k, part, ...more });
  // the room: its walls, the rail of lamps, the floor
  add([[-5.55, FLOOR], [-5.62, 2.1], [-5.35, 3.25], [-RING.a, RING.v]], PART.room, 0.021);
  add([[5.65, FLOOR], [5.72, 2.1], [5.4, 3.25], [RING.a, RING.v]], PART.room, 0.021);
  add(oval(0, RING.v, RING.a, RING.b, 96), PART.room, 0.017);
  add([[-5.55, FLOOR], [5.65, FLOOR]], PART.room, 0.018, 1, { cut: true });
  add(Array.from({ length: 61 }, (_, i): UV => { const x = i / 30 - 1; return [0.05 + 5.6 * x, FLOOR - 0.27 * Math.sqrt(1 - x * x)]; }), PART.room, 0.016, 0.9, { cut: true });
  // lamps under the rail, each a flat cup
  const glows: Glow[] = [];
  LAMP_AT.forEach(([u, v], i) => {
    add(oval(u, v, 0.115, 0.062, 18), PART.lamps + i, 0.0125);
    glows.push({ u, v: v - 0.02, r: 0.085, k: 2.4, part: PART.glows + i }, { u, v: v - 0.02, r: 0.62, k: 0.5, part: PART.glows + i });
  });
  // his seat: a shell, its cushion, two arms, the foot
  const s = SEAT.u, m = (k: number, q: UV[]): UV[] => q.map(([u, v]) => [s + k * u, v]);
  add(m(1, [[-0.62, 0.98], [-0.66, 2.04], [-0.5, 2.34], [0.5, 2.34], [0.66, 2.04], [0.62, 0.98]]), PART.seat, 0.024, 1.15);
  add(m(1, [[-0.44, 1.0], [-0.47, 1.98], [-0.38, 2.16], [0.38, 2.16], [0.47, 1.98], [0.44, 1.0]]), PART.seat, 0.011, 0.85);
  add(m(1, [[-0.74, 0.8], [0.74, 0.8], [0.78, 0.98], [-0.78, 0.98], [-0.74, 0.8]]), PART.seat, 0.019, 1.1);
  add(m(1, [[-0.6, 0.8], [-0.54, FLOOR]]), PART.seat, 0.019);
  add(m(1, [[0.6, 0.8], [0.54, FLOOR]]), PART.seat, 0.019);
  for (const k of [-1, 1]) add(m(k, [[0.65, 1.2], [0.94, 1.3], [0.98, 1.42], [0.67, 1.42]]), PART.seat, 0.014, 0.95);
  // the strap that stays, and the one that swings, each with its buckle
  add([[s - 0.31, 2.14], [s - 0.33, 1.42]], PART.seat, 0.02, 1.05);
  add(round(s - 0.33, 1.34, 0.065, 0.075, 0.02), PART.seat, 0.011);
  add([[STRAP[0], STRAP[1]], [STRAP[0] + 0.02, 1.84], [STRAP[0] + 0.01, 1.52], [STRAP[0], 1.24]], PART.strap, 0.022, 1.3);
  add(round(STRAP[0], 1.155, 0.075, 0.08, 0.02), PART.strap, 0.014, 1.3);
  // he himself, held by both straps, until he lets go
  add(round(s, 1.96, 0.43, 0.32, 0.13), PART.him, 0.02, 1);
  add(round(s, 1.94, 0.33, 0.2, 0.08), PART.him, 0.009, 0.8);
  for (const k of [-1, 1]) add(round(s + k * 0.15, 1.95, 0.05, 0.1, 0.035), PART.him, 0.016, 1.2);
  add([[s + 0.24, 2.28], [s + 0.24, 2.66]], PART.him, 0.01);
  add(oval(s + 0.24, 2.7, 0.032, 0.032, 10), PART.him, 0.012, 1.2);
  add(round(s, 1.26, 0.37, 0.33, 0.07), PART.him, 0.018, 0.95);
  add([[s - 0.33, 1.57], [s + 0.3, 0.96]], PART.him, 0.019, 0.95);
  add([[s + 0.33, 1.57], [s - 0.3, 0.96]], PART.him, 0.019, 0.95);
  add(round(s, 1.265, 0.07, 0.07, 0.02), PART.him, 0.013, 1.05);
  for (const k of [-1, 1]) add(m(k, [[0.38, 1.52], [0.52, 1.44], [0.56, 1.24], [0.7, 1.3]]), PART.him, 0.016);
  // the pillar: two lines that open out under the rail, with its collars
  const P = PILLAR, whole = (): number => 1, wide = (v: number): number => P.half + 0.24 * smooth(3.36, P.top, v);
  for (const k of [-1, 1]) add(Array.from({ length: 70 }, (_, i): UV => { const v = P.foot + (i / 69) * (P.top - P.foot); return [P.u + k * wide(v), v]; }), PART.pillar, 0.026, 1.35, { cut: true, bend: whole });
  for (const v of [2.87, 2.97, 3.3, 3.4]) add(Array.from({ length: 9 }, (_, i): UV => { const x = i / 4 - 1; return [P.u + x * wide(v), v - 0.055 * (1 - x * x)]; }), PART.pillar, 0.018, 1.2, { cut: true, bend: whole });
  // behind it a wall of level slats: what is missing of them shows whose shape the gap has
  const reach = 1.9, ends = (k: number) => (u: number): number => Math.max(0, 1 - Math.abs(u - P.u - k * P.half) / 0.7);
  for (let i = 0; i < 22; i++) {
    const v = 0.53 + 0.115 * i;
    for (const k of [-1, 1]) add([[P.u + k * (P.half + 0.03), v], [P.u + k * reach, v]], PART.slats, 0.0072, 0.62, { cut: true, bend: ends(k) });
  }
  for (const k of [-1, 1]) add([[P.u + k * reach, FLOOR], [P.u + k * reach, 3.02]], PART.slats, 0.015, 0.95);
  // the edge of the hole itself: dark, but for a moment for whoever has asked for the fourth time
  add([...GAP, GAP[0]!].map(([u, v]): UV => [P.u + u, v]).filter(([, v]) => v > P.foot - 0.05), PART.edge, 0.0075, 0.8);
  // the silver box in its bands, the round window over it
  const b = 4.42, w = 0.56;
  add([[b - w, 0.62], [b + w, 0.62], [b + w, 1.32], [b - w, 1.32], [b - w, 0.62]], PART.box, 0.018);
  add([[b - w, 1.32], [b - w + 0.17, 1.5], [b + w + 0.17, 1.5], [b + w, 1.32]], PART.box, 0.016);
  add([[b + w, 0.62], [b + w + 0.17, 0.82], [b + w + 0.17, 1.5]], PART.box, 0.016);
  for (const x of [-0.2, 0.2]) add([[b + x, 0.62], [b + x, 1.32], [b + x + 0.17, 1.5]], PART.box, 0.013, 0.95);
  add(oval(4.2, 2.42, 0.42, 0.42), PART.box, 0.02, 1.05);
  add(oval(4.2, 2.42, 0.335, 0.335), PART.box, 0.013, 0.9);
  return { strokes: S, glows };
}
