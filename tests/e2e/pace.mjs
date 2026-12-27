// How long the first iron, in line, and what may follow it take: a quick and a slow player walk through it by a script, with the real keys and
// the real game, but on a clock of its own (30 frames a second, nothing drawn), so that minutes pass in seconds. Prints
// when the tear is closed and puzzle 2 begins, when each tool is made and what is in the ship at the times of table A in docs/design/gathering.md. It measures and
// judges nothing: a person looks about, tries things out and gets lost, which no script does.
// LW_URL=http://localhost:4173/ [LW_SECS=300] node tests/e2e/pace.mjs
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', secs = Number(process.env.LW_SECS || 300);
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

/** In the page before anything else: a clock that stands under our hand once `clock.on`. */
function ownClock() {
  const real = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window), later = window.setTimeout.bind(window), never = window.clearTimeout.bind(window);
  const c = (window.clock = { on: false, t: 0, next: [], due: [], n: 1e9 });
  performance.now = () => (c.on ? c.t : real());
  window.requestAnimationFrame = (f) => (c.on ? c.next.push(f) : raf((t) => (c.on ? c.next.push(f) : f(t))));
  window.setTimeout = (f, ms = 0, ...a) => (c.on ? (c.due.push({ id: ++c.n, at: c.t + ms, f: () => f(...a) }), c.n) : later(f, ms, ...a));
  window.clearTimeout = (id) => ((c.due = c.due.filter((d) => d.id !== id)), never(id));
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const f = WebGL2RenderingContext.prototype[k];
    WebGL2RenderingContext.prototype[k] = function (...a) { if (!c.on) f.apply(this, a); };
  }
  c.begin = () => ((c.t = real()), (c.on = true));
  c.step = async () => {
    c.t += 1000 / 30;
    const now = c.due.filter((d) => d.at <= c.t);
    c.due = c.due.filter((d) => d.at > c.t);
    for (const d of now) d.f();
    for (const f of c.next.splice(0)) f(c.t);
    await new Promise((r) => later(r, 0)); // promises go on
  };
}

/** In the page: one player, who sees what the screen shows. `yield` is one frame. */
async function play({ who, secs }) {
  const l = window.__lw, c = window.clock, quick = who === 'quick', t0 = c.t, out = { who, made: [], at: {}, trips: 0, opened: 0 };
  // s to see what comes next; s to read the page the first time, and later; how he walks: s on, s standing to look about
  const P = quick ? { react: 0.4, look: 2, read: 2.5, again: 1, go: [1e9, 0], wobble: 0.15, dig: 12, wait: 1 } : { react: 1.6, look: 9, read: 8, again: 4, go: [2.2, 1.2], wobble: 0.55, dig: 20, wait: 2 };
  const time = () => (c.t - t0) / 1000, B = () => l.bolt(), G = () => l.gather(), T = () => l.tools();
  const key = (type, key) => window.dispatchEvent(new KeyboardEvent(type, { key, code: key === 'w' ? 'KeyW' : key === 'e' ? 'KeyE' : 'KeyR', bubbles: true }));
  const RAYS = [[5.45, 48], [4.71, 42], [0.1, 56], [0.83, 44], [3.98, 40], [1.52, 56], [2.4, 46], [3.1, 38]];
  function* wait(s) { for (const e = c.t + s * 1000; c.t < e; ) yield; }
  /** Walk to a place; done() ends it early. */
  function* walk(x, z, near = 0.6, done = () => false) {
    let on = false;
    for (let s = 0, best = 1e9, stuck = 0; ; s += 1 / 30) {
      const b = B(), d = Math.hypot(b.x - x, b.z - z);
      if (d < near || done()) break;
      if (d < best - 0.05) (best = d), (stuck = 0);
      const side = (stuck += 1 / 30) > 2.5 ? 1 : 0; // something is in the way: round it
      if (stuck > 3.4) (stuck = 0), (best = 1e9);
      l.cam({ yaw: Math.atan2(b.x - x, b.z - z) + side });
      const go = s % (P.go[0] + P.go[1]) < P.go[0];
      if (go !== on) key((on = go) ? 'keydown' : 'keyup', 'w');
      yield;
    }
    key('keyup', 'w');
  }
  function* until(f, most = 20) { for (const e = c.t + most * 1000; !f(); ) { if (c.t > e) throw new Error('stuck: ' + f + JSON.stringify([T().stage, G().inter, B()])); yield; } }
  /** Turn round on the way: beside or behind the ship he goes round her. */
  function* home(r, done) {
    const b = B(), k = r / Math.hypot(b.x, b.z);
    yield* walk(b.x * k, b.z * k, 0.8, done);
  }
  function* give() {
    if (!G().back) return;
    yield* home(5.2, () => G().inter === 'give');
    yield* wait(P.react);
    key('keydown', 'e');
    yield* until(() => G().back === 0);
    key('keyup', 'e');
    out.trips++;
    yield* wait(P.wait);
  }
  function* toBench() {
    const [x, z] = [5.5, -6.1], b = B(), a = Math.atan2(b.z, b.x), want = Math.atan2(z, x), off = Math.atan2(Math.sin(want - a), Math.cos(want - a));
    // not through the ship
    for (let i = 1; i <= Math.floor(Math.abs(off) / 0.8); i++) yield* walk(Math.cos(a + Math.sign(off) * 0.8 * i) * 9, Math.sin(a + Math.sign(off) * 0.8 * i) * 9, 1.5);
    yield* walk(x, z, 0.5, () => G().inter === 'bench');
    yield* wait(P.react);
  }
  const press = function* (k) { key('keydown', k); yield; yield; key('keyup', k); yield; };
  function* shop() {
    yield* toBench();
    if (!T().open) yield* press('e');
    yield* until(() => document.querySelector('.bench-page')?.getBoundingClientRect().width > 0 && T().visits > out.opened);
    out.opened = T().visits;
    yield* wait(out.opened === 1 ? P.read : P.again);
    while (T().open) { // after the first tool it is closed, and he has a few grains from its first pull
      if (G().back) { // hand in from the page
        const e = document.querySelector('.bench-page [data-give]');
        e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 5 }));
        yield* until(() => G().back === 0);
        document.querySelector('.bench-page').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 5 }));
      }
      // the cheapest first, as in the plan's reckoning
      const o = T().offers.filter((o) => o.state === 'can').sort((a, b) => a.price - b.price)[0];
      if (!o) break;
      const e = document.querySelector(`[data-tool=${o.id}]`), was = T().made;
      e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, detail: 1 }));
      e.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      yield;
      if (T().made > was) out.made.push([o.id + ' ' + (T().lv[o.id]), +time().toFixed(1)]);
      yield* until(() => !l.crafting()); // the first of each is a scene, and it is watched
      yield* wait(quick ? 1.4 : 3);
    }
    document.querySelector('.bench-page .bp-close, .bench-page [data-close]')?.click();
    if (T().open) l.openBench(false);
    yield* wait(P.react);
  }
  /** Where he sees most dark sand for the way there: out along a streak or back beside it, until his back is full. */
  function* rake() {
    const dark = (x, z) => l.ironLeft(x, z) && l.combed(x, z) < 0.3; // deeper sand lies there still, but his teeth do not reach it
    const w = Math.max(0.8, T().kit.rake), full = () => G().back >= T().kit.cap || l.line().step === 'seal';
    while (!full()) {
      const b = B(), here = Math.atan2(b.z, b.x), far = (a) => Math.abs(Math.atan2(Math.sin(a - here), Math.cos(a - here)));
      let best = null;
      for (const [a, len] of RAYS)
        for (let lane = -3.2; lane <= 3.2; lane += w / 2) {
          const at = (r) => [Math.cos(a) * r - Math.sin(a) * lane, Math.sin(a) * r + Math.cos(a) * lane];
          for (const [from, to] of [[9, len - 4], [len - 4, 9], [9, len / 2], [len / 2, 9]]) {
            let n = 0;
            for (let r = Math.min(from, to); r < Math.max(from, to); r++) for (const s of [-w / 3, w / 3]) n += dark(at(r)[0] - Math.sin(a) * s, at(r)[1] + Math.cos(a) * s) ? 0.5 : 0;
            const p = at(from), got = Math.min(n * w * 2.4, T().kit.cap - G().back), way = Math.hypot(b.x - p[0], b.z - p[1]) + Math.abs(to - from) * Math.min(1, got / Math.max(1, n * w * 2.4)) + (far(a) > 1 ? 12 : 0);
            if (n > 3 && got / way > (best?.k ?? 0)) best = { k: got / way, a, lane, from, to };
          }
        }
      if (!best) throw new Error('nothing dark left on the streaks');
      const { a, lane, from, to } = best, turn = Math.sign(Math.sin(a - here));
      const p = (r) => { const s = lane + P.wobble * Math.sin(r * 0.5); return [Math.cos(a) * r - Math.sin(a) * s, Math.sin(a) * r + Math.cos(a) * s]; };
      if (far(a) > 1 && Math.hypot(b.x, b.z) < 20) yield* walk(Math.cos(here + turn * 0.8) * 10, Math.sin(here + turn * 0.8) * 10, 2, full);
      const step = to > from ? 2.5 : -2.5;
      for (let r = from; (to - r) * step > 0; r += step) { yield* walk(...p(r), 1, full); if (full()) break; }
    }
    yield* wait(P.react);
  }
  function* bring() {
    if (l.S().gather) { // in line: until the ship has what it wants
      yield* home(5.2, () => G().inter === 'give');
      yield* wait(P.react);
      const was = G().given;
      key('keydown', 'e');
      yield* until(() => G().given > was && !G().pouring);
      key('keyup', 'e');
      out.trips++;
      return yield* wait(P.wait);
    }
    // the quick one throws as soon as his arm carries it that far; the slow one hands in, and throws once he has made the tool for it
    if (!quick && !T().lv.throw) return yield* give();
    const reach = T().kit.reach + 2.4;
    yield* home(9, () => Math.hypot(B().x, B().z) < reach);
    if (!quick) yield* wait(1.5);
    const ship = G().given, b = B();
    l.cam({ yaw: Math.atan2(b.x, b.z) + (quick ? 0.02 : 0.12), face: Math.atan2(-b.x, -b.z) + (quick ? 0.02 : 0.12) });
    yield* press('r');
    yield* until(() => G().back === 0 && G().out > 0 || G().given > ship);
    out.trips++;
    yield* wait(quick ? 0.6 : 2);
  }
  function* game() {
    yield* wait(P.look);
    // to the nearest dark sand before him, and dig
    const b = B(), here = Math.atan2(b.z, b.x), [a] = RAYS.slice().sort((p, q) => Math.cos(q[0] - here) - Math.cos(p[0] - here))[0], r = Math.max(9, Math.hypot(b.x, b.z));
    yield* walk(Math.cos(a) * r, Math.sin(a) * r, 0.4, () => G().dark);
    yield* wait(P.react);
    while (G().dug < P.dig) {
      if (!G().dark) yield* walk(Math.cos(a) * (Math.hypot(B().x, B().z) + 3), Math.sin(a) * (Math.hypot(B().x, B().z) + 3), 0.4, () => G().dark);
      key('keydown', 'e');
      yield* until(() => !G().dark || G().dug >= P.dig);
      key('keyup', 'e');
      yield* wait(P.react);
    }
    out.at.dug = +time().toFixed(1);
    yield* bring();
    yield* until(() => T().stage === 'ready');
    out.at.given = +time().toFixed(1);
    yield* shop();
    for (;;) {
      yield* rake();
      out.at.full ??= +time().toFixed(1);
      yield* bring();
      if (l.line().mode === 'end') {
        out.at.closed = +time().toFixed(1);
        yield* until(() => l.line().mode === 'off');
        out.at['puzzle 2'] = +time().toFixed(1);
      }
      yield* until(() => G().out === 0, 12);
      if (T().offers.some((o) => o.state === 'can')) yield* shop();
    }
  }
  const g = game();
  let mark = 0;
  try {
    while (time() < secs) {
      await c.step();
      if (time() >= mark) (out.at['given ' + mark] = G().given), (mark += who === 'quick' ? 47.5 : 60);
      if (g.next().done) break;
    }
  } catch (e) { out.error = e.message + ' ' + e.stack + JSON.stringify([B(), G()]); }
  out.given = G().given;
  out.lv = T().lv;
  return out;
}

for (const who of (process.env.LW_WHO || 'quick,slow').split(',')) {
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.addInitScript(ownClock);
  await page.goto(url + '?tier=phone', { timeout: 120000 });
  const at = (f) => page.waitForFunction(f, null, { timeout: 120000, polling: 50 });
  await at(() => window.__lw?.frames > 1);
  await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#start').click(); });
  await at(() => !document.querySelector('#skip').hidden);
  await page.evaluate(() => document.querySelector('#skip').click());
  await at(() => window.__lw.S().phase === 'play');
  await page.evaluate(() => { window.__lw.toGather(1); window.clock.begin(); });
  console.log(JSON.stringify(await page.evaluate(play, { who, secs }), null, 1));
  await page.context().close();
}
await browser.close();
