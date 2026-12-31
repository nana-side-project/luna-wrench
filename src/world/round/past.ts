// A past that lives in the wall and is moved by walking: go on and it goes on, go back and it goes back, stand still and it stands still.
// `at` is a place on its way (the round room uses degrees round the lamp); everything that is seen follows from `at` alone and never from
// a clock, so the same place always shows the same moment. Used by puzzle 4 of chapter 4, and made for its puzzle 3 as well.
export interface PastWay {
  /** the first and the last place where anything moves: before and after it the past holds */
  from: number; to: number;
  /** s it lags behind, softly; the fastest it goes; and the fastest it goes when he has come to it over the far side of the room */
  ease: number; fast: number; far: number;
}
export class Past {
  at: number;
  constructor(readonly way: PastWay) {
    this.at = way.from;
  }
  /** What belongs to the place where he stands. */
  wanted(x: number): number {
    return Math.max(this.way.from, Math.min(this.way.to, x));
  }
  /** One step after him. Returns where it was before: a scene asks what was passed, and which way. */
  step(x: number, dt: number): number {
    const was = this.at, gap = this.wanted(x) - was, w = this.way, most = (Math.abs(gap) > 0.35 * (w.to - w.from) ? w.far : w.fast) * dt;
    this.at += Math.max(-most, Math.min(most, gap * (1 - Math.exp(-dt / w.ease))));
    if (Math.abs(this.wanted(x) - this.at) < 0.02) this.at = this.wanted(x);
    return was;
  }
}
/** Passed a mark on the way there (+1), or back over it (-1); 0: neither. */
export const passed = (mark: number, was: number, now: number): 1 | 0 | -1 => (was < mark && now >= mark ? 1 : was >= mark && now < mark ? -1 : 0);

/* ---------- the last minutes before the landing (c4-seat), in degrees round the lamp ---------- */
export const FALL: PastWay = { from: -100, to: 8, ease: 0.12, fast: 60, far: 24 };
export const LAMPS = 12;
/** The lamp that stays: over his seat. The others go out one by one, those farthest from it first. */
export const HIS_LAMP = 0;
export const CLICK = -8;
const clamp = (x: number): number => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number): number => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** Where the n-th lamp (1..11) goes out. */
export const outAt = (n: number): number => -98 + (n - 1) * 6.9;
/** 0..1: how bright a lamp still is; n: 1 the first to go .. 11 the last, 0 the one that stays. */
export const lampAt = (n: number, at: number): number => (n === HIS_LAMP ? 1 : 1 - smooth(outAt(n), outAt(n) + 1.6, at));
/** 0..1: how much of him is in his seat. */
export const seated = (at: number): number => 1 - smooth(CLICK, CLICK + 2, at);
/** Radians: the strap that he let go swings, and hangs still when the past is at its end. */
export function strapAt(at: number): number {
  const x = at - CLICK;
  return x <= 0 ? 0 : 1.15 * Math.exp(-x / 7) * Math.cos(x * 0.62) * smooth(0, 1.2, x);
}
/** 0..1: how far the hole at the foot of the pillar has opened, from its middle outward. */
export const holeAt = (at: number): number => smooth(CLICK + 1.5, 0.5, at);
/** m: how far the pillar is bent. First a small creak, before the click; then the large one, which stops short of breaking. */
export const bendAt = (at: number): number => 0.03 * smooth(-14, -11, at) + 0.27 * smooth(-3, 7.5, at) ** 1.4;
