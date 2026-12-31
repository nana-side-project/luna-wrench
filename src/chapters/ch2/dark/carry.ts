// 持つ and 置く in the dark crater: one thing at a time on his back, the small mirror or the white globe, and where it comes to stand.
// Pure sums on the plan; visit.ts does it.
import { BLADES, PLAN as P, RAD, alongWay, apart, azOf, flat, groundAt, stand, type Point, type Spot } from '../../../world/dark/plan';
import { march, solveLight, type LightState } from '../../../world/dark/light';

export type Load = 'c' | 'g';
/** m before him, and degrees to his right, so that he does not hide it; m to a beam within which it slides into it; m to the next thing. */
const PUT = { out: 1.25, aside: 26, slide: 2, apart: 1.35, steep: 0.35, steeper: 0.5 } as const;

const FAR = { u: 1e4, v: 1e4 };
/** The light as it runs without him and without what he carries. */
export const bare = (s: LightState, load: Load | null): LightState => ({
  ...s, him: null, C: { ...s.C, on: false, ...(load === 'c' ? FAR : {}) }, G: { ...s.G, on: false, ...(load === 'g' ? FAR : {}) },
});
/** On the smooth ice, or where one comes off it: nothing stays there, and whoever slides down would run into it with no hand free. */
const smooth = (p: Spot): boolean => { const q = alongWay(P.slide, p.u, p.v); return q.d < P.slide.half && q.t > 0.6; };
/** A thing can stand there: he can walk there, it is level enough, and nothing else stands so near. */
export function fits(p: Spot, s: LightState, load: Load, pad: number = PUT.apart, steep: number = PUT.steep): boolean {
  if (!stand(p.u, p.v, 0.5) || smooth(p)) return false;
  const h = groundAt(p.u, p.v);
  for (const [a, b] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]] as const) if (Math.abs(groundAt(p.u + a, p.v + b) - h) > steep) return false;
  return ![P.A, P.B, P.M, load === 'c' ? s.G : s.C].some((o) => flat(o, p) < pad);
}
/** Where it comes to stand: before him; within reach of a beam in it; and where that will not do, at the nearest good place. */
export function putAt(him: Spot, az: number, s: LightState, load: Load): Spot {
  const to = (az + PUT.aside) * RAD, want = { u: him.u + Math.sin(to) * PUT.out, v: him.v + Math.cos(to) * PUT.out }, high = load === 'c' ? P.C.h : P.G.h, r = load === 'c' ? P.C.r : P.G.r;
  let best: Spot | null = null, d: number = PUT.slide;
  for (const l of solveLight(bare(s, load)).legs) {
    const su = Math.sin(l.az * RAD), sv = Math.cos(l.az * RAD), t = (want.u - l.from.u) * su + (want.v - l.from.v) * sv;
    // straight across from where it would stand, or, where he is in the way himself, a step up or down the beam
    for (const step of [0, 0.6, -0.6, 1.2, -1.2]) {
      const k = t + step;
      if (k < 1.2 || k > l.t + 0.6) continue;
      const p = { u: l.from.u + su * k, v: l.from.v + sv * k }, off = flat(p, want);
      if (off < d && Math.abs(l.from.h + l.slope * k - groundAt(p.u, p.v) - high) < r + 0.25 && flat(p, him) > 0.9 && fits(p, s, load)) (best = p), (d = off);
    }
  }
  if (best) return best;
  // near him on his own level; on a steep way as it is there; only where neither will do, down where there is room
  const h0 = groundAt(him.u, him.v);
  for (const [steep, wide] of [[PUT.steep, 3.4], [PUT.steeper, 3.4], [PUT.steep, 12]] as const) {
    const good = (p: Spot): boolean => fits(p, s, load, PUT.apart, steep) && (wide > 9 || Math.abs(groundAt(p.u, p.v) - h0) < 0.6 + 0.7 * flat(p, him));
    if (good(want)) return want;
    for (let ring = 0.3; ring < wide; ring += 0.3)
      for (let i = 0; i < 24; i++) {
        // first on the side he looks to
        const a = (az + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 15) * RAD, p = { u: want.u + Math.sin(a) * ring, v: want.v + Math.cos(a) * ring };
        if (flat(p, him) > 0.95 && good(p)) return p;
      }
  }
  return { u: him.u, v: him.v };
}
/** How a mirror stands when it is put down: it looks where he does. Edge on to the light it would throw nothing, so it is turned a little then. */
export function firstWay(at: Spot, az: number, s: LightState): number {
  for (const l of solveLight(bare(s, 'c')).legs) {
    const t = (at.u - l.from.u) * Math.sin(l.az * RAD) + (at.v - l.from.v) * Math.cos(l.az * RAD);
    if (t < 0.5 || t > l.t + 1 || Math.abs((at.u - l.from.u) * Math.cos(l.az * RAD) - (at.v - l.from.v) * Math.sin(l.az * RAD)) > 0.6) continue;
    const off = apart(az, l.az);
    if (Math.abs(off) < 25) return (l.az + (off < 0 ? -25 : 25) + 360) % 360;
  }
  return (az + 360) % 360;
}
/** For the last scene: where the globe on his back comes to stand: a step up or down its light, on the side of the ring's middle, if all seven keep theirs there. */
export function globeAt(s: LightState): Spot {
  const a = azOf(s.C, s.G) * RAD, on = (d: number): Spot => ({ u: s.G.u + Math.sin(a) * d, v: s.G.v + Math.cos(a) * d }), nearer = flat(on(1.4), P.flower) <= flat(on(-1.4), P.flower) ? 1 : -1;
  for (const way of [nearer, -nearer])
    for (let d = 1.4; d > 0; d -= 0.2) {
      const p = on(d * way);
      if (fits(p, s, 'g') && solveLight({ ...s, him: null, G: { ...p, h: groundAt(p.u, p.v) + P.G.h } }).all) return p;
    }
  return { u: s.G.u, v: s.G.v };
}
/** What of his shadow is looked for on the wall, from his left shoulder over his head to the hand he lifts: m to his right, m over the ground. */
const FIGURE: readonly (readonly [number, number])[] = [[-0.5, 1.7], [0, 2], [0.5, 1.7], [0.75, 2], [0.95, 2.2]];
/** ... and where each comes to lie. */
function shadowOf(g: Point, him: Spot): Point[] {
  const a = azOf(g, him) * RAD, r = flat(g, him), h = groundAt(him.u, him.v), out: Point[] = [];
  for (const [x, y] of FIGURE) {
    const at = Math.atan2(x, r), hit = march(g, a / RAD + at / RAD, (h + y - g.h) / Math.hypot(r, x), { max: 60 });
    if (hit.at && hit.on !== 'blade' && hit.on !== 'snow' && hit.on !== 'sky') out.push(hit.at);
  }
  return out;
}
/** The last look at his shadow: the eye m behind him if there is room, m aside, m over the floor; degrees of the picture between the shadow and the shining glass of the mirror that are enough; m the eye keeps from the ice. */
const LAST = { back: [4.4, 3.8, 3.2, 2.6, 5], aside: [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8], up: 2.9, clear: 10, ice: 1 } as const;
/**
 * From where he is looked at past the globe, for one place of his: close behind him, so that his shadow stands large over his head, and turned so that the mirror
 * that lights the globe, which shines before the same wall, stands beside the shadow and not in it. worth: how good that is.
 */
function lookFor(s: LightState, him: Spot): { eye: Point; at: Point; lens: number; worth: number } {
  const g = s.G, a = azOf(g, him), su = Math.sin(a * RAD), sv = Math.cos(a * RAD), floor = groundAt(g.u, g.v), marks = shadowOf(g, him), c = spotOf(s.C, P.C.h);
  const at = { u: him.u + su * 14, v: him.v + sv * 14, h: floor + 3.6 }, up = (p: Point, q: Point): number => Math.atan2(q.h - p.h, flat(p, q)) / RAD;
  if (marks.length) for (const x of ['u', 'v', 'h'] as const) at[x] = marks.reduce((n, m) => n + m[x], 0) / marks.length;
  let lens = 41, best: Point = { u: him.u - su * 3, v: him.v - sv * 3, h: floor + LAST.up }, worth = -1e3;
  for (const back of LAST.back) for (const aside of LAST.aside) {
    const p = { u: him.u - su * back + sv * aside, v: him.v - sv * back - su * aside, h: floor + LAST.up };
    if (flat(p, P.flower) > 3.7 || clearOfIce(p) < LAST.ice || (flat(p, g) < 9 && Math.abs(apart(azOf(p, g), a)) < 50 && flat(p, g) > 0.3)) continue;
    const mirror = apart(azOf(p, c), a), low = up(p, c), az = marks.map((m) => apart(azOf(p, m), a)), hi = marks.map((m) => up(p, m));
    let off: number = LAST.clear;
    for (let i = 0; i < az.length; i++) off = Math.min(off, Math.hypot(az[i]! - mirror, 0.7 * Math.max(0, hi[i]! - low)));
    if (mirror > Math.min(...az) && mirror < Math.max(...az)) off = Math.min(off, 2);
    const tall = Math.max(...hi) - Math.min(...hi), v = marks.length * 8 + off + 0.9 * tall - 1.6 * Math.abs(back - LAST.back[0]) - 0.3 * Math.abs(aside);
    if (v > worth && marks.every((m) => { const d = flat(p, m); return march(p, azOf(p, m), (m.h - p.h) / d, { max: d - 1.2, step: 0.4 }).on === 'sky'; })) (worth = v), (best = p), (lens = Math.max(37, Math.min(46, 17.5 + 3.2 * tall)));
  }
  return { eye: best, at, lens, worth };
}
const spotOf = (p: Spot, h: number): Point => ({ u: p.u, v: p.v, h: groundAt(p.u, p.v) + h });
/** For the last scene: where he stands between the globe and the mouth of the ring, out of the light that comes in, with all of his shadow on the wall and clear of the mirror. */
export function besideGlobe(s: LightState): Spot {
  const g = s.G, into = azOf(g, s.C), all: { p: Spot; worth: number }[] = [];
  for (let a = -32; a <= 32; a += 4)
    for (const r of [2.6, 3.1, 3.6, 4.2, 5, 5.8]) {
      const p = { u: g.u + Math.sin(a * RAD) * r, v: g.v + Math.cos(a * RAD) * r };
      if (Math.abs(apart(a, into)) * RAD * r < 0.85 || !stand(p.u, p.v, 0.3)) continue;
      const w = lookFor(s, p).worth;
      all.push({ p, worth: w > 0 ? w : -Math.abs(r - 3.6) - Math.abs(a) / 12 - 100 });
    }
  all.sort((x, y) => y.worth - x.worth);
  return all.find(({ p }) => solveLight({ ...s, him: { ...p, h: groundAt(p.u, p.v) } }).all)?.p ?? { u: g.u + 1, v: g.v + 2.6 };
}
/** From where the last scene looks at him and over his head at his shadow, inside the ring; the middle of the shadow, and the lens (degrees) in which it stands large. */
export function shadowView(s: LightState, him: Spot): { eye: Point; at: Point; lens: number } {
  const { eye, at, lens } = lookFor(s, him);
  return { eye, at, lens };
}
/** m from a place to the nearest blade. */
export function clearOfIce(p: Spot): number {
  return Math.min(...BLADES.map((b) => {
    const du = b.b.u - b.a.u, dv = b.b.v - b.a.v, t = Math.max(0, Math.min(1, ((p.u - b.a.u) * du + (p.v - b.a.v) * dv) / (du * du + dv * dv)));
    return Math.hypot(p.u - b.a.u - du * t, p.v - b.a.v - dv * t);
  }));
}
