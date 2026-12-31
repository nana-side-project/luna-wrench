// The dark crater in numbers (docs/design/dark-crater.md): its ground, what stands in it, and where he may walk. The one plan: the game
// draws and plays it, and tools/dark-solve.mjs tries the same numbers. Whoever moves a thing here runs the solver again. Pure: no three.js.
//
// Frame D: u = m east, v = m north, h = m over the upper floor. D(u, v) = L(u - 6, v - 23.2) of areas/south.ts, so the mirror on the rim
// stands where it always stood and the crater grows down and to the south. Azimuths (az): degrees from north, clockwise.

export interface Spot {
  u: number;
  v: number;
}
export interface Point extends Spot {
  h: number;
}
export interface Way {
  pts: readonly (readonly [number, number, number])[];
  half: number;
}
export const PLAN = {
  floor: { u: 0, v: -11, a: 44, b: 40 }, wallDeg: 65,
  bowl: { u: 3, v: -33.5, a: 30, b: 16.5, h: -12, sideDeg: 80 },
  ridge: { v0: -10, v1: -14, top: 6, face: 1.5, dip: { u: -2, half: 3, top: 3.2 }, horn: { u: 7.2, half: 3, top: 22, fall: 8 } },
  /** rim over the upper floor: the world height of the rim of chapter2.md (the floor lies 21 m deeper), in the south-east up to 4 m more */
  rimAz: [0, 30, 50, 75, 100, 125, 150, 180, 210, 235, 255, 280, 310, 340],
  rimH: [36, 37, 39, 45, 53, 65, 69, 69, 68, 61, 53, 45, 39, 36],
  rimBand: { u0: 3, u1: 13.5, v0: 45.6, v1: 49.8, h: 36 },
  /** the mended mirror on the rim, in the evening sun */
  A: { u: 12, v: 46, h: 38, r: 0.9 },
  /** where its light stands when he comes: on the dust a little east of B */
  sunAt: { u: 1.6, v: 1.6 },
  /** the great mirror on the upper floor. As it was left it sends light against the ridge, right beside the gap */
  B: { u: -6, v: 6, h: 1.6, r: 0.9, az: 186 },
  /** the old mirror, half sunk in snow; its glass and rim stand out of it */
  C: { u: -19.5, v: -4.5, h: 1.3, r: 0.5, az: 280, carried: 1.75 },
  /** the white globe at the old camp; on his back it rides over his head */
  G: { u: -34, v: -2, h: 1.3, r: 0.35, carried: 2.1 },
  /** the clear knob in the floor, and the other end of its vein */
  M: { u: 4, v: -4, h: 0.7, r: 0.8 },
  T: { u: 25, v: -22.5, h: -10.7 },
  flower: { u: 3, v: -35, r: 5, wide: 3, az: [40, 87, 133, 180, 227, 273, 320], top: [4.5, 5, 4.2, 24, 4.2, 5, 4.5], snow: 2.5 },
  /** u, v, radius, height over its foot */
  rocks: { hood: [4.6, -0.2, 2, 4], shade: [-16, 1.1, 1.15, 7], camp: [-25.5, -7.2, 2.2, 5], end: [-17, -24.5, 2.6, 5.5] } as Record<'hood' | 'shade' | 'camp' | 'end', readonly [number, number, number, number]>,
  /** ways cut into the rock: points with heights, half width. Slide and chute lead only down. */
  slide: { pts: [[-34, -7, 0], [-21, -27.5, -12]], half: 2.5 } as Way,
  cleft: { pts: [[33, -5, 0], [39, -15, -4.5], [31, -28, -12]], half: 2 } as Way,
  up: { pts: [[37, 8, 0], [33, 26, 14.5], [13, 47.5, 36]], half: 2.2 } as Way,
  chute: { pts: [[7.5, 45.4, 36], [1, 25, 0]], half: 6 } as Way,
  /** m/s he runs, the share of it with a load, m the globe's warmth and its light on ice reach, half of a beam */
  run: 7.8, load: 0.8, glow: 12, glowIce: 25, beam: 0.35,
  /** where the visit begins */
  start: { u: 10.5, v: 46.7, az: 186 },
  /** no sun ever falls south of this: here frost and black ice begin (the solver tries it) */
  frost: 0,
};
const P = PLAN;
export const RAD = Math.PI / 180, DOWN = P.bowl.h;

/* ---------- the world ---------- */
/** D(0, 0) and the upper floor in the world. */
export const ORIGIN = { x: -31, z: 285.2, y: -34 } as const;
export interface P2 {
  x: number;
  z: number;
}
export interface P3 extends P2 {
  y: number;
}
export const toWorld = (p: Point): P3 => ({ x: ORIGIN.x + p.u, y: ORIGIN.y + p.h, z: ORIGIN.z - p.v });
export const fromWorld = (x: number, z: number): Spot => ({ u: x - ORIGIN.x, v: ORIGIN.z - z });
/** B.face and cam.yaw count from south (+z) to east; the plan from north to east. The same turn both ways. */
export const faceOf = (az: number): number => Math.PI - az * RAD;
export const azOfFace = (face: number): number => (((Math.PI - face) / RAD) % 360 + 360) % 360;

/* ---------- small geometry ---------- */
export const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
/** Degrees from b to a, the short way: -180..180. */
export const apart = (a: number, b: number): number => ((((a - b + 540) % 360) + 360) % 360) - 180;
export const azOf = (p: Spot, q: Spot): number => (Math.atan2(q.u - p.u, q.v - p.v) / RAD + 360) % 360;
export const flat = (p: Spot, q: Spot): number => Math.hypot(q.u - p.u, q.v - p.v);
/** m outside an ellipse (negative: inside), good near its edge. */
export function outside(e: { u: number; v: number; a: number; b: number }, u: number, v: number): number {
  const x = u - e.u, y = v - e.v, k = Math.hypot(x / e.a, y / e.b);
  return k < 1e-6 ? -e.b : Math.hypot(x, y) * (1 - 1 / k);
}
/** How high the rim stands over the upper floor in a direction. */
export function rimAt(az: number): number {
  const A = P.rimAz, n = A.length;
  let i = n - 1;
  while (i > 0 && A[i]! > az) i--;
  const a0 = A[i]!, a1 = i === n - 1 ? 360 : A[i + 1]!, t = (az - a0) / (a1 - a0), s = t * t * (3 - 2 * t);
  return P.rimH[i]! + (P.rimH[(i + 1) % n]! - P.rimH[i]!) * s;
}
/** The nearest point of a way: how far off it is, the height of the way there, and how far along it (m). */
export function alongWay(w: Way, u: number, v: number): { d: number; h: number; t: number; u: number; v: number } {
  let best = { d: Infinity, h: 0, t: 0, u: 0, v: 0 }, before = 0;
  for (let i = 0; i + 1 < w.pts.length; i++) {
    const [au, av, ah] = w.pts[i]!, [bu, bv, bh] = w.pts[i + 1]!, du = bu - au, dv = bv - av, l2 = du * du + dv * dv, l = Math.sqrt(l2);
    const t = clamp(((u - au) * du + (v - av) * dv) / l2, 0, 1), cu = au + du * t, cv = av + dv * t, d = Math.hypot(u - cu, v - cv);
    if (d < best.d) best = { d, h: ah + (bh - ah) * t, t: before + l * t, u: cu, v: cv };
    before += l;
  }
  return best;
}
/** The height of a way at a place on it, or null beside it. */
export function onWay(w: Way, u: number, v: number): number | null {
  const q = alongWay(w, u, v);
  return q.d <= w.half ? q.h : null;
}

/* ---------- the ground ---------- */
const WALL = Math.tan(P.wallDeg * RAD), SIDE = Math.tan(P.bowl.sideDeg * RAD), CUT = 3.6;
/** Low swells and dents: a floor is never a table. */
const swell = (u: number, v: number): number => 0.055 * Math.sin(u * 0.83 + 1.3 * Math.sin(v * 0.31)) * Math.sin(v * 0.71 + 0.9) + 0.035 * Math.sin(u * 1.9 - v * 1.3 + 2) + 0.025 * Math.sin(v * 2.7 + u * 0.6);
/** On `w` its own height; beside it the rock rises or falls to it steeply. */
const cut = (h: number, own: number, off: number): number => (off <= 0 ? own : Math.max(own - CUT * off, Math.min(own + CUT * off, h)));
function shape(u: number, v: number): number {
  // no edge of old rock is a straight line: the ridge and the bowl's side step back here and there, never forward
  const back = 0.55 * (1 + Math.sin(u * 0.62 + 1.7 * Math.sin(u * 0.23))) * 0.5 + 0.3 * (1 + Math.sin(u * 1.7 + 2)) * 0.5;
  const r = P.ridge, out = outside(P.floor, u, v), rise = clamp((r.v0 + 0.4 - back - v) / r.face, 0, 1);
  let h: number;
  const off = Math.abs(u - r.dip.u) - r.dip.half, side = clamp((off + 0.2) / 0.9, 0, 1), crag = clamp((off - 0.4) / 3, 0, 1) * (0.55 * Math.sin(u * 0.37 + 0.8) + 0.45 * Math.sin(u * 0.97 + v * 0.8) + 0.3 * Math.sin(u * 2.3 - v * 1.1) + 1.7);
  // the horn: one tall crag of the ridge, east of the gap. It stands between the mirror on the rim and the tall blade
  const horn = r.horn.top - r.horn.fall * Math.max(0, Math.abs(u - r.horn.u) - r.horn.half) + 0.9 * (crag - 1.7), old = v > r.v1 - 2 ? r.dip.top + (r.top + crag - r.dip.top) * side : r.top + crag;
  const top = Math.max(old, horn), steep = SIDE * (1 + 1.4 * clamp((horn - 8) / 6, 0, 1));
  if (out > 0) {
    const rim = rimAt(azOf(P.floor, { u, v })), wall = out * WALL, beyond = Math.max(0, out - rim / WALL - 7);
    h = Math.min(rim, wall + rise * r.top) - beyond * 0.13 + (beyond > 0 ? 6 * swell(u * 0.12, v * 0.12) : 0);
  } else {
    const at = Math.atan2(u - P.bowl.u, v - P.bowl.v), k = outside(P.bowl, u, v) - 0.45 * (1 + Math.sin(at * 9 + 2 * Math.sin(at * 4))) - 0.2 * (1 + Math.sin(at * 23));
    h = k <= 0 ? DOWN : v > r.v0 + 0.4 ? 0 : Math.min(rise * top, DOWN + k * steep);
  }
  for (const w of [P.slide, P.cleft, P.up, P.chute]) {
    if (w === P.chute && v >= P.rimBand.v0) continue;
    const q = alongWay(w, u, v);
    if (q.d < w.half + 14) h = cut(h, q.h, q.d - w.half);
  }
  const b = P.rimBand, du = Math.max(b.u0 - 1 - u, 0, u - b.u1 - 1), dv = Math.max(b.v0 - v, 0, v - b.v1 - 8);
  if (du + dv < 10) h = cut(h, b.h, Math.hypot(du, dv) * (dv > 0 && v < b.v0 ? 3 : 1));
  return h + swell(u, v);
}
/** The same, from a table of quarter metres that fills as it is asked: his feet, the picture and the rays of light all stand on it. */
const Q = 0.25, U0 = -64, V0 = -66, NU = 513, NV = 513, table = new Float32Array(NU * NV).fill(NaN), WARM = 30;
function corner(i: number, j: number): number {
  const k = j * NU + i;
  if (Number.isNaN(table[k]!)) table[k] = shape(U0 + i * Q, V0 + j * Q);
  return table[k]!; // as it is kept, also the first time: every asker gets the same number
}
/** The table's rows j0 .. j1 worked out ahead (a row is about a millisecond), as far as anything asks for them while the set is built. */
export const ROWS = NV;
export function warmGround(j0: number, j1: number): void {
  for (let j = j0; j < Math.min(j1, NV); j++) {
    const v = V0 + j * Q;
    for (let i = 0; i < NU; i++) if (outside(P.floor, U0 + i * Q, v) < WARM) corner(i, j);
  }
}
export function groundAt(u: number, v: number): number {
  const x = (u - U0) / Q, y = (v - V0) / Q, i = Math.floor(x), j = Math.floor(y);
  if (i < 0 || j < 0 || i >= NU - 1 || j >= NV - 1) return shape(u, v);
  const s = x - i, t = y - j, a = corner(i, j), b = corner(i + 1, j), c = corner(i, j + 1), d = corner(i + 1, j + 1);
  return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t;
}
/** The same in the world (game/place.ts asks it before the plain's own ground). */
export const worldGround = (x: number, z: number): number => ORIGIN.y + groundAt(x - ORIGIN.x, ORIGIN.z - z);

export interface Rock extends Spot {
  name: string;
  r: number;
  foot: number;
  top: number;
}
export const ROCKS: readonly Rock[] = Object.entries(P.rocks).map(([name, [u, v, r, h]]) => ({ name, u, v, r, foot: groundAt(u, v), top: groundAt(u, v) + h }));

/* ---------- the flower ---------- */
const F = P.flower;
export interface Blade {
  i: number;
  az: number;
  /** its middle and its two edges, seen from above */
  m: Spot;
  a: Spot;
  b: Spot;
  top: number;
}
export const BLADES: readonly Blade[] = F.az.map((az, i) => {
  const s = Math.sin(az * RAD), c = Math.cos(az * RAD), m = { u: F.u + F.r * s, v: F.v + F.r * c }, w = F.wide / 2;
  return { i, az, m, a: { u: m.u - w * c, v: m.v + w * s }, b: { u: m.u + w * c, v: m.v - w * s }, top: DOWN + F.top[i]! };
});
/** On the clear side of a blade, which looks into the ring. */
export const inner = (b: Blade, p: Spot): boolean => (p.u - b.m.u) * -Math.sin(b.az * RAD) + (p.v - b.m.v) * -Math.cos(b.az * RAD) > 0;
/** Free of ice, seen from the middle: from, to (degrees round north). */
export const MOUTH: readonly [number, number] = (() => {
  const half = Math.atan2(F.wide / 2, F.r) / RAD;
  return [F.az.at(-1)! - 360 + half, F.az[0]! - half];
})();
/** Old snow grown up between the blades: nothing low gets into the ring but through the mouth. */
export function inSnow(u: number, v: number): boolean {
  const r = Math.hypot(u - F.u, v - F.v);
  if (r < F.r + 0.25 || r > F.r + 1.5) return false;
  const a = apart(azOf(F, { u, v }), 0);
  return a < MOUTH[0] || a > MOUTH[1];
}

/** Is this place inside the ice or the old snow of the flower, or so near that the eye would look through it? */
export function inIce(u: number, v: number, h: number, off = 0.45): boolean {
  if (Math.abs(Math.hypot(u - F.u, v - F.v) - F.r) > 2.4 || h > DOWN + 24.5) return false;
  if (h < DOWN + F.snow + 0.4 && inSnow(u, v)) return true;
  return BLADES.some((b) => {
    if (h > b.top + 0.2) return false;
    const x = b.b.u - b.a.u, y = b.b.v - b.a.v, t = clamp(((u - b.a.u) * x + (v - b.a.v) * y) / (x * x + y * y), 0, 1);
    return Math.hypot(u - b.a.u - x * t, v - b.a.v - y * t) < off;
  });
}

/* ---------- where he may walk ---------- */
const EDGE = 0.9;
type Pair = [number, number];
const intoEllipse = (e: { u: number; v: number; a: number; b: number }, u: number, v: number): Pair => {
  const k = Math.hypot((u - e.u) / (e.a - EDGE), (v - e.v) / (e.b - EDGE));
  return k <= 1 ? [u, v] : [e.u + (u - e.u) / k, e.v + (v - e.v) / k];
};
const intoWay = (w: Way, pad: number, u: number, v: number): Pair => {
  const q = alongWay(w, u, v), half = w.half - pad;
  return q.d <= half ? [u, v] : [q.u + ((u - q.u) / q.d) * half, q.v + ((v - q.v) / q.d) * half];
};
const areas = {
  floor(u: number, v: number): Pair {
    const p = intoEllipse(P.floor, u, Math.max(v, P.ridge.v0 + 0.95));
    return [p[0], Math.max(p[1], P.ridge.v0 + 0.95)];
  },
  bowl(u: number, v: number): Pair {
    let [x, y] = intoEllipse(P.bowl, u, v);
    // blades and old snow: only the mouth is open
    const du = x - F.u, dv = y - F.v, r = Math.hypot(du, dv) || 1e-6, a = apart(azOf(F, { u: x, v: y }), 0), lo = F.r - 0.95, hi = F.r + 1.95;
    if (r > lo && r < hi) {
      const free = clamp(a, MOUTH[0] + 6, MOUTH[1] - 6), side = Math.abs(apart(a, free)) * RAD * r;
      if (side > 0) {
        const near = Math.min(r - lo, hi - r);
        if (side < near) (x = F.u + Math.sin(free * RAD) * r), (y = F.v + Math.cos(free * RAD) * r);
        else {
          const to = r - lo < hi - r ? lo : hi;
          (x = F.u + (du / r) * to), (y = F.v + (dv / r) * to);
        }
      }
    }
    return [x, y];
  },
  cleft: (u: number, v: number): Pair => intoWay(P.cleft, 0.5, u, v),
  up: (u: number, v: number): Pair => intoWay(P.up, 0.5, u, v),
  rim(u: number, v: number): Pair {
    const b = P.rimBand;
    return [clamp(u, b.u0, b.u1), clamp(v, b.v0 - 0.4, b.v1)];
  },
  slide: (u: number, v: number): Pair => intoWay(P.slide, 0.5, u, v),
  chute: (u: number, v: number): Pair => intoWay(P.chute, 0.7, u, v),
};
export type Down = 'chute' | 'slide';
/** While he goes down one of the two steep ways he is held in it; otherwise neither can be entered from below. */
const OPEN: Record<Down | 'foot', (keyof typeof areas)[]> = { foot: ['floor', 'bowl', 'cleft', 'up', 'rim'], chute: ['chute', 'floor'], slide: ['slide', 'bowl'] };
/** The nearest place to (u, v) where he may stand. */
export function keepIn(u: number, v: number, down: Down | null = null): Pair {
  let best: Pair = [u, v], d = Infinity;
  for (const n of OPEN[down ?? 'foot']) {
    const p = areas[n](u, v), e = Math.hypot(p[0] - u, p[1] - v);
    if (e < d) (best = p), (d = e);
  }
  return best;
}
/** Does he go down here, and which way? He has stepped over the lip of the dust, or onto the smooth ice. */
export function goesDown(u: number, v: number): Down | null {
  const b = P.rimBand;
  if (v < b.v0 - 0.25 && v > b.v0 - 3 && u > b.u0 - 1 && u < b.u1 + 0.6 && groundAt(u, v) > 30) return 'chute';
  const q = alongWay(P.slide, u, v);
  return q.d < P.slide.half - 0.4 && q.t > 1.6 && q.t < 6 ? 'slide' : null;
}
/** Who comes from below gets a few steps up the smooth ice, and slides down again: that it is too smooth is felt, not told. */
const FOOT = { most: 20.6, back: 21.8, off: 23.6 } as const;
/** ... so does he slip here? `now`: he is already slipping. */
export function slips(u: number, v: number, now: boolean): boolean {
  const q = alongWay(P.slide, u, v);
  return q.t > FOOT.most - 1 && q.t < (now ? FOOT.off : FOOT.back) && q.d < P.slide.half;
}
export function keepFeet(u: number, v: number, down: Down | null = null): Pair {
  const q = alongWay(P.slide, u, v);
  if (down || q.t < FOOT.most - 2.5 || q.t > 24.2 || q.d > P.slide.half - 0.1) return keepIn(u, v, down);
  if (q.t > FOOT.most) return [u, v];
  const [a, b] = [P.slide.pts[0]!, P.slide.pts[1]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = (FOOT.most - q.t) / l; // no farther up, straight back
  return [u + (b[0] - a[0]) * k, v + (b[1] - a[1]) * k];
}
/** Going round a glass he turns he does not step over the lip of the dust: neither then, nor when he lets go of it. */
export function keepByGlass(u: number, v: number): Pair {
  const b = P.rimBand, [a, c] = keepFeet(u, v);
  return c < b.v0 && c > b.v0 - 3 && a > b.u0 - 1 && a < b.u1 + 1 && groundAt(a, b.v0) > 30 ? [a, b.v0] : [a, c];
}
/** He is at the foot of it. */
export const isDown = (u: number, v: number, by: Down): boolean => (by === 'chute' ? alongWay(P.chute, u, v).t > 21 || v < 25 : alongWay(P.slide, u, v).t > 23.4);
/** May he stand here (no rock, no blade, no mirror in the way)? */
export function stand(u: number, v: number, pad = 0.55): boolean {
  const p = keepIn(u, v);
  return Math.hypot(p[0] - u, p[1] - v) < 0.02 && !ROCKS.some((r) => Math.hypot(u - r.u, v - r.v) < r.r + pad);
}
