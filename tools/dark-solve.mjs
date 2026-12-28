// node tools/dark-solve.mjs [map]: the light of the new dark crater (docs/design/dark-crater.md), worked out on paper.
// It holds the same places as the design. Every light path is marched through a simple shape of the ground (no three.js, no browser).
// Prints what it finds and ends with exit code 1 if anything the design promises does not hold. `map` draws the ground as text.
//
// Frame D: u = m east, v = m north, h = m over the upper floor. D(u, v) = L(u - 6, v - 23.2) of areas/south.ts, so mirror A stays
// where it is in the world and the crater grows to the south. h 0 = world y -34. Azimuths: degrees from north, clockwise.

/* ================================================================ the plan */
export const PLAN = {
  floor: { u: 0, v: -11, a: 44, b: 40 }, wallDeg: 65,
  bowl: { u: 3, v: -33.5, a: 30, b: 16.5, h: -12, sideDeg: 80 },
  ridge: { v0: -10, v1: -14, top: 6, dip: { u: -2, half: 3, top: 3.2 } },
  /** rim over the upper floor: the world height of today's rim (the floor lies 21 m deeper), in the south-east up to 4 m more */
  rimAz: [0, 30, 50, 75, 100, 125, 150, 180, 210, 235, 255, 280, 310, 340],
  rimH: [36, 37, 39, 45, 53, 65, 69, 69, 68, 61, 53, 45, 39, 36],
  rimBand: { u0: 3, u1: 13.5, v0: 45.6, v1: 49.8, h: 36 },
  A: { u: 12, v: 46, h: 38, r: 0.9 },
  B: { u: -6, v: 6, h: 1.6, r: 0.7 },
  /** the frozen mirror: only its foot is in the ice */
  C: { u: -22, v: -8.5, h: 1.3, r: 0.5 },
  /** the white globe at the old camp; on his back it rides over his head */
  G: { u: -34, v: -2, h: 1.3, r: 0.35, carried: 2.3 },
  M: { u: 15, v: 1, h: 0.7, r: 0.8 },
  T: { u: 25, v: -22.5, h: -10.7 },
  flower: { u: 3, v: -35, r: 5, wide: 3, az: [40, 87, 133, 180, 227, 273, 320], top: [4.5, 5, 5, 24, 5, 5, 4.5], snow: 2.5 },
  /** u, v, radius, height over its foot */
  rocks: { hood: [14.6, 4.6, 2, 4], shade: [-18.2, -4.8, 2.4, 5.5], camp: [-26, -6.5, 2.2, 5], end: [-17, -24.5, 2.6, 5.5] },
  /** ways cut into the rock: points with heights, half width */
  slide: { pts: [[-34, -7, 0], [-21, -27.5, -12]], half: 2.5 },
  cleft: { pts: [[33, -5, 0], [39, -15, -4.5], [31, -28, -12]], half: 2 },
  up: { pts: [[37, 8, 0], [33, 26, 14.5], [13, 47.5, 36]], half: 2.2 },
  chute: { pts: [[7.5, 45.4, 36], [1, 25, 0]], half: 6 },
  run: 7.8, load: 0.8, glow: 12, glowIce: 25, beam: 0.35,
};
const P = PLAN, RAD = Math.PI / 180, DOWN = P.bowl.h;
const hyp = Math.hypot, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), apart = (a, b) => ((a - b + 540) % 360) - 180;
const azOf = (p, q) => (Math.atan2(q.u - p.u, q.v - p.v) / RAD + 360) % 360, flat = (p, q) => hyp(q.u - p.u, q.v - p.v);

/* ================================================================ the ground */
const rim = (az) => {
  const A = P.rimAz, n = A.length;
  let i = n - 1;
  while (i > 0 && A[i] > az) i--;
  const a0 = A[i], a1 = i === n - 1 ? 360 : A[i + 1], t = (az - a0) / (a1 - a0), s = t * t * (3 - 2 * t);
  return P.rimH[i] + (P.rimH[(i + 1) % n] - P.rimH[i]) * s;
};
/** m outside an ellipse (negative: inside), good near its edge */
const outside = (e, u, v) => { const x = u - e.u, y = v - e.v, k = hyp(x / e.a, y / e.b); return k < 1e-6 ? -e.b : hyp(x, y) * (1 - 1 / k); };
function onWay(w, u, v) {
  let best = null;
  for (let i = 0; i + 1 < w.pts.length; i++) {
    const [au, av, ah] = w.pts[i], [bu, bv, bh] = w.pts[i + 1], du = bu - au, dv = bv - av, t = clamp(((u - au) * du + (v - av) * dv) / (du * du + dv * dv), 0, 1), d = hyp(u - au - du * t, v - av - dv * t);
    if (d <= w.half && (!best || d < best.d)) best = { d, h: ah + (bh - ah) * t };
  }
  return best;
}
function shape(u, v) {
  for (const w of [P.slide, P.cleft, P.up, P.chute]) { if (w === P.chute && v >= P.chute.pts[0][1]) continue; const q = onWay(w, u, v); if (q) return q.h; }
  const b = P.rimBand;
  if (u >= b.u0 - 1 && u <= b.u1 + 1 && v >= b.v0 && v <= b.v1 + 8) return b.h;
  const out = outside(P.floor, u, v);
  if (out > 0) return Math.min(rim(azOf(P.floor, { u, v })), out * Math.tan(P.wallDeg * RAD) + (v < P.ridge.v0 ? P.ridge.top : 0));
  const k = outside(P.bowl, u, v);
  if (k <= 0) return DOWN;
  if (v > P.ridge.v0) return 0;
  const d = P.ridge.dip, top = v > P.ridge.v1 - 2 && Math.abs(u - d.u) < d.half ? d.top : P.ridge.top;
  return Math.min(top, DOWN + k * Math.tan(P.bowl.sideDeg * RAD));
}
/** the same, from a table of quarter metres: the rays ask some hundred million times */
const Q = 0.25, GN = 1000, table = new Float32Array(GN * GN).fill(NaN);
export function ground(u, v) {
  const i = Math.round((u + 125) / Q), j = Math.round((v + 125) / Q);
  if (i < 0 || j < 0 || i >= GN || j >= GN) return shape(u, v);
  const k = j * GN + i, h = table[k];
  return h === h ? h : (table[k] = shape(i * Q - 125, j * Q - 125));
}
const rocks = Object.entries(P.rocks).map(([name, [u, v, r, h]]) => ({ name, u, v, r, foot: ground(u, v), top: ground(u, v) + h }));

/* ================================================================ the flower */
const F = P.flower, FC = { u: F.u, v: F.v, h: DOWN + P.G.h };
const blades = F.az.map((az, i) => {
  const s = Math.sin(az * RAD), c = Math.cos(az * RAD), m = { u: F.u + F.r * s, v: F.v + F.r * c };
  return { i, az, m, a: { u: m.u - 1.5 * c, v: m.v + 1.5 * s }, b: { u: m.u + 1.5 * c, v: m.v - 1.5 * s }, top: DOWN + F.top[i], inner: (p) => (p.u - m.u) * -s + (p.v - m.v) * -c > 0 };
});
const side = (a, b, c) => (b.u - a.u) * (c.v - a.v) - (b.v - a.v) * (c.u - a.u);
const MOUTH = (() => { const half = (Math.atan2(1.5, F.r) / RAD); return [F.az.at(-1) - 360 + half, F.az[0] - half]; })(); // free of ice, seen from the middle
/** old snow grown up between the blades: nothing low gets into the ring but through the mouth */
const inSnow = (u, v) => { const r = hyp(u - F.u, v - F.v); if (r < F.r + 0.25 || r > F.r + 1.5) return false; const a = apart(azOf(F, { u, v }), 0); return a < MOUTH[0] || a > MOUTH[1]; };

/* ================================================================ rays */
/** What a ray meets first. to: only up to that point. skip: names of things that do not count. Returns {on, t, p, blade?, inner?} */
function march(from, az, slope, things = [], max = 140, skip = [], step = 0.2) {
  const s = Math.sin(az * RAD), c = Math.cos(az * RAD);
  let pu = from.u, pv = from.v, ph = from.h;
  for (let t = step; t < max; t += step) {
    const u = from.u + s * t, v = from.v + c * t, h = from.h + slope * t;
    for (const x of things) if (!skip.includes(x.name) && hyp(u - x.u, v - x.v) < x.r + P.beam * 0.7 && Math.abs(h - x.h) < x.r + P.beam && t > 0.8) return { on: x.name, t };
    if (hyp(u - F.u, v - F.v) < F.r + 2) for (const b of blades) {
      const p = { u: pu, v: pv }, q = { u, v };
      if (h < b.top && side(p, q, b.a) * side(p, q, b.b) < 0 && side(b.a, b.b, p) * side(b.a, b.b, q) <= 0) return { on: 'blade', blade: b.i, inner: b.inner(from), t, h, u, v };
    }
    if (h < DOWN + F.snow && inSnow(u, v)) return { on: 'snow', t };
    for (const r of rocks) if (h < r.top && hyp(u - r.u, v - r.v) < r.r) return { on: r.name, t };
    if (h < ground(u, v)) return { on: ground(u, v) > 0.5 && v > P.floor.v ? 'wall' : 'ground', t };
    (pu = u), (pv = v), (ph = h);
  }
  return { on: 'sky', t: max };
}
/** Free sight from p to q. */
function sees(p, q, near = 0.3, skip = []) {
  const d = flat(p, q);
  if (d < 0.4) return true;
  const hit = march(p, azOf(p, q), (q.h - p.h) / d, [], d - near, skip, 0.4);
  return hit.on === 'sky';
}

/* ================================================================ the rules of light */
const at = (o, h) => ({ u: o.u, v: o.v, h: h ?? ground(o.u, o.v) + 1.3 });
/** the state of things: exactly what would be saved */
export const START = () => ({ A: { az: azOf(P.A, P.B), slope: (P.B.h - P.A.h) / flat(P.A, P.B) }, B: { az: azOf(P.B, P.G) }, C: { ...P.C, az: 20, free: false }, G: { ...P.G } });
/** everything that answers light, the same rules for each */
function answering(s) {
  return [{ name: 'B', ...P.B }, { name: 'C', ...at(s.C), r: P.C.r }, { name: 'G', u: s.G.u, v: s.G.v, h: s.G.h, r: P.G.r }, { name: 'M', ...P.M }, { name: 'T', ...P.T, r: 0.8 }];
}
/** On the floor only left and right are his; the height finds itself: to whatever can answer within 5 degrees, else level. */
function tilt(from, az, things, self) {
  let best = 5, slope = 0;
  const all = [...things.filter((x) => x.name !== self), ...blades.map((b) => ({ ...b.m, h: Math.max(DOWN + 1.3, b.i === 3 && from.h > -5 ? b.top - 2.2 : DOWN + 1.3) }))];
  for (const x of all) { const d = flat(from, x), off = Math.abs(apart(az, azOf(from, x))); if (d > 0.8 && off < best && sees(from, x, x.r ? x.r + 0.3 : 0.6)) (best = off), (slope = (x.h - from.h) / d); }
  return slope;
}
/** One frame: the whole way of the sun, at once. */
export function solveLight(s) {
  const things = answering(s), lit = { on: new Set(), blades: new Map(), legs: [] };
  let from = P.A, az = s.A.az, slope = s.A.slope, self = 'A';
  for (let n = 0; n < 8; n++) {
    const hit = march(from, az, slope, things.filter((x) => x.name !== self));
    lit.legs.push({ self, az, slope, ...hit });
    if (hit.on === 'blade' && hit.inner) { const b = blades[hit.blade]; lit.blades.set(b.i, Math.max(0.05, reachOf(from, b, hit))); }
    if (lit.on.has(hit.on) || !['B', 'C', 'G', 'M', 'T'].includes(hit.on)) break;
    lit.on.add(hit.on);
    if (hit.on === 'G') { for (const b of blades) { const k = share(at(s.G, s.G.h), b); if (k > 0) lit.blades.set(b.i, k); } break; }
    if (hit.on === 'M' || hit.on === 'T') { // in at one end of the clear vein, out at the other, square to its face
      const out = hit.on === 'M' ? P.T : P.M;
      (from = out), (self = hit.on === 'M' ? 'T' : 'M'), (az = hit.on === 'M' ? azOf(P.T, { u: P.rocks.end[0], v: P.rocks.end[1] }) : 300), (slope = 0);
      continue;
    }
    self = hit.on;
    from = hit.on === 'B' ? P.B : at(s.C);
    az = hit.on === 'B' ? s.B.az : s.C.az;
    slope = tilt(from, az, things, self);
  }
  lit.thaw = lit.on.has('G') && glows(s.G);
  lit.all = [...lit.blades.values()].filter((k) => k >= 0.15).length === 7;
  return lit;
}
/** share of a blade's clear inner face that a point of light reaches */
function share(p, b) {
  if (!b.inner(p) || hyp(p.u - b.m.u, p.v - b.m.v) > P.glowIce) return 0;
  let n = 0;
  for (let i = 1; i < 6; i++) for (let j = 0; j < 3; j++) {
    const k = i / 6, q = { u: b.a.u + (b.b.u - b.a.u) * k, v: b.a.v + (b.b.v - b.a.v) * k, h: DOWN + 1 + (F.top[b.i] - 2) * (j / 2) };
    if (sees(p, q, 0.35)) n++;
  }
  return n / 15;
}
/** ... and how much of its height a mirror could light at all */
function reachOf(p, b, q = b.m) { let n = 0; for (let j = 0; j < 20; j++) if (sees(p, { u: q.u, v: q.v, h: DOWN + 0.3 + ((F.top[b.i] - 0.5) * j) / 19 }, 0.35)) n++; return n / 20; }
/** a lit globe there frees the foot of mirror C */
const glows = (g) => { const q = { u: P.C.u, v: P.C.v, h: 0.5 }; return hyp(g.u - q.u, g.v - q.v) < P.glow && sees(at(g, g.h), q, 0.4); };

/* ================================================================ where he may walk, and how long it takes */
const CELL = 1, U0 = -48, V0 = -52, NU = 100, NV = 104, key = (i, j) => j * NU + i, cu = (i) => U0 + i * CELL, cv = (j) => V0 + j * CELL;
const free = new Uint8Array(NU * NV);
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  const u = cu(i), v = cv(j), b = P.rimBand;
  const way = onWay(P.slide, u, v) || onWay(P.cleft, u, v) || onWay(P.up, u, v), up = outside(P.floor, u, v) < -0.9 && v > P.ridge.v0 + 0.8, low = outside(P.bowl, u, v) < -0.9, top = u >= b.u0 && u <= b.u1 && v >= b.v0 + 0.4 && v <= b.v1;
  const solid = rocks.some((r) => hyp(u - r.u, v - r.v) < r.r + 0.55) || (low && inSnow(u, v)) || (low && blades.some((x) => hyp(u - x.m.u, v - x.m.v) < 1.6));
  if ((way || up || low || top) && !solid) free[key(i, j)] = 1;
}
/** seconds from a place to everywhere: running, the slide and the leap from the rim one way only */
function secsFrom(p, speed = P.run) {
  const T = new Float64Array(NU * NV).fill(1e9), start = nearest(p), q = new Map([[0, [start]]]);
  T[start] = 0;
  const put = (k, t) => { if (t < T[k] - 1e-9) { T[k] = t; const b = Math.floor(t * 5); (q.get(b) ?? q.set(b, []).get(b)).push(k); } };
  for (let b = 0; b < 1000; b++) for (const k of q.get(b) ?? []) {
    if (Math.floor(T[k] * 5) !== b) continue;
    const i = k % NU, j = (k - i) / NU, h = ground(cu(i), cv(j));
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const a = i + di, c = j + dj;
      if ((!di && !dj) || a < 0 || c < 0 || a >= NU || c >= NV || !free[key(a, c)]) continue;
      if (Math.max(Math.abs(di), Math.abs(dj)) === 2 && (di % 2 === 0) && (dj % 2 === 0)) continue;
      const d = hyp(di, dj) * CELL, rise = ground(cu(a), cv(c)) - h, icy = onWay(P.slide, cu(i), cv(j)) && h < -0.5 && h > -11.5;
      if (Math.abs(rise) > d * 1.05 + 0.35 || (icy && rise > 0)) continue;
      put(key(a, c), T[k] + d / (icy ? 8 : speed));
    }
    if (cv(j) < P.rimBand.v0 + 1.6 && h > 35.5) put(nearest({ u: 2, v: 22 }), T[k] + 6.5); // the leap down the dust
  }
  return T;
}
function nearest(p) { let best = -1, d = 1e9; for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) if (free[key(i, j)]) { const e = hyp(cu(i) - p.u, cv(j) - p.v); if (e < d) (d = e), (best = key(i, j)); } return best; }

/* ================================================================ what the design promises */
let bad = 0;
const n1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const say = (ok, what, found = '') => { if (!ok) bad++; console.log(`${ok ? '  ok ' : 'FAIL '} ${what}${found === '' ? '' : ': ' + found}`); };
const head = (t) => console.log('\n' + t);
const cells = (test) => { const out = []; for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) if (free[key(i, j)]) { const p = { u: cu(i), v: cv(j) }; if (test(p)) out.push(p); } return out; };
/** widest unbroken run of angles that pass, in degrees */
function windowOf(test, step = 0.1) { let best = 0, run = 0, all = 0; for (let a = 0; a < 720; a += step) { if (test(a % 360)) { run += step; if (a < 360) all += step; } else run = 0; best = Math.max(best, run); } return { best: Math.min(best, 360), all }; }
const box = (ps) => (ps.length ? `u ${Math.min(...ps.map((p) => p.u))}..${Math.max(...ps.map((p) => p.u))}, v ${Math.min(...ps.map((p) => p.v))}..${Math.max(...ps.map((p) => p.v))}` : '-');

function report() {
  const s0 = START(), first = solveLight(s0);
  const with_ = (f) => { const s = START(); f(s); return s; };

  head('1  As he finds it');
  say(first.on.has('B') && first.on.has('G') && first.blades.size === 0, 'sun -> A -> B -> white globe, nothing else', [...first.on].join(' '));
  say(!first.thaw, 'the globe in its first place does not free mirror C');

  head('2  The rim: mirror A as a searchlight');
  const aTo = (q) => ({ az: azOf(P.A, q), slope: (q.h - P.A.h) / flat(P.A, q) });
  const lightA = (az, slope) => march(P.A, az, slope, answering(s0));
  for (const [n, q] of [['B', P.B], ['the globe at the camp', P.G]]) say(lightA(...Object.values(aTo(q))).on === (n === 'B' ? 'B' : 'G'), `A reaches ${n}`);
  for (const [n, q] of [['the clear knob M', P.M], ['mirror C in its pocket', P.C]]) say(!['M', 'C'].includes(lightA(...Object.values(aTo(q))).on), `A cannot reach ${n}`, 'stopped by ' + lightA(...Object.values(aTo(q))).on);
  const kinds = {}, bladesA = new Set();
  let total = 0;
  for (let az = 120; az <= 250; az += 1) for (let el = -75; el <= 15; el += 1) { const h = lightA(az, Math.tan(el * RAD)); total++; const k = h.on === 'blade' ? (h.inner ? 'blade' : 'crust') : h.on; kinds[k] = (kinds[k] ?? 0) + 1; if (k === 'blade') bladesA.add(h.blade); }
  say(bladesA.size === 1 && bladesA.has(3), 'from the rim exactly one blade answers, the tall south one', `${kinds.blade} of ${total} settings, ${n1(100 * reachOf(P.A, blades[3]))} % of its height`);
  const bw = windowOf((a) => lightA(a, aTo(P.B).slope).on === 'B');
  console.log(`      window for A -> B: ${n1(bw.best)} deg (at ${n1(flat(P.A, P.B))} m on the map)`);

  head('3  Mirror B, all the way round');
  const seen = [], lightB = (a) => solveLight(with_((s) => (s.B.az = a)));
  const names = {};
  for (let a = 0; a < 360; a += 0.5) { const l = lightB(a), leg = l.legs[1] ?? l.legs[0], n = leg.on === 'blade' ? 'the tip of the south blade' : leg.on; if (seen.at(-1) !== n) seen.push(n); (names[n] ??= []).push(a); }
  console.log('      clockwise from north: ' + seen.join(' | '));
  const vein = windowOf((a) => lightB(a).on.has('M')), moon = windowOf((a) => lightB(a).on.has('G')), tip = windowOf((a) => lightB(a).legs[1].blade === 3);
  say(vein.best > 2.5, 'window for the knob', `${n1(vein.best)} deg; a hand that stops anywhere hits it with ${n1((100 * vein.all) / 360)} %`);
  say(moon.best > 2, 'window for the globe at the camp', `${n1(moon.best)} deg, ${n1((100 * moon.all) / 360)} %`);
  say(tip.best > 2, 'window for the black tip', `${n1(tip.best)} deg; ${n1(100 * reachOf(P.B, blades[3]))} % of its height`);
  say(names['the tip of the south blade'][0] > 100 && Math.min(...names.M) < Math.min(...names['the tip of the south blade']), 'turning from the globe over the south, he meets the tip before the knob', `globe ${azOf(P.B, P.G).toFixed(0)}, tip ${azOf(P.B, F).toFixed(0)}, knob ${azOf(P.B, P.M).toFixed(0)}`);
  const v0 = lightB(azOf(P.B, P.M));
  console.log(`      of the clear vein ${n1((flat(P.M, P.T) * (P.M.v - P.ridge.v0)) / (P.M.v - P.T.v))} m of ${n1(flat(P.M, P.T))} m lie open in the upper floor`);
  say(v0.legs.at(-1).on === 'end' && v0.blades.size === 0, 'light in the knob crosses the bowl to the boulder and touches no blade', v0.legs.map((l) => l.on).join(' -> '));
  const push = (deg) => deg / (60 * 0.25);
  console.log(`      with the stick held over, the slow zone gives ${push(vein.best).toFixed(2)} s on the knob, ${push(tip.best).toFixed(2)} s on the tip`);
  const other = cells((p) => p.v > -9 && p.v < 26).filter((p) => { const c = at(p); return march(c, azOf(c, P.M), (P.M.h - c.h) / Math.max(1, flat(c, P.M)), [{ name: 'M', ...P.M }], 60).on === 'M'; });
  console.log(`      the knob can also be reached by way of mirror C from ${other.length} m2 of the upper floor`);

  head('4  A light to be stood up: freeing mirror C');
  const viaB = cells((p) => p.v > -10 && glows({ ...p, h: 1.3 }) && sees(P.B, at(p, 1.3), 0.5)), viaA = cells((p) => p.v > -10 && glows({ ...p, h: 1.3 }) && sees(P.A, at(p, 1.3), 0.5));
  say(viaB.length > 60, 'places where the globe has light from B and looks into the pocket', `${viaB.length} m2, ${box(viaB)}`);
  say(viaA.length > 30, '... with light straight from A instead', `${viaA.length} m2`);
  let along = 0;
  const L = flat(P.B, P.G);
  for (let t = 1; t < L; t += 0.1) { const p = { u: P.B.u + ((P.G.u - P.B.u) * t) / L, v: P.B.v + ((P.G.v - P.B.v) * t) / L, h: P.G.carried }; if (glows(p)) along += 0.1; }
  say(along > 5, 'carried along the light he finds, the globe looks into the pocket by itself for', `${n1(along)} m (${n1(along / (P.run * P.load))} s of running)`);
  const bg = viaB.map((p) => windowOf((a) => lightTo(p, a), 0.2).best);
  function lightTo(p, a) { const g = { name: 'G', ...at(p, 1.3), r: P.G.r }; return march(P.B, a, (g.h - P.B.h) / flat(P.B, g), [g]).on === 'G'; }
  say(Math.min(...bg) > 1.7, 'window for turning B to it', `${n1(Math.min(...bg))} to ${n1(Math.max(...bg))} deg`);
  say(!sees(P.B, { ...P.C, h: 1.3 }, 0.5) && !sees(P.A, { ...P.C, h: 1.3 }, 0.5), 'no mirror can shine into the pocket itself');
  const alone = cells((p) => p.v > -10 && glows({ ...p, h: 1.3 }));
  console.log(`      ${alone.length} m2 look into the pocket at all; ${alone.length - new Set([...viaA, ...viaB].map((p) => p.u + ',' + p.v)).size} of them have no light from A or B`);

  head('5  Carrying the mirror into the light, in the bowl');
  const withC = (p, az, g) => with_((s) => { s.B.az = azOf(P.B, P.M); s.C = { ...p, az, free: true }; if (g) s.G = { ...g, h: ground(g.u, g.v) + 1.3 }; else s.G = { u: -34, v: 2, h: 1.3 }; });
  const E = { u: P.rocks.end[0], v: P.rocks.end[1] }, len = flat(P.T, E) - P.rocks.end[2], spots = [];
  for (let t = 1; t < len; t += 0.5) spots.push({ u: P.T.u + ((E.u - P.T.u) * t) / flat(P.T, E), v: P.T.v + ((E.v - P.T.v) * t) / flat(P.T, E) });
  const good = spots.filter((p) => sees(at(p), FC, 0.4));
  say(good.length * 0.5 > 9, 'metres of the light in the bowl from which the middle of the flower is seen', `${n1(good.length * 0.5)} of ${n1(len)} m, u ${n1(Math.min(...good.map((p) => p.u)))}..${n1(Math.max(...good.map((p) => p.u)))}`);
  const reach = spots.map((p) => { const set = new Set(); let most = 0; for (let a = 0; a < 360; a += 1) { const l = solveLight(withC(p, a)); for (const [b, k] of l.blades) if (k > 0) set.add(b); most = Math.max(most, l.blades.size); } return { p, set, most }; });
  say(Math.max(...reach.map((r) => r.most)) === 1, 'without the globe one blade answers at a time, never two');
  const span = good.map((g) => reach.find((r) => r.p === g).set.size), all = new Set(reach.flatMap((r) => [...r.set]));
  say(Math.min(...span) >= 2 && all.size === 7, 'different blades found by turning', `${Math.min(...span)} to ${Math.max(...span)} from one good place, ${all.size} from all of them`);

  head('6  A light in the middle of the flower');
  const ring = [], bare = [];
  for (let u = -28; u <= 34; u += 0.5) for (let v = -48; v <= -14; v += 0.5) {
    if (outside(P.bowl, u, v) > -0.6 || inSnow(u, v)) continue;
    const g = { u, v, h: DOWN + 1.3 }, k = blades.map((b) => share(g, b));
    if (k.every((x) => x >= 0.15)) ring.push(g);
  }
  say(ring.length > 40, 'places where a lit globe wakes all seven', `${n1(ring.length / 4)} m2, up to ${n1(Math.max(...ring.map((g) => flat(g, F))))} m from the middle, ${ring.filter((g) => flat(g, F) > F.r).length ? 'some' : 'none'} outside the ring`);
  for (const p of spots) { const n = blades.filter((b) => share(at(p, DOWN + 1.3), b) >= 0.15).length; bare.push(n); }
  say(Math.max(...bare) < 7, 'the globe in the light of the bowl, without mirror C, wakes at most', `${Math.max(...bare)} blades`);
  const win = good.map((p) => windowOf((a) => solveLight(withC(p, a, FC)).all, 0.2));
  say(Math.min(...win.map((w) => w.best)) > 2.5, 'window for the last turn', `${n1(Math.min(...win.map((w) => w.best)))} to ${n1(Math.max(...win.map((w) => w.best)))} deg; stopping anywhere: ${n1((100 * Math.max(...win.map((w) => w.all))) / 360)} %`);
  const walkIn = [];
  for (let t = 0; t < 10; t += 0.25) { const p = { u: F.u, v: F.v + t, h: DOWN + P.G.carried }; if (blades.every((b) => share(p, b) >= 0.15)) walkIn.push(t); }
  say(walkIn.length > 4, 'carried in on his back it wakes all seven from', `${n1(Math.max(...walkIn))} m before the middle`);

  head('7  Ways round it: can the end be had without one of the thoughts?');
  const core = ring.filter((_, i) => i % 5 === 0);
  say(!core.some((g) => sees(P.A, g, 0.5) || sees(P.B, g, 0.5)), 'no straight way from A or B to a globe that wakes all seven');
  const off = Math.min(...ring.flatMap((g) => spots.map((p) => flat(p, g))));
  say(off > 2.5, 'the light in the bowl passes every such place by at least', n1(off) + ' m');
  const everywhere = cells(() => true), skipVein = [], skipB = [];
  for (const p of everywhere) {
    const c = at(p), hasB = sees(P.B, c, 0.6), hasA = sees(P.A, c, 0.6);
    if (!hasA && !hasB) continue;
    if (core.some((g) => sees(c, g, 0.5))) skipVein.push(p);
    if (hasA && march(c, azOf(c, P.M), (P.M.h - c.h) / Math.max(1, flat(c, P.M)), [{ name: 'M', ...P.M }], 60).on === 'M') skipB.push(p);
  }
  say(skipVein.length === 0, 'no place for mirror C with light from A or B that sees into the flower: the vein is needed', skipVein.length ? `${skipVein.length} m2, ${box(skipVein)}` : `${everywhere.length} m2 tried`);
  console.log(`      a clever way that stays: A -> C -> knob without B, from ${skipB.length} m2 (but then C is not in the bowl, so the end still needs B)`);
  say(Math.max(...reach.map((r) => r.most)) === 1 && Math.max(...bare) < 7 && off > 2.5 && !skipVein.length, 'so globe, mirror C and vein are all three needed');

  head('8  Any order');
  const deeds = { vein: (s) => (s.B.az = azOf(P.B, P.M)), mirror: (s) => { const p = good[good.length >> 1]; s.C = { ...p, az: azOf(p, FC), free: true }; }, globe: (s) => (s.G = { ...FC }) };
  const orders = [['vein', 'mirror', 'globe'], ['vein', 'globe', 'mirror'], ['mirror', 'vein', 'globe'], ['mirror', 'globe', 'vein'], ['globe', 'vein', 'mirror'], ['globe', 'mirror', 'vein']];
  say(orders.every((o) => { const s = START(); return o.every((d, i) => { deeds[d](s); return solveLight(s).all === (i === 2); }); }), 'all six orders of vein, mirror and globe end in light, and only with the third');
  console.log('      (mirror C must have been freed before: the one fixed "first this, then that" of the crater)');

  head('9  Blind luck');
  let hits = 0, N = 20000, seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, low = cells((p) => p.v < -14 && ground(p.u, p.v) < -11);
  for (let i = 0; i < N; i++) { const s = START(); s.B.az = rnd() * 360; const p = low[Math.floor(rnd() * low.length)], g = low[Math.floor(rnd() * low.length)]; s.C = { ...p, az: rnd() * 360, free: true }; s.G = { ...g, h: DOWN + 1.3 }; if (solveLight(s).all) hits++; }
  say(hits / N < 0.001, 'everything put down and turned at random in the right places', `${hits} of ${N} are solved`);
  let turns = 0;
  for (let a = 0; a < 360; a += 1) if (solveLight(with_((s) => (s.B.az = a))).all || solveLight(with_((s) => (s.C.az = a))).all || solveLight(with_((s) => (s.B.az = a))).thaw) turns++;
  say(turns === 0, 'one turn of one mirror from the start solves', turns ? turns + ' settings' : 'nothing: neither the end nor the pocket');

  head('10  Ways');
  const places = { 'A rim': { u: 10.5, v: 46.5 }, 'B': { u: -6, v: 4.6 }, 'camp': { u: -33, v: -1 }, 'pocket': { u: -22, v: -7 }, 'knob': { u: 13.4, v: 0 }, 'bowl light': { u: 4, v: -22 }, 'flower': { u: 3, v: -35 } };
  const rows = Object.entries(places), secs = rows.map(([, p]) => secsFrom(p));
  console.log('      seconds of running'.padEnd(26) + rows.map(([n]) => n.padStart(11)).join(''));
  rows.forEach(([n], i) => console.log(('      from ' + n).padEnd(26) + rows.map(([, q]) => n1(secs[i][nearest(q)]).padStart(11)).join('')));
  const worst = Math.max(...secs.flatMap((T) => rows.map(([, q]) => T[nearest(q)])));
  say(worst < 20, 'the longest way between any two of them', n1(worst) + ' s');
  const load = secsFrom(places.camp, P.run * P.load)[nearest(places.flower)], load2 = secsFrom(places.pocket, P.run * P.load)[nearest(places['bowl light'])];
  say(load < 20 && load2 < 20, 'with a load on his back', `camp -> flower ${n1(load)} s, pocket -> bowl light ${n1(load2)} s`);
  const go = (path) => path.reduce((sum, [a, b, full]) => sum + secs[rows.findIndex(([n]) => n === a)][nearest(places[b])] / (full ? P.load : 1), 0);
  console.log(`      the usual way: A, B, camp, with the globe to the pocket, B again (knob), pocket, with C to the bowl, back for the globe, with it into the flower: ${n1(go([['A rim', 'B'], ['B', 'camp'], ['camp', 'pocket', 1], ['pocket', 'B'], ['B', 'pocket'], ['pocket', 'bowl light', 1], ['bowl light', 'pocket'], ['pocket', 'flower', 1]]))} s of moving`);
  const lost = cells(() => true).filter((p) => secs[0][nearest(p)] > 1e8), stuck = [places.camp, places.flower, { u: -20, v: -28 }, { u: 36, v: -20 }].filter((p) => secsFrom(p)[nearest(places['A rim'])] > 1e8);
  say(lost.length === 0 && stuck.length === 0, 'everywhere he can put a thing down he can come, and from everywhere he can go back up', `${lost.length} m2 out of reach`);

  head('11  Darkness, truly');
  // the sun's height by direction through a day, as in the game: at most 40 deg in the south; the hour of the visit: az 254, 16 deg
  const sunFree = (p, az, el) => march({ ...p, h: ground(p.u, p.v) + 0.1 }, az, Math.tan(el * RAD), [], 400).on === 'sky';
  let line = -99;
  const spotsD = cells((p) => p.v < 30 && ground(p.u, p.v) < 0.5 && p.u % 3 === 0 && p.v % 2 === 0), sunny = new Set();
  for (const p of spotsD) for (let az = 95; az <= 265; az += 10) { const el = Math.atan(Math.tan(40 * RAD) * Math.cos((az - 180) * RAD)) / RAD; if (el > 0 && sunFree(p, az, el)) { sunny.add(p); break; } }
  const ice = spotsD.filter((p) => !sunny.has(p));
  for (const y of new Set(spotsD.map((p) => p.v))) if (![...sunny].some((p) => p.v <= y)) line = Math.max(line, y);
  const first_ = [...sunny].sort((a, b) => a.v - b.v).slice(0, 4).map((p) => `${p.u},${p.v}`).join('  ');
  console.log('      southernmost places with a little sun: ' + first_);
  say(line >= 0, 'no sun ever, on any day, south of v =', `${line} (${ice.length} of ${spotsD.length} places tried): here the frost begins`);
  const day = (p) => { for (let az = 95; az <= 265; az += 2) { const el = Math.atan(Math.tan(40 * RAD) * Math.cos((az - 180) * RAD)) / RAD; if (el > 0 && sunFree(p, az, el)) return true; } return false; };
  say(![P.G, P.C, P.M, FC, { u: P.G.u - 1, v: P.G.v + 1.5 }].some(day), 'camp, pocket, knob and flower never have sun, each tried by itself');
  say(!spotsD.some((p) => sunFree(p, 254, 16)), 'at the hour of the visit no floor has sun');
  say(march(P.A, 254, Math.tan(16 * RAD), [], 400).on === 'sky', 'mirror A has it');

  head('12  What the eye finds');
  const tipTop = { ...blades[3].m, h: blades[3].top - 0.3 };
  for (const [n, p] of [['the foot of the slide in the dust', { u: 1, v: 24, h: 4 }], ['beside B', { u: -6, v: 9.5, h: 3.4 }], ['the middle of the floor', { u: 4, v: 14, h: 3.4 }], ['the camp', { u: -36, v: 1, h: 3.4 }]]) console.log(`      the black tip over the ridge, from ${n}: ${sees(p, tipTop, 0.4) ? 'seen' : 'not seen'}`);
  say(sees({ u: 1, v: 24, h: 4 }, tipTop, 0.4), 'the tip stands before him when he lands');

  console.log(`\n${bad ? bad + ' things do not hold' : 'everything holds'}`);
  process.exitCode = bad ? 1 : 0;
}
function map() {
  const marks = { A: P.A, B: P.B, C: P.C, G: P.G, M: P.M, T: P.T, F };
  for (let v = 50; v >= -50; v -= 2) {
    let r = String(v).padStart(4) + ' ';
    for (let u = -46; u <= 48; u += 1) {
      const m = Object.entries(marks).find(([, p]) => Math.abs(p.u - u) <= 0.5 && Math.abs(p.v - v) < 1.01), h = ground(u, v);
      r += m ? m[0] : rocks.some((x) => hyp(x.u - u, x.v - v) < x.r) ? 'o' : v < -20 && blades.some((b) => hyp(b.m.u - u, b.m.v - v) < 1.4) ? '*' : onWay(P.slide, u, v) || onWay(P.cleft, u, v) || onWay(P.up, u, v) ? '=' : h < -6 ? '.' : Math.abs(h) < 0.2 ? ',' : h < 30 ? '#' : ' ';
    }
    console.log(r);
  }
}
if (import.meta.url === `file://${process.argv[1]}`) process.argv[2] === 'map' ? map() : report();
