// Bolt mends the ship (story/mending.ts) in the real game: a save with the part in his arms, the part fitted with a finger or a key,
// and then every way a player can go through it. However it goes, it must end in the same state. The page's clock is
// moved by hand (clock.mjs), so a slow machine plays it like a phone. LW_URL as in run-all; numbers as arguments: only these cases.
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const save = (p, at) => ({ 'lw-save-v2': JSON.stringify({ v: 2, chapter: 1, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: {}, ch1: { p, phase: 'play', opened: true, matched: true, found: true, carry: true, done: false, hints: 0, times: [80, 0, 0, 0], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: true, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: at[0], y: 0, z: at[1] }, el: 10, tau: [0, 0, 0.2, 0.54][p - 1], rw: false } }) });
const SIDES = [[3.4, 0.4], [-4.2, 1.5], [0.5, -4.8], [1, 5]];
const say = (o) => JSON.stringify(o), fail = (why) => { throw new Error(why); };

/** A game at the moment before the press. */
async function game({ side = 0, reduced = false, n = 1 } = {}) {
  const ctx = await b.newContext({ viewport: { width: 640, height: 300 }, hasTouch: true, isMobile: true, reducedMotion: reduced ? 'reduce' : 'no-preference' }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((s) => { for (const k in s) if (!sessionStorage.getItem('put')) localStorage.setItem(k, s[k]); sessionStorage.setItem('put', '1'); }, save(n, SIDES[side]));
  await page.addInitScript(heldClock);
  const cdp = await ctx.newCDPSession(page), touch = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y, id = 1]) => ({ x, y, id })) });
  const g = {
    page, errors,
    state: () => page.evaluate(() => ({ ...window.__lw.S(), m: window.__lw.mending() })),
    /** n pictures of dt seconds */
    step: (dt, n = 1) => page.evaluate(([ms, n]) => { for (let i = 0; i < n; i++) window.__film.step(ms); return { ...window.__lw.S(), m: window.__lw.mending() }; }, [dt * 1000, n]),
    /** pictures until f(state); returns the state */
    async until(f, what, dt = 0.1, most = 220) {
      for (let i = 0; i < most; i++) { const s = await g.step(dt); if (f(s)) return s; }
      return fail('it never came: ' + what);
    },
    touch,
    tap: async (x = 420, y = 90) => { await touch('touchStart', [x, y]); await touch('touchEnd'); },
    key: (k, type = 'keydown') => page.evaluate(([k, type]) => window.dispatchEvent(new KeyboardEvent(type, { key: k, code: k === ' ' ? 'Space' : 'Key' + k.toUpperCase(), bubbles: true })), [k, type]),
    async load() {
      await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 120000 });
      await page.evaluate(() => document.querySelector('#continue').click());
      await page.waitForFunction(() => window.__lw.S().opened, null, { timeout: 120000 });
      await page.waitForFunction((x) => window.__lw.frames >= x, (await page.evaluate(() => window.__lw.frames)) + 2, { timeout: 120000 });
    },
    end: () => page.evaluate(() => {
      const lw = window.__lw, s = lw.S(), p = lw.shipPose(), c = JSON.parse(localStorage.getItem('lw-save-v2')).ch1, at = (o) => [o.x, o.y, o.z].map((v) => Math.round(v * 50) / 50);
      return { phase: s.phase, carry: s.carry, pose: [p.lean, p.terminal, p.fin110, p.finL, p.nose, p.loose], parts: p.parts, dust: Math.round(p.dust * 100) / 100, steel: lw.steel(), bolt: at(lw.boltAt()), cine: !!lw.op().cineCam, label: lw.op().actLabel || '', cls: document.querySelector('#stage').className.includes('mending'), mending: lw.mending(), saved: { p: c.p, rw: c.rw, carry: c.carry, B: at(c.B) }, reward: !document.querySelector('#reward').hidden };
    }),
    async rewarded() {
      await g.until((s) => !s.m && s.phase === 'reward', 'the end', 0.1);
      await g.step(0.1, 2);
      await page.waitForFunction(() => { window.__film.on && window.__film.step(100); return !document.querySelector('#reward').hidden; }, null, { timeout: 60000, polling: 200 });
      return g.end();
    },
  };
  await page.goto(url + '?tier=phone', { timeout: 120000 });
  await g.load();
  await page.evaluate(() => window.__film.hold());
  await g.until((s) => s.carry && s.phase === 'play', 'the part in his arms', 0.1, 10);
  await g.step(0.1, 2);
  if (await page.evaluate(() => document.querySelector('#prompt').hidden)) fail('no prompt at the ship');
  return Object.assign(g, { close: () => ctx.close() });
}
let same = null;
const compare = (e, how) => { const s = say(e); same ??= s; if (s !== same) fail(`${how} ends as\n  ${s}\nnot\n  ${same}`); };
/** The button itself, as a thumb finds it. */
const act = (g) => g.page.evaluate(() => { const r = document.querySelector('#tAct').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });

const CASES = {
  async 'the button held; every blow lands on her'() {
    const g = await game(), [x, y] = await act(g);
    await g.touch('touchStart', [x, y]);
    let beat = 0, least = 9, saw = 0, wide = 0;
    const LANDS = [null, [[36, 1.6, 2.75]], [[36, 1.6, 2.75]], null, ...Array(3).fill([[104, 2.55, 1.62], 'leg'])], far = [];
    for (let i = 0; i < 260; i++) {
      const s = await g.step(1 / 30);
      if (i === 1) {
        const ui = await g.page.evaluate(() => Object.fromEntries(['tAct', 'joy', 'tJump', 'tEye', 'goal'].map((k) => [k, document.getElementById(k) ? getComputedStyle(document.getElementById(k)).opacity : '-'])));
        saw = ui;
      }
      if (!s.m) break;
      if (s.m.beat > beat) {
        const l = LANDS[beat];
        // it lies on the metal in the picture of the blow
        if (l && beat < 4) far.push(await g.page.evaluate(([p, j]) => window.__lw.mendTip(p, j), l));
        beat = s.m.beat;
      }
      least = Math.min(least, await g.page.evaluate(() => window.__lw.boltFeet()));
      wide = Math.max(wide, s.m.wide || 0);
    }
    await g.touch('touchEnd');
    const e = await g.rewarded();
    compare(e, 'holding');
    if (beat !== 7 || wide < 2.4) fail(`beats ${beat}, wide picture ${wide}`);
    if (far.some((d) => d > 0.08)) fail('the wrench misses: ' + say(far));
    if (least < -0.03) fail('a foot in the soil: ' + least);
    if (e.saved.p !== 1 || !e.saved.rw || e.carry) fail('saved: ' + say(e.saved));
    return [g, `wrench ${far.map((d) => (d * 100).toFixed(1)).join(' ')} cm from the point, lowest foot ${(least * 100).toFixed(1)} cm, screen ${say(saw)}`];
  },
  async 'one tap for every blow'() {
    const g = await game({ side: 1 });
    await g.tap(...(await act(g)));
    let taps = 0, last = -1, slow = 0;
    const first = await g.until((s) => s.m, 'the scene');
    if (first.m.held) fail('a tap holds');
    for (let i = 0; i < 150; i++) {
      const s = await g.step(0.05);
      if (!s.m || s.m.beat > 6) break;
      if (s.m.beat !== last && ![0, 3].includes(s.m.beat)) {
        last = s.m.beat;
        await g.step(0.05, 5); // a moment later than he could
        const t = (await g.state()).m.t;
        await g.tap();
        taps++;
        const hit = await g.until((x) => !x.m || x.m.beat > last, 'the blow', 0.025, 20);
        slow = Math.max(slow, hit.m.t - t);
      }
    }
    if (taps !== 5) fail(taps + ' taps for five blows');
    if (slow > 0.18) fail(`a blow ${slow} s after its tap`);
    compare(await g.rewarded(), 'tapping');
    return [g, `slowest answer ${slow.toFixed(3)} s`];
  },
  async 'a short press, then hands off'() {
    const g = await game({ side: 2 });
    await g.tap(...(await act(g)));
    const s = await g.until((x) => x.m?.beat === 7, 'the last blow by himself');
    if (s.m.t < 6 || s.m.t > 10) fail('alone he takes ' + s.m.t);
    compare(await g.rewarded(), 'hands off');
    return [g, `last blow at ${s.m.t.toFixed(1)} s`];
  },
  async 'a storm of taps, and E'() {
    const g = await game({ side: 3 });
    await g.key('e');
    await g.key('e', 'keyup');
    for (let i = 0; i < 200; i++) {
      const s = await g.step(0.05);
      if (!s.m || s.m.beat > 6) break;
      i % 2 ? await g.tap() : (await g.key('e'), await g.key('e', 'keyup'));
    }
    const s = await g.state();
    if (!s.m || s.m.t < 2.5) fail('the storm has torn it: ' + say(s.m));
    // the same storm must not cut the wide picture short before it has been seen
    for (let i = 0; i < 8; i++) (await g.tap(), await g.step(0.1));
    const w = (await g.state()).m;
    if (!w) fail('the wide picture is gone');
    await g.until((x) => (x.m ? x.m.wide > 1.4 : true), 'the wide picture seen');
    await g.tap();
    await g.step(0.05, 2);
    if ((await g.state()).m) fail('a tap does not end the wide picture');
    compare(await g.rewarded(), 'the storm');
    return [g, `last blow at ${(s.m.t - s.m.wide).toFixed(1)} s`];
  },
  async 'the stick after every beat'() {
    const out = [];
    for (const beat of [0, 1, 2, 3, 4, 5, 6, 7]) {
      const g = await game({ side: beat % 4 });
      await g.key('e');
      await g.until((s) => s.m?.beat === beat, 'beat ' + beat, 0.05);
      const t = (await g.state()).m.t;
      if (beat % 2) await g.key('w');
      else {
        const [x, y] = await g.page.evaluate(() => { const r = document.querySelector('#joy').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
        await g.touch('touchStart', [x, y]);
        await g.touch('touchMove', [x + 60, y]);
      }
      let last = t;
      await g.until((s) => (s.m && (last = s.m.t), !s.m), 'the end after the stick', 0.05, 40);
      if (last - t > 1.5) fail(`he goes only after ${last - t} s`);
      await g.key('w', 'keyup');
      await g.key('e', 'keyup');
      await g.touch('touchEnd').catch(() => {});
      compare(await g.rewarded(), 'the stick after beat ' + beat);
      if (g.errors.length) fail(g.errors.join());
      out.push((last - t).toFixed(2));
      if (beat < 7) await g.close();
      else return [g, 'over after ' + out.join(' ') + ' s'];
    }
  },
  async 'the page closed after every beat'() {
    for (const beat of [0, 1, 2, 3, 4, 5, 6, 7]) {
      const g = await game({ side: beat % 4 });
      await g.key('e');
      await g.until((s) => s.m?.beat === beat, 'beat ' + beat, 0.05);
      if (beat) await g.step(0.05, 3); // in the air, on the way
      await g.page.reload({ timeout: 120000 });
      await g.load();
      if (beat === 0) {
        const s = await g.state();
        if (!s.carry || s.phase !== 'play') fail('before the part sits he must still carry it: ' + say(s));
      } else {
        await g.page.waitForFunction(() => !document.querySelector('#reward').hidden, null, { timeout: 90000 });
        compare(await g.end(), 'closed after beat ' + beat);
      }
      if (g.errors.length) fail(g.errors.join());
      if (beat < 7) await g.close();
      else return [g, ''];
    }
  },
  async 'the page hidden in the middle'() {
    const g = await game();
    await g.key('e');
    await g.until((s) => s.m?.beat === 4, 'the first blow on the foot', 0.05);
    const hide = (v) => g.page.evaluate((v) => { Object.defineProperty(document, 'hidden', { get: () => v, configurable: true }); Object.defineProperty(document, 'visibilityState', { get: () => (v ? 'hidden' : 'visible'), configurable: true }); document.dispatchEvent(new Event('visibilitychange')); if (v) window.dispatchEvent(new Event('blur')); }, v);
    const t = (await g.state()).m.t;
    await hide(true);
    await g.page.evaluate(() => (window.__film.t += 60000));
    await g.step(0.1, 3);
    await hide(false);
    const s = await g.step(0.05);
    if (!s.m || s.m.t - t > 0.75) fail(`the clock ran on: ${t} to ${s.m?.t}`);
    compare(await g.rewarded(), 'the hidden page');
    return [g, `${(s.m.t - t).toFixed(2)} s passed in a minute away`];
  },
  async 'reduced motion'() {
    const g = await game({ reduced: true });
    await g.key('e');
    let most = 0, before = null;
    for (let i = 0; i < 400; i++) {
      const s = await g.step(0.05);
      if (!s.m) break;
      most = Math.max(most, s.m.high);
      before = s.m;
    }
    if (most > 0.05) fail('he leaps ' + most);
    if (before.wide < 1.3) fail('the wide picture stands only ' + before.wide);
    compare(await g.rewarded(), 'reduced motion');
    return [g, `wide picture ${before.wide.toFixed(1)} s`];
  },
};
const only = process.argv.slice(2).map(Number);
let bad = 0;
for (const [i, [name, run]] of Object.entries(CASES).entries()) {
  if (only.length && !only.includes(i)) continue;
  const t0 = Date.now();
  try {
    const [g, note] = await run();
    if (g.errors.length) fail('errors on the page: ' + g.errors.join(' | '));
    await g.close();
    console.log('ok', i, name, note && `(${note})`, Math.round((Date.now() - t0) / 1000) + ' s');
  } catch (e) {
    bad++;
    console.log('FAIL', i, name, '-', e.message);
  }
}
if (same) console.log('the end:', same);
await b.close();
process.exitCode = bad ? 1 : 0;
