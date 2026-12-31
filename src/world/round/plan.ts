// The round room under the ground: a wall in a circle, one low lamp in its exact middle. All its numbers, and what follows from them; no
// three.js, so the tests and the tools ask the same file (docs/design/seat.md).
// phi: degrees round the lamp, 0 the middle of what is drawn on the wall, + to the right for whoever looks at the wall. d: m from the lamp.
// u: m along the wall (R * phi), v: m up. World: x = sin(phi) r, z = -cos(phi) r.
// Two ways to go that never disturb each other: round the lamp is time (past.ts), to it and from it is the size of his shadow.
export const RAD = Math.PI / 180;
export const ROOM = {
  /** the wall: upright to `eaves`, then a dome to `top` */
  R: 4.7, eaves: 4.3, top: 6,
  /** the middle of the lamp's ball */
  lamp: 1.12,
  /** where he may stand, from the lamp */
  near: 1.15, far: 3.6,
} as const;

export interface Polar { phi: number; d: number }
/** Degrees in -180..180. */
export const wrap = (a: number): number => a - 360 * Math.round(a / 360);
export const polar = (x: number, z: number): Polar => ({ phi: Math.atan2(x, -z) / RAD, d: Math.hypot(x, z) });
export const place2 = (phi: number, d: number): { x: number; z: number } => ({ x: Math.sin(phi * RAD) * d, z: -Math.cos(phi * RAD) * d });
/** How he is turned when he looks straight at the wall behind him, away from the lamp (B.face). */
export const outward = (phi: number): number => Math.PI - phi * RAD;
export const along = (phi: number): number => ROOM.R * phi * RAD;
/** How many times his own size his shadow is on the wall. */
export const sizeOf = (d: number): number => ROOM.R / d;
/** How high on the wall the shadow of something h m high falls. */
export const onWall = (h: number, d: number): number => ROOM.lamp + (h - ROOM.lamp) * sizeOf(d);
/** The nearest place where he may stand. */
export function keepIn(x: number, z: number): { x: number; z: number } {
  const d = Math.hypot(x, z);
  if (d < 1e-4) return { x: 0, z: ROOM.near };
  const k = Math.max(ROOM.near, Math.min(ROOM.far, d)) / d;
  return { x: x * k, z: z * k };
}

/* ---------- where his shadow is the one that is missing ---------- */
export const FIT = {
  phi: 19.5, d: 2.75,
  /** near enough: degrees to each side, and size as a logarithm (so twice and half are equally far off) */
  tight: { phi: 7, size: 0.17 },
  /** ... for whoever has asked three times, or looked for long */
  wide: { phi: 10, size: 0.26 },
} as const;
/** How far his shadow is from the gap: 0 it lies in it, up to 1 near enough. */
export function offBy(phi: number, d: number, wide = false): number {
  const w = wide ? FIT.wide : FIT.tight;
  return Math.hypot(wrap(phi - FIT.phi) / w.phi, Math.log(sizeOf(d) / sizeOf(FIT.d)) / w.size);
}
/** Larger than the gap (+) or smaller (-), as a logarithm. */
export const tooLarge = (d: number): number => Math.log(sizeOf(d) / sizeOf(FIT.d));
/** The seat with him in it: his shadow lies over the drawn one. */
export const SEAT = { phi: -48.8, u: -4.0 } as const;
export const offSeat = (phi: number, d: number): number => Math.hypot(wrap(phi - SEAT.phi) / 7, tooLarge(d) / 0.3);

/* ---------- how he walks here ---------- */
/** m/s, and per metre from the lamp: near it a circle is small, and the wall must not fly past. */
export const PACE = { round: 1.5, radial: 1.3, near: 0.55, ease: 11, air: 1.5 } as const;
export const paceRound = (d: number): number => Math.min(PACE.round, PACE.near * d);
export const paceRadial = (d: number): number => Math.min(PACE.radial, PACE.near * d);

/* ---------- the view ---------- */
/**
 * It goes round the lamp, not round him, always equally far from it: so it can meet neither wall nor lamp. He, his shadow and the lamp stay
 * where they are in the picture, and the wall goes by behind them like a strip of film.
 */
export const VIEW = {
  /** from him, degrees; how far from the lamp; how high */
  aside: 118, r: 4.1, h: 2.4,
  /** what it looks at */
  look: { r: 3.4, h: 1.75, ahead: 20 }, fov: 43,
  low: 1.5, high: 3.9, ease: 0.22,
  /** the picture is at least this many times as wide as high: a squarer screen sees more above and below, never less beside him */
  wide: 2.1, most: 66,
  /** while he holds the pillar the view goes this far round, in about so many seconds, and shows the whole of his shadow; s back as he walks */
  lean: 34, slow: 2.4, back: 0.5,
} as const;
/** The upright angle of the view on a screen `aspect` times as wide as high. */
export const viewFov = (aspect: number): number => (aspect >= VIEW.wide ? VIEW.fov : Math.min(VIEW.most, (2 * Math.atan((Math.tan((VIEW.fov * RAD) / 2) * VIEW.wide) / aspect)) / RAD));
const smooth = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
export interface Eye { a: number; r: number; h: number; la: number; lr: number; lh: number }
/** Where the view wants to stand: turned by the player by `off` degrees, lifted by `up` m; `lift`: how high he is in the air. */
export function eyeAt(phi: number, d: number, off = 0, up = 0, lift = 0): Eye {
  const away = smooth(20, 75, Math.abs(wrap(off))), a = phi + VIEW.aside + wrap(off), gap = Math.hypot(Math.sin((a - phi) * RAD) * VIEW.r, Math.cos((a - phi) * RAD) * VIEW.r - d);
  const ahead = VIEW.look.ahead * (1 - smooth(-80, -8, phi)) * smooth(-179, -150, phi);
  const over = smooth(2.3, 1.3, gap) * 1.7;
  return {
    a, r: VIEW.r, h: Math.max(VIEW.low, Math.min(VIEW.high, VIEW.h + up + over)),
    la: phi + ahead * (1 - away), lr: VIEW.look.r + (d * 0.75 - VIEW.look.r) * away, lh: VIEW.look.h - 0.35 * away - over * 0.25 + 0.45 * lift,
  };
}
