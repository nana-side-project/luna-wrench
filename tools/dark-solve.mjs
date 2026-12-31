// node tools/dark-solve.mjs [map]: does the dark crater keep what its design promises (docs/design/dark-crater.md)?
// It asks the game's own plan and light (src/world/dark/plan.ts, light.ts): the same places, the same ground, the same rays.
// Prints what it finds and ends with exit code 1 if anything does not hold. `map` draws the ground as text. No browser; about a minute.
//
// Frame D: u = m east, v = m north, h = m over the upper floor. Azimuths: degrees from north, clockwise.
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { runnerImport } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), load = async (f) => (await runnerImport(f, { root, configFile: false, logLevel: 'error' })).module;
const { PLAN: P, RAD, DOWN, ROCKS: rocks, BLADES: blades, clamp, apart, azOf, flat, outside, alongWay, onWay: heightOn, groundAt: ground, inSnow, inner, stand } = await load('/src/world/dark/plan.ts');
const L = await load('/src/world/dark/light.ts');
const { START, answering, at, sees, share, reachOf, glows, solveLight } = L;
const hyp = Math.hypot, F = P.flower, FC = { u: F.u, v: F.v, h: DOWN + P.G.h };
const onWay = (w, u, v) => heightOn(w, u, v) !== null;
const march = (from, az, slope, things = [], max = 140) => L.march(from, az, slope, { things, max });

/* ================================================================ where he may walk, and how long it takes */
const CELL = 1, U0 = -48, V0 = -52, NU = 100, NV = 104, key = (i, j) => j * NU + i, cu = (i) => U0 + i * CELL, cv = (j) => V0 + j * CELL;
const free = new Uint8Array(NU * NV);
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  const u = cu(i), v = cv(j);
  if (stand(u, v) || (onWay(P.slide, u, v) && ground(u, v) < -0.5)) free[key(i, j)] = 1;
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

  const toB = { az: azOf(P.A, P.B), slope: (P.B.h - P.A.h) / flat(P.A, P.B) }, angle = (a, b) => hyp((a.az - b.az) * Math.cos(Math.atan(b.slope)), (Math.atan(a.slope) - Math.atan(b.slope)) / RAD);
  const sunB = (f = () => {}) => with_((s) => { s.A = { ...toB }; f(s); });

  head('1  As he finds it');
  say(first.on.size === 0 && first.blades.size === 0, 'nothing below has light: the spot lies on the ground', first.legs.map((l) => `${l.on} ${n1(l.at.u)},${n1(l.at.v)}`).join(' '));
  const off0 = angle(s0.A, toB), spot0 = first.legs[0].at;
  say(off0 > L.HAND.rim.slow + 1 && off0 < 12, 'A is turned a little away from B: past the pull of the hand, near enough to be seen in one picture', `${n1(off0)} deg, the spot ${n1(flat(spot0, P.B))} m from B; ${n1(off0 / (L.HAND.rim.most[1] * 0.6))} s of the stick`);
  const wake = solveLight(sunB());
  say(wake.on.has('B') && wake.on.size === 1 && !wake.blades.size && !wake.thaw && wake.legs[1].on === 'wall' && Math.abs(apart(wake.legs[1].az, azOf(P.B, blades[3].m))) < 20, 'A on B: B lights, and its own light dies on the rock of the ridge, right beside the gap with the tip in it', wake.legs.map((l) => `${l.on} ${n1(l.t)} m`).join(' -> '));

  head('2  The rim: mirror A as a searchlight');
  const aTo = (q) => ({ az: azOf(P.A, q), slope: (q.h - P.A.h) / flat(P.A, q) });
  const lightA = (az, slope) => march(P.A, az, slope, answering(s0));
  for (const [n, q] of [['B', P.B], ['the globe at the camp', P.G]]) say(lightA(...Object.values(aTo(q))).on === (n === 'B' ? 'B' : 'G'), `A reaches ${n}`);
  for (const [n, q] of [['the clear knob M', P.M], ['mirror C in its snow', P.C]]) say(!['M', 'C'].includes(lightA(...Object.values(aTo(q))).on), `A cannot reach ${n}`, 'stopped by ' + lightA(...Object.values(aTo(q))).on);
  const kinds = {};
  let total = 0, floorS = 0;
  for (let az = 120; az <= 262; az += 0.4) for (let el = L.HAND.rim.down; el <= L.HAND.rim.up; el += 0.4) { const h = lightA(az, Math.tan(el * RAD)); total++; const k = h.on === 'blade' ? (h.inner ? 'blade' : 'crust') : h.on; kinds[k] = (kinds[k] ?? 0) + 1; if (h.on === 'ground' && h.at.v < -14) floorS++; }
  console.log('      what A meets: ' + JSON.stringify(kinds));
  say(!kinds.blade && !kinds.crust && !kinds.snow && !kinds.T && !kinds.C && !kinds.M, 'from the rim nothing of the far half answers: no blade, no crust, no tooth', `${total} settings; bare floor of the bowl seen through the gap in ${n1((100 * floorS) / total)} %`);
  // and he himself, up there, sees nothing of the ring: his own eye, and the eye of the view while he turns A
  const tall = blades[3], seenM = (p) => { let k = 0; for (let h = 1; h < 24; h++) if (sees(p, { ...tall.m, h: DOWN + h }, 0.5)) k++; return k; };
  const eyeA = (az) => { const dx = Math.sin(az * RAD), dv = Math.cos(az * RAD); return { u: P.A.u - dx * 2.7 + dv * 1.5, v: P.A.v - dv * 2.7 - dx * 1.5, h: P.A.h + 4.6 }; };
  const up = [{ ...P.start, h: 38.4 }, ...[185, 195, 204, 215].map(eyeA), ...[185, 195, 204, 215].map((a) => { const e = eyeA(a), f = eyeA(a); return { u: 2 * P.A.u - f.u, v: e.v, h: e.h }; })].map(seenM);
  say(Math.max(...up) === 0, 'nor is the tall blade to be seen from where he turns A', up.join(' ') + ' m of 24');
  const bw = windowOf((a) => lightA(a, aTo(P.B).slope).on === 'B');
  say(bw.best > 2.5, 'window for A -> B', `${n1(bw.best)} deg (at ${n1(flat(P.A, P.B))} m on the map)`);

  head('3  Mirror B, all the way round');
  const seen = [], lightB = (a) => solveLight(sunB((s) => (s.B.az = (a + 360) % 360)));
  const names = {};
  for (let a = 0; a < 360; a += 0.5) { const l = lightB(a), leg = l.legs[1], n = leg.on === 'blade' ? 'the tip of the south blade' : leg.on; (names[n] ??= []).push(a); }
  const walkB = (dir) => { const out = []; for (let k = 0; k < 360; k += 0.5) { const n = lightB(P.B.az + dir * k).legs[1], w = n.on === 'blade' ? 'TIP' : n.on; if ('GCMT'.includes(w) || w === 'TIP') if (out.at(-1)?.[0] !== w) out.push([w, k]); } return out; };
  const L1 = walkB(-1), R1 = walkB(1), show = (o) => o.map(([w, k]) => `${w} after ${k}`).join(', ');
  say(L1.slice(0, 2).map((x) => x[0]).join() === 'TIP,M' && L1[1][1] < 60, 'turned to the left, over the gap, he meets the tip and then the clear ice, near each other', show(L1));
  say(R1.slice(0, 2).map((x) => x[0]).join() === 'C,G' && R1[0][1] < 60, 'turned to the right, the old mirror in its snow and then the globe', show(R1));
  const vein = windowOf((a) => lightB(a).legs[1].on === 'M'), moon = windowOf((a) => lightB(a).legs[1].on === 'G'), cee = windowOf((a) => lightB(a).legs[1].on === 'C'), tip = windowOf((a) => lightB(a).legs[1].blade === 3);
  say(vein.best > 2.5, 'window for the knob', `${n1(vein.best)} deg`);
  say(moon.best > 2, 'window for the globe at the camp', `${n1(moon.best)} deg`);
  // C on his back: the light that lay on it must die on the boulder, not run on over the top of the smooth ice, where it would promise a way that is none
  const past = []; for (let a = 225; a < 238; a += 0.1) { const h = march({ ...P.B }, a, 0); if (h.at.v < P.ridge.v1) past.push(n1(a)); }
  say(!past.length, 'with C taken away, light from B through its place ends on this side of the ridge', past.join(' '));
  say(cee.best > 4, 'window for mirror C in its snow', `${n1(cee.best)} deg at ${n1(flat(P.B, P.C))} m`);
  say(tip.best > 4, 'window for the black tip', `${n1(tip.best)} deg; ${n1(100 * reachOf(P.B, tall))} % of its height`);
  say(reachOf(P.B, tall) < 0.4, 'only the tip: the gap cuts the light off with a straight edge');
  const eyeB = { u: P.B.u, v: P.B.v + 3.5, h: 3.4 };
  say(seenM(eyeB) >= 5, 'beside B he sees the black tip in the gap', `${seenM(eyeB)} m of 24`);
  const v0 = lightB(azOf(P.B, P.M));
  console.log(`      of the clear vein ${n1((flat(P.M, P.T) * (P.M.v - P.ridge.v0)) / (P.M.v - P.T.v))} m of ${n1(flat(P.M, P.T))} m lie open in the upper floor`);
  say(v0.legs.at(-1).on === 'end' && v0.blades.size === 0, 'light in the knob crosses the bowl to the boulder and touches no blade', v0.legs.map((l) => l.on).join(' -> '));

  head('4  Mirror C under its snow');
  let worstA = 0;
  for (let k = -3; k <= 3; k++) for (let q = -2; q <= 3; q++) { const c = { u: P.C.u + k * 0.25, v: P.C.v, h: P.C.h + q * 0.3 }; if (lightA(...Object.values(aTo(c))).on === 'C') worstA++; }
  say(worstA === 0, 'no light from the rim falls on any part of C', '42 rays');
  say(!first.thaw && !wake.thaw, 'it is still in its snow when he comes, and when B first lights');
  say(lightB(azOf(P.B, P.C)).thaw, 'the light of B itself frees it: no globe is needed');
  say(flat(P.G, P.C) > P.glow, 'the globe in its first place is too far off to free it unseen', n1(flat(P.G, P.C)) + ' m');
  const cl = lightB(azOf(P.B, P.C)), away = cl.legs.at(-1);
  say(away.self === 'C' && away.on === 'G', 'C, as it lies there, throws that light on at once to the globe: a mirror hands light on, a globe shines all round, both seen before he needs them', `${away.on} ${n1(away.t)} m on, at ${n1(away.at.u)},${n1(away.at.v)}`);
  const viaB = cells((p) => p.v > -10 && glows({ ...p, h: 1.3 }) && sees(P.B, at(p, 1.3), 0.5)), viaA = cells((p) => p.v > -10 && glows({ ...p, h: 1.3 }) && sees(P.A, at(p, 1.3), 0.5));
  console.log(`      a lit globe frees it too, from ${viaB.length} m2 with B's light, ${viaA.length} m2 with A's`);
  for (const [n, o, r, need] of [['B', P.B, 1.55, 24], ['C', P.C, 1.35, 24], ['globe', P.G, 1.35, 24]]) { let k = 0; for (let i = 0; i < 24; i++) if (stand(o.u + r * Math.sin(i * 15 * RAD), o.v + r * Math.cos(i * 15 * RAD), 0.3)) k++; say(k >= need, `he can go all the way round ${n} while he turns it: no wall in his way`, `${k} of 24`); }

  head('5  Carrying the mirror into the light, in the bowl');
  const withC = (p, az, g) => sunB((s) => { s.B.az = azOf(P.B, P.M); s.C = { u: p.u, v: p.v, az, free: true }; if (g) s.G = { ...g, h: ground(g.u, g.v) + 1.3 }; else s.G = { u: -34, v: 2, h: 1.3 }; });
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
    if (outside(P.bowl, u, v) > -0.95 || inSnow(u, v)) continue;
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
  say(orders.every((o) => { const s = sunB(); return o.every((d, i) => { deeds[d](s); return solveLight(s).all === (i === 2); }); }), 'all six orders of vein, mirror and globe end in light, and only with the third');
  console.log('      (before that: light on B, and light once on C)');

  head('9  Blind luck');
  let hits = 0, N = 20000, seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, low = cells((p) => p.v < -14 && ground(p.u, p.v) < -11);
  for (let i = 0; i < N; i++) { const s = sunB(); s.B.az = rnd() * 360; const p = low[Math.floor(rnd() * low.length)], g = low[Math.floor(rnd() * low.length)]; s.C = { ...p, az: rnd() * 360, free: true }; s.G = { ...g, h: DOWN + 1.3 }; if (solveLight(s).all) hits++; }
  say(hits / N < 0.001, 'everything put down and turned at random in the right places', `${hits} of ${N} are solved`);
  let turns = 0;
  for (let a = 0; a < 360; a += 1) for (const c of [P.C.az, a]) if (solveLight(sunB((s) => { s.B.az = a; s.C.az = c; })).all || solveLight(sunB((s) => { s.B.az = azOf(P.B, P.C); s.C.az = a; })).all) turns++;
  say(turns === 0, 'one turn of any mirror where it stands solves', turns ? turns + ' settings' : 'nothing');
  // the globe anywhere in the bowl, C left behind: every place that has light
  let gMost = 0, gLit = 0;
  for (const p of low) { const g = { ...at(p) }; for (const from of [0, 1]) { const l = solveLight(sunB((s) => { s.G = { ...g }; s.B.az = from ? azOf(P.B, p) : azOf(P.B, P.M); if (from === 1) s.A = aTo(g); })); if (l.on.has('G')) gLit++, (gMost = Math.max(gMost, l.blades.size)); } }
  say(gMost < 7, 'the globe alone, anywhere in the bowl, by the vein or straight from the rim, wakes at most', `${gMost} blades (${gLit} lit places)`);
  // C anywhere it can be carried, by light from A or B, no vein: how many blades
  let cMost = 0; const cBl = new Set();
  for (const p of everywhere) { const c = at(p); if (!sees(P.A, c, 0.6) && !sees(P.B, c, 0.6)) continue; for (const b of blades) if (inner(b, c) && sees(c, { ...b.m, h: Math.max(DOWN + 1.3, b.top - 2) }, 0.6)) cBl.add(b.i); }
  console.log(`      with C carried about and no light in the vein he can wake: blade ${[...cBl].join(', ') || 'none'} (one at a time)`);

  head('10  Ways');
  const places = { 'A rim': { u: 10.5, v: 46.5 }, 'B': { u: -6, v: 4.6 }, 'camp': { u: -27, v: 0.5 }, 'mirror C': { u: -17.5, v: -2 }, 'knob': { u: 13.4, v: 0 }, 'bowl light': { u: 4, v: -22 }, 'flower': { u: 3, v: -35 } };
  const rows = Object.entries(places), secs = rows.map(([, p]) => secsFrom(p));
  console.log('      seconds of running'.padEnd(26) + rows.map(([n]) => n.padStart(11)).join(''));
  rows.forEach(([n], i) => console.log(('      from ' + n).padEnd(26) + rows.map(([, q]) => n1(secs[i][nearest(q)]).padStart(11)).join('')));
  const worst = Math.max(...secs.flatMap((T) => rows.map(([, q]) => T[nearest(q)])));
  say(worst < 15.5, 'the longest way between any two of them', n1(worst) + ' s');
  const load = secsFrom(places.camp, P.run * P.load)[nearest(places.flower)], load2 = secsFrom(places['mirror C'], P.run * P.load)[nearest(places['bowl light'])];
  say(load < 20 && load2 < 20, 'with a load on his back', `camp -> flower ${n1(load)} s, mirror C -> bowl light ${n1(load2)} s`);
  const go = (path) => path.reduce((sum, [a, b, full]) => sum + secs[rows.findIndex(([n]) => n === a)][nearest(places[b])] / (full ? P.load : 1), 0);
  console.log(`      the usual way: A, B (tip, then knob), mirror C, with it to the bowl, back for the globe, with it into the flower: ${n1(go([['A rim', 'B'], ['B', 'mirror C'], ['mirror C', 'bowl light', 1], ['bowl light', 'camp'], ['camp', 'flower', 1]]))} s of moving`);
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
  say(![P.G, P.C, P.M, FC, { u: P.G.u - 1, v: P.G.v + 1.5 }].some(day), 'camp, mirror C, knob and flower never have sun, each tried by itself');
  say(!spotsD.some((p) => sunFree(p, 254, 16)), 'at the hour of the visit no floor has sun');
  say(march(P.A, 254, Math.tan(16 * RAD), [], 400).on === 'sky', 'mirror A has it');

  head('12  What the eye finds');
  for (const [n, p] of [['falling, 12 m up', { u: 3.5, v: 33, h: 14 }], ['the foot of the slide in the dust', { u: 1, v: 24, h: 3.4 }], ['on the way to B', { u: -4, v: 15, h: 3.4 }], ['beside B', eyeB], ['mirror C', { u: -17.5, v: -2, h: 3.4 }]]) console.log(`      the black tip in the gap, from ${n}: ${seenM(p)} m of 24`);
  for (const [n, p] of [['the foot of the slide', { u: 1, v: 24, h: 3.4 }], ['beside B', eyeB]]) for (const [m, q] of [['B', P.B], ['C', { ...P.C, h: 1.5 }], ['globe', P.G], ['knob', P.M]]) if (!(n === 'beside B' && m === 'B')) { const f = sees(p, q, 0.7); if (n === 'beside B') say(f, `from ${n} he sees ${m}`); else console.log(`      from ${n}: ${m} ${f ? 'seen' : 'hidden'}`); }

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
