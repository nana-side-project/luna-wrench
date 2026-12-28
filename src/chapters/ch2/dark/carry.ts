// 持つ and 置く in the dark crater: one thing at a time on his back, the small mirror or the white globe, and where it comes to stand.
// Pure sums on the plan; visit.ts does it.
import { PLAN as P, RAD, alongWay, apart, azOf, flat, groundAt, stand, type Spot } from '../../../world/dark/plan';
import { solveLight, type LightState } from '../../../world/dark/light';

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
/** For the last scene: where the globe on his back comes to stand: a step further along its light, if all seven keep theirs there. */
export function globeAt(s: LightState): Spot {
  const a = azOf(s.C, s.G) * RAD;
  for (let d = 1.4; d > 0; d -= 0.2) {
    const p = { u: s.G.u + Math.sin(a) * d, v: s.G.v + Math.cos(a) * d };
    if (fits(p, s, 'g') && solveLight({ ...s, him: null, G: { ...p, h: groundAt(p.u, p.v) + P.G.h } }).all) return p;
  }
  return { u: s.G.u, v: s.G.v };
}
/** For the last scene: where he stands between the globe and the mouth of the ring, out of the light that comes in. */
export function besideGlobe(s: LightState): Spot {
  const g = s.G, c = s.C, into = azOf(g, c);
  let best: Spot = { u: g.u + 1, v: g.v + 2.6 }, k = -1e3;
  for (let a = -32; a <= 32; a += 4)
    for (const r of [2.6, 3.1, 3.6, 4.2, 5, 5.8]) {
      const p = { u: g.u + Math.sin(a * RAD) * r, v: g.v + Math.cos(a * RAD) * r }, off = Math.abs(apart(a, into)) * RAD * r;
      if (off < 0.85 || !stand(p.u, p.v, 0.3)) continue;
      if (!solveLight({ ...s, him: { ...p, h: groundAt(p.u, p.v) } }).all) continue;
      const v = -Math.abs(r - 3.6) - Math.abs(a) / 12; // well away from the globe: his shadow on the wall is then a figure, not a cloud
      if (v > k) (k = v), (best = p);
    }
  return best;
}
