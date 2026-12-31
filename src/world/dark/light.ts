// The way of the sunlight through the dark crater, worked out anew and whole in every frame in which something moved: light takes no time.
// It knows no puzzle and no answer. It follows light from thing to thing by the same rules for all; tools/dark-solve.mjs asks the very
// same functions whether the crater keeps what the design promises. Pure: no three.js, no DOM.
import { BLADES, DOWN, PLAN as P, RAD, ROCKS, apart, azOf, flat, groundAt, inSnow, inner, type Blade, type Point, type Spot } from './plan';

/* ---------- the state: exactly what is saved ---------- */
export interface LightState {
  /** the mirror on the rim: where it sends the sun (slope: m up per m on the map) */
  A: { az: number; slope: number };
  B: { az: number };
  /** the mirror that can be carried. on: he has it on his back and looks along `az` */
  C: Spot & { az: number; free: boolean; on?: boolean };
  G: Spot & { h: number; on?: boolean };
  /** Bolt's feet: he stops light below his head */
  him?: Point | null;
}
export const START = (): LightState => ({
  A: { az: azOf(P.A, P.sunAt), slope: -P.A.h / flat(P.A, P.sunAt) },
  B: { az: P.B.az },
  C: { u: P.C.u, v: P.C.v, az: P.C.az, free: false },
  G: { u: P.G.u, v: P.G.v, h: P.G.h },
});
/** A thing that stands on the ground, at the height of its glass. */
export const at = (o: Spot, h?: number): Point => ({ u: o.u, v: o.v, h: h ?? groundAt(o.u, o.v) + P.G.h });
const heightOfC = (c: LightState['C']): Point => at(c, groundAt(c.u, c.v) + (c.on ? P.C.carried : P.C.h));

export type Thing = 'B' | 'C' | 'G' | 'M' | 'T';
interface Body extends Point {
  name: Thing;
  r: number;
}
const isThing = (s: string): s is Thing => s === 'B' || s === 'C' || s === 'G' || s === 'M' || s === 'T';
/** Everything that answers light. */
export function answering(s: LightState): Body[] {
  const c = heightOfC(s.C);
  return [{ name: 'B', ...P.B }, { name: 'C', ...c, r: P.C.r }, { name: 'G', u: s.G.u, v: s.G.v, h: s.G.h, r: s.G.on ? 0.55 : P.G.r }, { name: 'M', ...P.M }, { name: 'T', ...P.T, r: 0.8 }];
}

/* ---------- rays ---------- */
export interface Hit {
  on: Thing | 'blade' | 'snow' | 'ground' | 'wall' | 'sky' | 'him' | 'hood' | 'shade' | 'camp' | 'end';
  t: number;
  /** the blade, and whether its clear side was met */
  blade?: number;
  inner?: boolean;
  at?: Point;
}
const side = (a: Spot, b: Spot, u: number, v: number): number => (b.u - a.u) * (v - a.v) - (b.v - a.v) * (u - a.u);
interface March {
  things?: readonly Body[];
  /** only so far */
  max?: number;
  step?: number;
  him?: Point | null;
}
/** What a ray meets first. */
export function march(from: Point, az: number, slope: number, { things = [], max = 140, step = 0.2, him = null }: March = {}): Hit {
  const s = Math.sin(az * RAD), c = Math.cos(az * RAD), fu = P.flower.u, fv = P.flower.v, fr = P.flower.r + 2;
  let pu = from.u, pv = from.v;
  for (let t = step; t < max; t += step) {
    const u = from.u + s * t, v = from.v + c * t, h = from.h + slope * t;
    if (t > 0.8) {
      for (const x of things) if (Math.hypot(u - x.u, v - x.v) < x.r + P.beam * 0.7 && Math.abs(h - x.h) < x.r + P.beam) return { on: x.name, t, at: { u, v, h } };
      if (him && h < him.h + 1.7 && h > him.h - 0.2 && Math.hypot(u - him.u, v - him.v) < 0.4) return { on: 'him', t, at: { u, v, h } };
    }
    if (Math.abs(u - fu) < fr && Math.abs(v - fv) < fr) {
      for (const b of BLADES) if (h < b.top) {
        const p = side(b.a, b.b, pu, pv), q = side(b.a, b.b, u, v);
        if (p * q > 0 || p === q) continue;
        const k = p / (p - q), x = pu + (u - pu) * k, y = pv + (v - pv) * k;
        // the beam is broader than its middle: light that lies half on a clear blade is in it
        if (Math.hypot(x - b.m.u, y - b.m.v) < P.flower.wide / 2 + (inner(b, from) ? P.beam * 1.5 : 0)) return { on: 'blade', blade: b.i, inner: inner(b, from), t: t - step * (1 - k), at: { u: x, v: y, h } };
      }
      if (h < DOWN + P.flower.snow && inSnow(u, v)) return { on: 'snow', t, at: { u, v, h } };
    }
    for (const r of ROCKS) if (h < r.top && h > r.foot - 1 && Math.hypot(u - r.u, v - r.v) < r.r) return { on: r.name as Hit['on'], t, at: { u, v, h } };
    if (h < groundAt(u, v)) {
      // to a few centimetres: the bright patch must not hop while it is moved
      let a = t - step, b = t;
      for (let i = 0; i < 4; i++) {
        const m = (a + b) / 2;
        if (from.h + slope * m < groundAt(from.u + s * m, from.v + c * m)) b = m;
        else a = m;
      }
      const p = { u: from.u + s * b, v: from.v + c * b, h: from.h + slope * b };
      return { on: p.h > (p.v < P.ridge.v0 ? DOWN : 0) + 0.7 ? 'wall' : 'ground', t: b, at: p };
    }
    (pu = u), (pv = v);
  }
  return { on: 'sky', t: max, at: { u: from.u + s * max, v: from.v + c * max, h: from.h + slope * max } };
}
/** Free sight from p to q. */
export function sees(p: Point, q: Point, near = 0.3): boolean {
  const d = flat(p, q);
  return d < 0.4 || march(p, azOf(p, q), (q.h - p.h) / d, { max: d - near, step: 0.4 }).on === 'sky';
}

/* ---------- what a point of light does ---------- */
/** Share of a blade's clear face that light from p reaches. */
export function share(p: Point, b: Blade): number {
  if (!inner(b, p) || flat(p, b.m) > P.glowIce) return 0;
  let n = 0;
  for (let i = 1; i < 6; i++)
    for (let j = 0; j < 3; j++) {
      const k = i / 6;
      if (sees(p, { u: b.a.u + (b.b.u - b.a.u) * k, v: b.a.v + (b.b.v - b.a.v) * k, h: DOWN + 1 + (P.flower.top[b.i]! - 2) * (j / 2) }, 0.35)) n++;
    }
  return n / 15;
}
/** ... and how much of its height, from the tip down, light from there could reach at all. */
export function reachOf(p: Point, b: Blade, q: Spot = b.m): number {
  let n = 0;
  for (let j = 0; j < 20; j++) if (sees(p, { u: q.u, v: q.v, h: DOWN + 0.3 + ((P.flower.top[b.i]! - 0.5) * j) / 19 }, 0.35)) n++;
  return n / 20;
}
/** A lit globe there looks at the foot of the frozen mirror. */
export function glows(g: Point, c: Spot = P.C): boolean {
  const q = { u: c.u, v: c.v, h: groundAt(c.u, c.v) + 0.5 };
  return flat(g, q) < P.glow && sees(g, q, 0.4);
}

/* ---------- the whole way, at once ---------- */
/**
 * What stands round and can answer, as directions from a place: near one of them the glass turns more slowly and its height finds itself.
 * The same for the useful and the useless ones, so it tells nothing.
 */
export function targets(from: Point, s: LightState, self: Thing | 'A'): { az: number; slope: number; d: number }[] {
  const out: { az: number; slope: number; d: number }[] = [];
  const put = (x: Point, near: number): void => {
    const d = flat(from, x);
    if (d > 0.8 && sees(from, x, near)) out.push({ az: azOf(from, x), slope: (x.h - from.h) / d, d });
  };
  for (const x of answering(s)) if (x.name !== self && !(self === 'A' && x.name === 'T')) put(x, x.r + 0.3);
  for (const b of BLADES) if (inner(b, from)) put({ ...b.m, h: Math.max(DOWN + 1.3, P.flower.top[b.i]! > 10 && from.h > -5 ? b.top - 2.2 : DOWN + 1.3) }, 0.6);
  // from the rim the light also goes up and down: a tall blade then answers along all of its height that can be seen
  if (self === 'A') for (const b of BLADES) if (P.flower.top[b.i]! > 10 && inner(b, from)) for (const low of [5, 8, 11, 14]) put({ ...b.m, h: b.top - low }, 0.6);
  return out;
}
/** On the floor only left and right are his; the height finds itself: to whatever can answer within 5 degrees, else level. */
function tilt(from: Point, az: number, s: LightState, self: Thing): number {
  let best = 5, slope = 0;
  for (const x of targets(from, s, self)) {
    const off = Math.abs(apart(az, x.az));
    if (off < best) (best = off), (slope = x.slope);
  }
  return slope;
}
export interface Leg extends Hit {
  self: Thing | 'A';
  from: Point;
  az: number;
  slope: number;
}
export interface Lit {
  legs: Leg[];
  on: Set<Thing>;
  /** share of each blade that has light */
  blades: Map<number, number>;
  /** the globe is lit and looks at the frozen foot */
  thaw: boolean;
  all: boolean;
}
export function solveLight(s: LightState): Lit {
  const things = answering(s), lit: Lit = { on: new Set(), blades: new Map(), legs: [], thaw: false, all: false };
  let from: Point = P.A, az = s.A.az, slope = s.A.slope, self: Thing | 'A' = 'A';
  for (let n = 0; n < 8; n++) {
    const hit = march(from, az, slope, { things: things.filter((x) => x.name !== self), him: s.him });
    lit.legs.push({ self, from, az, slope, ...hit });
    if (hit.on === 'blade' && hit.inner) lit.blades.set(hit.blade!, Math.max(0.05, reachOf(from, BLADES[hit.blade!]!, hit.at!)));
    if (!isThing(hit.on) || lit.on.has(hit.on)) break;
    lit.on.add(hit.on);
    if (hit.on === 'G') {
      for (const b of BLADES) {
        const k = share(s.G, b);
        if (k > 0) lit.blades.set(b.i, k);
      }
      break;
    }
    if (hit.on === 'M' || hit.on === 'T') { // in at one end of the clear vein, out at the other, square to its face
      const m = hit.on === 'M';
      (from = m ? P.T : P.M), (self = m ? 'T' : 'M'), (az = m ? azOf(P.T, { u: P.rocks.end[0], v: P.rocks.end[1] }) : 300), (slope = 0);
      continue;
    }
    if (hit.on === 'C' && s.C.on) { // on his back it looks behind him, and throws the light as a mirror does: twice as fast as he turns
      const n2 = s.C.az + 180, into = az;
      (self = 'C'), (from = heightOfC(s.C)), (az = (((2 * n2 - into + 180) % 360) + 360) % 360), (slope = 0.1);
      continue;
    }
    self = hit.on;
    from = hit.on === 'B' ? P.B : heightOfC(s.C);
    az = hit.on === 'B' ? s.B.az : s.C.az;
    slope = tilt(from, az, s, hit.on);
  }
  lit.thaw = lit.on.has('C') || (lit.on.has('G') && glows(s.G, s.C));
  lit.all = [...lit.blades.values()].filter((k) => k >= 0.15).length === BLADES.length;
  return lit;
}

/* ---------- a hand on a mirror ---------- */
/**
 * deg/s at most; within `slow` degrees of anything that can answer a quarter of it; let rest within `ease` it comes to its middle.
 * On the rim the light is 60 m long and a degree is a metre: there it is slower, begins gently (`start` of its speed, all of it after
 * `full` s), and its light finds the middle of a thing from as far away as the spot of sun already touches it.
 */
export const HAND = { most: 60, power: 1.6, slow: 3, ease: 1.5, still: 0.12, rim: { most: [24, 18], power: 1.1, slow: 6, ease: 4.6, start: 0.45, full: 0.7, up: -12, down: -72 } } as const;
const push = (x: number, power: number = HAND.power): number => (Math.abs(x) < HAND.still ? 0 : Math.sign(x) * Math.min(1, Math.abs(x)) ** power);
/** A thumb never pushes quite sideways: what leans only a little the other way is not meant. */
const mostly = (a: number, b: number): number => { const m = Math.abs(a), n = Math.abs(b) * 0.35; return m <= n ? 0 : (Math.sign(a) * (m - n)) / (1 - 0.35 * Math.min(1, Math.abs(b) / m)); };
/** How fast a hand that has pushed for so long goes, 0..1. */
export const gentle = (pushed: number): number => HAND.rim.start + (1 - HAND.rim.start) * Math.min(1, pushed / HAND.rim.full);
/** One frame of turning. stick: + to the right, as he looks along the light. */
export function turned(az: number, stick: number, secs: number, near: readonly { az: number }[]): number {
  let off = 180;
  for (const x of near) if (Math.abs(apart(x.az, az)) < Math.abs(off)) off = apart(x.az, az);
  const v = push(stick), k = Math.max(0, 1 - Math.max(0, Math.abs(off) - HAND.slow * 0.55) / (HAND.slow * 0.45));
  if (!v) return (az + (Math.abs(off) < HAND.ease ? off * (1 - Math.exp(-secs * 3)) : 0) + 360) % 360;
  return (az + v * HAND.most * (1 - 0.75 * Math.min(1, k)) * secs + 360) % 360;
}
/** The mirror on the rim goes both ways: the stick moves the spot in the picture. Up and down as far as its frame lets it. */
export function turnedRim(a: LightState['A'], x: number, y: number, secs: number, near: readonly { az: number; slope: number }[], pushed: number = HAND.rim.full): LightState['A'] {
  const R = HAND.rim, el = Math.atan(a.slope) / RAD;
  let off = 180, da = 0, de = 0;
  for (const t of near) {
    const p = apart(t.az, a.az) * Math.cos(el * RAD), q = Math.atan(t.slope) / RAD - el, d = Math.hypot(p, q);
    if (d < off) (off = d), (da = apart(t.az, a.az)), (de = q);
  }
  const vx = push(mostly(x, y), R.power), vy = push(mostly(y, x), R.power), slow = gentle(pushed) * (0.5 + 0.5 * Math.min(1, off / R.slow)), ease = !vx && !vy && off < R.ease ? 1 - Math.exp(-secs * 3) : 0;
  const az = a.az + (vx * R.most[0] * slow * secs) / Math.max(0.35, Math.cos(el * RAD)) + da * ease, to = Math.max(R.down, Math.min(R.up, el + vy * R.most[1] * slow * secs + de * ease));
  return { az: (az + 360) % 360, slope: Math.tan(to * RAD) };
}
