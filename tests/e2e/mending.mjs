// Bolt mends the ship (story/mending.ts) in the real game: a save with the part in his arms, the part fitted with one press of a
// finger or a key, and then the player watches: whatever he does meanwhile changes nothing, unless he leaves (ui/watch.ts). However it goes, a part must end in the same state. The page's
// clock is moved by hand (clock.mjs), so a slow machine plays it like a phone. LW_URL as in run-all; numbers as arguments: only these
// cases, LW_PART=3 or 2,4: only these parts, LW_BASKET=2: he carries the part on that basket.
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
/** LW_BASKET=2: he owns that basket, so the part lies strapped on it until he begins (game/carry.ts). */
const BASKET = process.env.LW_BASKET ? { iron: { v: 1, back: 30, ship: 0, given: 200, dug: 230, scoops: 3, pours: 1, hits: 0, shorts: 0, old: 0, id: 'abc' }, tools: { v: 1, up: true, visits: 2, lv: { width: 1, basket: Number(process.env.LW_BASKET), throw: 0, pull: 0 } } } : {};
const save = (p, at) => ({ 'lw-save-v2': JSON.stringify({ v: 2, chapter: 1, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: BASKET, ch1: { p, phase: 'play', opened: true, matched: true, found: true, carry: true, done: false, hints: 0, times: [80, 0, 0, 0], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: true, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: at[0], y: 0, z: at[1] }, el: 10, tau: [0, 0, 0.2, 0.54][p - 1], rw: false } }) });
/** What is known of each: how many beats, which of them are blows, and how long the wide picture stands at least. */
const PARTS = {
  1: { beats: 7, blows: [1, 2, 4, 5, 6], wide: 2.4 },
  2: { beats: 11, blows: [1, 3, 5, 6, 8, 10], wide: 2.4 },
  3: { beats: 9, blows: [1, 5, 6, 7, 8], wide: 2.4 },
  4: { beats: 6, blows: [1, 3, 5], wide: 2.4 },
};
let part = 1;
const SIDES = [[3.4, 0.4], [-4.2, 1.5], [0.5, -4.8], [1, 5]];
const say = (o) => JSON.stringify(o), fail = (why) => { throw new Error(why); };

/** A game at the moment before the press. */
async function game({ side = 0, reduced = false, n = part } = {}) {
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
    key: (k, type = 'keydown') => page.evaluate(([k, type]) => window.dispatchEvent(new KeyboardEvent(type, { key: k, code: k === ' ' ? 'Space' : k.length > 1 ? k : 'Key' + k.toUpperCase(), bubbles: true })), [k, type]),
    /** Leaves as a player does: a touch or a key brings the word, a tap on it or Enter goes. Returns the second of the scene in which he left. */
    async leave(byKey) {
      const word = () => page.evaluate(() => { const e = document.querySelector('#leave'), r = e.getBoundingClientRect(); return e.hidden ? null : [r.x + r.width / 2, r.y + r.height / 2]; });
      if (await word()) fail('the word stands there unasked');
      byKey ? await g.key('Enter') : await g.tap(100, 150);
      await g.step(0.05, 2);
      const at = await word();
      if (!at) fail('a touch does not bring the word');
      byKey ? await g.key('Enter') : await g.tap(...at); // at once: a finger that was coming down anyway
      if ((await g.state()).m.left != null && (await g.state()).m.left < Infinity) fail('the word is heard at once');
      await g.step(0.1, 4);
      const t = (await g.state()).m.t;
      byKey ? await g.key('Enter') : await g.tap(...at);
      return t;
    },
    async load() {
      await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 120000 });
      await page.evaluate(() => (window.__film.blind = true)); // it is drawn in budget.mjs and heal.mjs
      await page.evaluate(() => document.querySelector('#continue').click());
      await page.waitForFunction(() => window.__lw.S().opened, null, { timeout: 120000 });
      await page.waitForFunction((x) => window.__lw.frames >= x, (await page.evaluate(() => window.__lw.frames)) + 2, { timeout: 120000 });
    },
    end: () => page.evaluate(() => {
      const lw = window.__lw, s = lw.S(), p = lw.shipPose(), c = JSON.parse(localStorage.getItem('lw-save-v2')).ch1, at = (o) => [o.x, o.y, o.z].map((v) => Math.round(v * 50) / 50);
      return { phase: s.phase, carry: s.carry, pose: [p.lean, p.terminal, p.fin110, p.finL, p.nose, p.loose], parts: p.parts, dust: Math.round(p.dust * 100) / 100, steel: lw.steel(), bolt: at(lw.boltAt()), cine: !!lw.op().cineCam, scene: document.querySelector('#stage').classList.contains('scene'), word: !document.querySelector('#leave').hidden, mending: lw.mending(), saved: { p: c.p, rw: c.rw, carry: c.carry, B: at(c.B) }, reward: !document.querySelector('#reward').hidden };
    }),
    async rewarded() {
      if (n === 4) {
        // the test fire comes first: she stands mended, the last dust still lies on her, and he is on the ground beside her
        await g.until((s) => !s.m, 'the end of the mending', 0.1);
        const dust = await page.evaluate(() => window.__lw.shipPose().dust);
        if (!(dust > 0.3)) fail('the dust is gone before the fire: ' + dust);
        await page.waitForFunction(() => { window.__film.on && window.__film.step(100); const f = window.__lw.ignite(); if (f.on) window.__fire = true; return window.__fire && !f.on && window.__lw.shipPose().dust === 0; }, null, { timeout: 120000, polling: 60 });
        await page.waitForFunction(() => { window.__film.on && window.__film.step(100); return window.__lw.S().phase === 'reward'; }, null, { timeout: 60000, polling: 60 });
      } else await g.until((s) => !s.m && s.phase === 'reward', 'the end', 0.1);
      await g.step(0.1, 2);
      await page.waitForFunction(() => { window.__film.on && window.__film.step(100); return !document.querySelector('#reward').hidden; }, null, { timeout: 60000, polling: 200 });
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('lw-save-v2')).ch1.rw, null, { timeout: 20000, polling: 100 }).catch(() => fail('not saved')); // it is written a moment after it is asked for
      return g.end();
    },
  };
  await page.goto(url + '?tier=phone', { timeout: 120000 });
  await g.load();
  await page.evaluate(() => window.__film.hold());
  await g.until((s) => s.carry && s.phase === 'play', 'the part in his arms', 0.1, 10);
  await g.step(0.1, 2);
  if (await page.evaluate(() => document.querySelector('#prompt').hidden)) fail('no prompt at the ship');
  if ((await page.evaluate(() => window.__lw.bonds().strapped)) !== !!process.env.LW_BASKET) fail('the part is not where it belongs');
  return Object.assign(g, { close: () => ctx.close() });
}
const same = {};
const compare = (e, how) => { const s = say(e); same[part] ??= s; if (s !== same[part]) fail(`${how} ends as\n  ${s}\nnot\n  ${same[part]}`); };
const all = () => Array.from({ length: PARTS[part].beats + 1 }, (_, i) => i);
/** The button itself, as a thumb finds it. */
const act = (g) => g.page.evaluate(() => { const r = document.querySelector('#tAct').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });

const CASES = {
  async 'watched, the finger still on the button'() {
    const g = await game(), [x, y] = await act(g), mine = PARTS[part];
    await g.touch('touchStart', [x, y]);
    let beat = 0, least = 9, saw = 0, wide = 0;
    for (let i = 0; i < 460; i++) {
      const s = await g.step(1 / 30);
      // the buttons fade in 0.25 s of real time (styles/watch.css), and a quick machine makes these pictures sooner than that
      if (i === 20) await g.page.waitForTimeout(400);
      if (i === 20) saw = await g.page.evaluate(() => Object.fromEntries(['tAct', 'joy', 'goal', 'mute', 'leave'].map((k) => [k, document.getElementById(k).checkVisibility({ visibilityProperty: true })])));
      if (!s.m) break;
      beat = s.m.beat;
      least = Math.min(least, await g.page.evaluate(() => window.__lw.boltFeet()));
      wide = Math.max(wide, s.m.wide || 0);
    }
    await g.touch('touchEnd');
    const e = await g.rewarded();
    compare(e, 'watching');
    if (Object.values(saw).some(Boolean)) fail('on the screen: ' + say(saw));
    if (beat !== mine.beats || wide < mine.wide) fail(`beats ${beat}, wide picture ${wide}`);
    if (least < -0.03) fail('a foot in the soil: ' + least);
    if (e.saved.p !== part || !e.saved.rw || e.carry) fail('saved: ' + say(e.saved));
    return [g, `lowest foot ${(least * 100).toFixed(1)} cm`];
  },
  async 'every blow lands on her'() {
    const g = await game(), far = [];
    await g.key('e');
    const wait = async (t) => { for (;;) { const now = (await g.state()).m.t; if (t - now < 1e-6) return; await g.step(Math.min(1 / 30, t - now)); } };
    await g.step(1 / 30);
    for (const b of await g.page.evaluate((n) => window.__lw.mendBlows(n), part)) {
      // the last moment before it: her steel has not moved yet, and the wrench lies on it
      await wait(b.t - 0.0003);
      far.push(await g.page.evaluate(([p, j]) => window.__lw.mendTip(p, j), [b.at, b.joint]));
    }
    if (far.length !== PARTS[part].blows.length) fail(far.length + ' blows');
    if (far.some((d) => !(d < 0.08))) fail('the wrench misses: ' + say(far));
    return [g, `${far.map((d) => (d * 100).toFixed(1)).join(' ')} cm from the point`];
  },
  async 'a storm of taps and keys changes nothing'() {
    const g = await game({ side: 3 });
    await g.tap(...(await act(g)));
    const at = (await g.until((s) => s.m, 'the scene', 0.05)).m.at;
    for (let i = 0; i < 400; i++) {
      const s = await g.step(0.05);
      if (!s.m) break;
      if (say(s.m.at) !== say(at) || (s.m.left != null && s.m.left < Infinity)) fail('the storm has moved it: ' + say(s.m));
      // where thumbs lie and mash: over the button, the stick, the middle; and the keys of the game
      const [x, y] = [[570, 250], [70, 230], [320, 150], [560, 180]][i % 4], k = ['e', ' ', 'w', 'd'][i % 4];
      i % 2 ? await g.tap(x, y) : (await g.key(k), await g.key(k, 'keyup'));
    }
    compare(await g.rewarded(), 'the storm');
    return [g, `last blow at ${at.at(-1).toFixed(1)} s`];
  },
  async 'left after every beat'() {
    const out = [];
    for (const beat of all()) {
      const g = await game({ side: beat % 4 });
      await g.key('e');
      await g.key('e', 'keyup');
      await g.until((s) => (s.m?.beat ?? -1) >= beat, 'beat ' + beat, 0.05);
      const t = await g.leave(beat % 2 === 1);
      let last = t;
      await g.until((s) => (s.m && (last = s.m.t), !s.m), 'the end after leaving', 1 / 60, 120);
      if (last - t > 1) fail(`it is over only after ${last - t} s`);
      compare(await g.rewarded(), 'left after beat ' + beat);
      if (g.errors.length) fail(g.errors.join());
      out.push((last - t).toFixed(2));
      if (beat < PARTS[part].beats) await g.close();
      else return [g, 'over after ' + out.join(' ') + ' s'];
    }
  },
  async 'the page closed after every beat'() {
    for (const beat of all()) {
      const g = await game({ side: beat % 4 });
      await g.key('e');
      await g.until((s) => (s.m?.beat ?? -1) >= beat, 'beat ' + beat, 0.05);
      if (beat) await g.step(0.05, 3); // in the air, on the way
      await g.page.reload({ timeout: 120000 });
      await g.load();
      // also before the part sits: the press has decided it
      await g.page.waitForFunction(() => !document.querySelector('#reward').hidden, null, { timeout: 90000 });
      const e = await g.end();
      if (part === 4) {
        // the fire has moved him back in the scene; whoever opens the page again finds him where he was saved, beside her
        if (say(e.bolt) !== say(e.saved.B)) fail('he stands at ' + say(e.bolt));
        if (same[4]) e.bolt = JSON.parse(same[4]).bolt;
      }
      compare(e, 'closed after beat ' + beat);
      if (g.errors.length) fail(g.errors.join());
      if (beat < PARTS[part].beats) await g.close();
      else return [g, ''];
    }
  },
  async 'the page hidden in the middle'() {
    const g = await game();
    await g.key('e');
    await g.until((s) => s.m?.beat === 4, 'the middle of it', 0.05);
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
    let most = 0, before = null, was = null;
    const places = new Set();
    for (let i = 0; i < 400; i++) {
      const s = await g.step(0.05);
      if (!s.m) break;
      // no leap, no climb, no flight: from one picture to the next he is there, and there he stays
      const now = s.m.bolt.map((v) => v.toFixed(2)).join();
      if (was !== null && now !== was) most++;
      places.add((was = now));
      before = s.m;
    }
    if (most !== places.size - 1 || places.size > PARTS[part].beats) fail(`he moves ${most} times between ${places.size} places`);
    if (before.wide < 1.3) fail('the wide picture stands only ' + before.wide);
    compare(await g.rewarded(), 'reduced motion');
    return [g, `${places.size} places, wide picture ${before.wide.toFixed(1)} s`];
  },
  async 'thumb and key that brought him here stay down'() {
    const g = await game(), [x, y] = await g.page.evaluate(() => { const r = document.querySelector('#joy').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await g.touch('touchStart', [x, y]);
    await g.touch('touchMove', [x, y + 60]);
    await g.key('w');
    await g.key('e');
    const s = await g.step(0.05, 40);
    await g.touch('touchMove', [x + 60, y]);
    await g.step(0.05, 6);
    if (!(await g.state()).m || (s.m.left != null && s.m.left < Infinity)) fail('what was held ends it: ' + say(s.m));
    compare(await g.rewarded(), 'held keys');
    await g.touch('touchEnd');
    return [g, ''];
  },
  async 'another game begins meanwhile'() {
    const g = await game();
    await g.key('e');
    await g.until((s) => s.m?.beat === 4, 'the middle of it', 0.05);
    await g.step(0.05, 3);
    await g.page.evaluate(() => window.__lw.toGather(1));
    await g.step(0.1, 5);
    // the first iron begins with a view of its own, on the tear: when he goes on from it nothing of the mending may be left
    for (let i = 0; i < 80 && (await g.page.evaluate(() => window.__lw.line().mode !== 'work' || !!window.__lw.op().cineCam)); i++) await g.step(0.1);
    const e = await g.end();
    if (e.phase !== 'play' || e.mending || e.scene || e.cine || e.word || e.reward || e.parts !== 1 || e.steel.length !== 3 || say(e.pose) !== '[0,0,1,1,1,1]') fail('left behind: ' + say(e));
    return [g, ''];
  },
  async 'the antenna is in his hands in one picture and on her in the next'() {
    if (part !== 2) return [await game(), 'only of the antenna'];
    const g = await game();
    await g.key('e');
    await g.step(1 / 120);
    let held = null, on = null;
    for (let i = 0; i < 260 && !on; i++) {
      const r = await g.page.evaluate(() => (window.__film.step(1000 / 120), window.__lw.partTop() ?? (window.__lw.mending().seated ? window.__lw.dishTop() : 0)));
      (await g.state()).m.seated ? (on = r) : (held = r);
    }
    const [a, b] = [held, on], far = Math.hypot(...a[0].map((v, i) => v - b[0][i])), turned = (Math.acos(Math.min(1, a[1].reduce((q, v, i) => q + v * b[1][i], 0))) * 180) / Math.PI;
    if (far > 0.3 || turned > 12) fail(`it jumps ${far.toFixed(2)} m and turns ${turned.toFixed(0)} degrees`);
    return [g, `${(far * 100).toFixed(0)} cm, ${turned.toFixed(0)} degrees`];
  },
};
const only = process.argv.slice(2).map(Number), only4 = (process.env.LW_PART || '1,2,3,4').split(',').map(Number);
let bad = 0;
for (part of only4)
  for (const [i, [name, run]] of Object.entries(CASES).entries()) {
    if (only.length && !only.includes(i)) continue;
    const t0 = Date.now();
    try {
      const [g, note] = await run();
      if (g.errors.length) fail('errors on the page: ' + g.errors.join(' | '));
      await g.close();
      console.log('ok', part, i, name, note && `(${note})`, Math.round((Date.now() - t0) / 1000) + ' s');
    } catch (e) {
      bad++;
      console.log('FAIL', part, i, name, '-', e.message);
      for (const c of b.contexts()) await c.close();
    }
  }
for (const n in same) console.log('the end of', n, same[n]);
await b.close();
process.exitCode = bad ? 1 : 0;
