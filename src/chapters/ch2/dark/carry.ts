// 持つ and 置く in the dark crater: one thing at a time on his back, the small mirror or the white globe, and where it comes to stand.
// Pure sums on the plan; visit.ts does it.
import { BLADES, PLAN as P, RAD, alongWay, apart, azOf, flat, groundAt, stand, type Point, type Spot } from '../../../world/dark/plan';
import { march, solveLight, type LightState } from '../../../world/dark/light';

export type Load = 'c' | 'g';
/** m before him, and degrees to his right, so that he does not hide it; m to a beam within which it slides into it; m to the next thing. */
const PUT = { out: 1.25, aside: 26, slide: 2, apart: 1.35, steep: 0.35, steeper: 0.5 } as const;

const FAR = { u: 1e4, v: 1e4 };
/** The light as it runs without him and without what he carries. */
const bare = (s: LightState, load: Load): LightState => ({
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
/** What of his shadow falls on the wall, from the tip of his left elbow to the hand he lifts: m to his right, m over the ground; and where each comes to lie. */
const FIGURE: readonly (readonly [number, number])[] = [[-0.75, 0.9], [-0.5, 1.7], [0, 2], [0.5, 1.7], [0.75, 2], [0.95, 2.2]];
function shadowOf(g: Point, him: Spot): Point[] {
  const a = azOf(g, him) * RAD, r = flat(g, him), h = groundAt(him.u, him.v), out: Point[] = [];
  for (const [x, y] of FIGURE) {
    const at = Math.atan2(x, r), hit = march(g, a / RAD + at / RAD, (h + y - g.h) / Math.hypot(r, x), { max: 60 });
    if (hit.at && hit.on !== 'blade' && hit.on !== 'snow' && hit.on !== 'sky') out.push(hit.at);
  }
  return out;
}
/** For the last scene: where he stands between the globe and the mouth of the ring, out of the light that comes in, with all of his shadow on the wall. */
export function besideGlobe(s: LightState): Spot {
  const g = s.G, c = s.C, into = azOf(g, c);
  let best: Spot = { u: g.u + 1, v: g.v + 2.6 }, k = -1e3;
  for (let a = -32; a <= 32; a += 4)
    for (const r of [2.6, 3.1, 3.6, 4.2, 5, 5.8]) {
      const p = { u: g.u + Math.sin(a * RAD) * r, v: g.v + Math.cos(a * RAD) * r }, off = Math.abs(apart(a, into)) * RAD * r;
      if (off < 0.85 || !stand(p.u, p.v, 0.3)) continue;
      if (!solveLight({ ...s, him: { ...p, h: groundAt(p.u, p.v) } }).all) continue;
      // well away from the globe: his shadow on the wall is then a figure, not a cloud; and none of it on the ice beside the mouth
      const v = shadowOf(g, p).length * 6 - Math.abs(r - 3.6) - Math.abs(a) / 12;
      if (v > k) (k = v), (best = p);
    }
  return best;
}
/** From where the last scene looks past the globe and past him at his shadow, inside the ring: m behind the globe, m aside, m up; and the middle of the shadow. */
export function shadowView(s: LightState, him: Spot): { eye: Point; at: Point } {
  const g = s.G, a = azOf(g, him) * RAD, bu = -Math.sin(a), bv = -Math.cos(a), marks = shadowOf(g, him), floor = groundAt(g.u, g.v);
  const far = { u: him.u - bu * 14, v: him.v - bv * 14, h: floor + 3.6 };
  if (marks.length) for (const x of ['u', 'v', 'h'] as const) far[x] = marks.reduce((n, m) => n + m[x], 0) / marks.length;
  let best: Point = { u: g.u + bv * 0.9, v: g.v - bu * 0.9, h: floor + 2.9 }, k = -1e3;
  for (let back = 0.4; back < 4.7; back += 0.6)
    for (let aside = -2.4; aside <= 2.41; aside += 0.3) {
      const p = { u: g.u + bu * back + bv * aside, v: g.v + bv * back - bu * aside, h: floor + 2.9 };
      if (flat(p, P.flower) > 3.7 || flat(p, him) < 3 || Math.abs(aside) < 0.6) continue;
      const seen = marks.filter((m) => { const d = flat(p, m); return march(p, azOf(p, m), (m.h - p.h) / d, { max: d - 1.2, step: 0.4 }).on === 'sky'; }).length;
      const clear = Math.min(9, Math.abs(apart(azOf(p, him), azOf(p, far)))), v = seen * 2 + clear * 0.35 + back * 0.5 - Math.abs(aside) * 0.3;
      if (v > k) (k = v), (best = p);
    }
  return { eye: best, at: far };
}
/** m from a place to the nearest blade. */
export function clearOfIce(p: Spot): number {
  return Math.min(...BLADES.map((b) => {
    const du = b.b.u - b.a.u, dv = b.b.v - b.a.v, t = Math.max(0, Math.min(1, ((p.u - b.a.u) * du + (p.v - b.a.v) * dv) / (du * du + dv * dv)));
    return Math.hypot(p.u - b.a.u - du * t, p.v - b.a.v - dv * t);
  }));
}
