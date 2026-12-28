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
  const len0 = flat(P.B, P.G);
  for (let t = 1; t < len0; t += 0.1) { const p = { u: P.B.u + ((P.G.u - P.B.u) * t) / len0, v: P.B.v + ((P.G.v - P.B.v) * t) / len0, h: P.G.carried }; if (glows(p)) along += 0.1; }
  say(along > 5, 'carried along the light he finds, the globe looks into the pocket by itself for', `${n1(along)} m (${n1(along / (P.run * P.load))} s of running)`);
  const bg = viaB.map((p) => windowOf((a) => lightTo(p, a), 0.2).best);
  function lightTo(p, a) { const g = { name: 'G', ...at(p, 1.3), r: P.G.r }; return march(P.B, a, (g.h - P.B.h) / flat(P.B, g), [g]).on === 'G'; }
  say(Math.min(...bg) > 1.7, 'window for turning B to it', `${n1(Math.min(...bg))} to ${n1(Math.max(...bg))} deg`);
  say(!sees(P.B, { ...P.C, h: 1.3 }, 0.5) && !sees(P.A, { ...P.C, h: 1.3 }, 0.5), 'no mirror can shine into the pocket itself');
  const alone = cells((p) => p.v > -10 && glows({ ...p, h: 1.3 }));
  console.log(`      ${alone.length} m2 look into the pocket at all; ${alone.length - new Set([...viaA, ...viaB].map((p) => p.u + ',' + p.v)).size} of them have no light from A or B`);

  head('5  Carrying the mirror into the light, in the bowl');
  const withC = (p, az, g) => with_((s) => { s.B.az = azOf(P.B, P.M); s.C = { u: p.u, v: p.v, az, free: true }; if (g) s.G = { ...g, h: ground(g.u, g.v) + 1.3 }; else s.G = { u: -34, v: 2, h: 1.3 }; });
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
