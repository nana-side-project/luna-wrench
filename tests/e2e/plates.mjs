// Bolt drives his iron plates home (game/plating.ts) in the real game: the first plate, the last ones of the tear in every portion,
// and later ones while the finger stays down. However it goes, the plates are on her in the end, he stands on the ground, the save
// never finds him in the air, and after the last blow on the tear her windows rise and puzzle 2 begins once. The page's clock is
// moved by hand (clock.mjs), so a slow machine plays it like a phone. LW_URL as in run-all; numbers as arguments: only these cases.
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const say = (o) => JSON.stringify(o), fail = (why) => { throw new Error(why); };
const TOOL = { tools: { v: 1, up: true, visits: 1, lv: { width: 1 } } };
/** Games at the moment before a hand-in. */
const SAVES = {
  first: { ext: { iron: { v: 1, back: 14, dug: 14 } } },
  tear: { ext: { ...TOOL, iron: { v: 1, given: 12, toolAt: 12, back: 36, dug: 48 }, plates: { v: 1, bits: 1, good: 0 } } },
  /** the line is behind him, the next grains make plate 5 */
  later: { lined: 1, ext: { ...TOOL, iron: { v: 1, given: 50, toolAt: 12, back: 14, dug: 64 }, plates: { v: 1, bits: 15, good: 0 } } },
};
const BESIDE = 2.52;

async function game(kind, { reduced = false, at = BESIDE, r = 4.9, fp = false, bits, given, p = 2 } = {}) {
  const ctx = await b.newContext({ viewport: { width: 640, height: 300 }, hasTouch: true, isMobile: true, reducedMotion: reduced ? 'reduce' : 'no-preference' }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const s = structuredClone(SAVES[kind]);
  if (bits) s.ext.plates.bits = bits;
  if (given) Object.assign(s.ext.iron, { given, dug: given + s.ext.iron.back });
  const data = { v: 2, chapter: 1, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: s.ext, ch1: { p, gather: !s.lined, lined: s.lined ?? 0, phase: 'play', opened: true, matched: false, found: false, carry: false, done: false, hints: 0, times: [80, 0, 0, 0], heard: !s.lined, metRocket: true, t0: 0, B: { x: 3, y: 0, z: -4 }, el: 10, tau: 0, rw: false } };
  await page.addInitScript((d) => { if (!sessionStorage.getItem('put')) localStorage.setItem('lw-save-v2', d); sessionStorage.setItem('put', '1'); }, JSON.stringify(data));
  await page.addInitScript(heldClock);
  const cdp = await ctx.newCDPSession(page), touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y, id: 1 })) });
  /** What it looks like now, and what has happened since the page was opened (watched in every picture). */
  const look = () => page.evaluate(() => window.__look());
  const g = {
    page, errors, touch, look,
    step: (dt, n = 1) => page.evaluate(([ms, n]) => { for (let i = 0; i < n; i++) (window.__film.step(ms), window.__watch()); return window.__look(); }, [dt * 1000, n]),
    async until(f, what, dt = 0.05, most = 500) {
      for (let i = 0; i < most; i++) { const x = await g.step(dt); if (f(x)) return x; }
      return fail(`it never came: ${what}; ${say(await look())}`);
    },
    key: (k, type = 'keydown') => page.evaluate(([k, type]) => window.dispatchEvent(new KeyboardEvent(type, { key: k, code: k === ' ' ? 'Space' : k.length > 1 ? k : 'Key' + k.toUpperCase(), bubbles: true })), [k, type]),
    /** Leaves as a player does (ui/watch.ts): the first press brings the word, one on it goes. */
    async leave(byKey) {
      const word = () => page.evaluate(() => { const e = document.querySelector('#leave'), r = e.getBoundingClientRect(); return e.hidden ? null : [r.x + r.width / 2, r.y + r.height / 2]; });
      const press = async (at) => (byKey ? (await g.key('Enter'), await g.key('Enter', 'keyup')) : (await touch('touchStart', at), await touch('touchEnd')));
      await press([100, 150]);
      await g.step(0.1, 5);
      const at = await word();
      if (!at) fail('no word to leave with');
      const { t } = await look();
      await press(at);
      return t;
    },
    async load() {
      await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 120000 });
      await page.evaluate(() => {
        window.__film.blind = true;
        const saw = (window.__saw = { phases: [], beats: 0, kan: 0, swell: 0, p2: 0, feet: 9, high: 0, rake: 0, badSave: '', at: [], most: 0 });
        window.__look = () => { const L = window.__lw, s = L.S(), l = L.line(), m = L.mending(), at = L.boltAt(); return { phase: s.phase, p: s.p, lined: s.lined, m, l, bits: l.bits, seated: l.plates.seated.length, up: l.plates.flying.length + l.plates.loose.length, driving: !!l.driving, cine: !!L.op().cineCam, high: L.boltFeet(), bolt: [at.x, at.z], back: L.gather().back, inter: L.gather().inter, saw, t: performance.now() / 1000 }; };
        window.__watch = () => {
          const L = window.__lw, x = window.__look(), c = JSON.parse(localStorage.getItem('lw-save-v2') || '{}').ch1;
          if (saw.phases.at(-1) !== x.phase) saw.phases.push(x.phase);
          if (x.m) (saw.beats = x.m.beat), (saw.at = x.m.at), (saw.kan = x.t - x.m.t + Math.max(...x.m.at.filter((v) => v < 1e9 && v !== null))), (saw.high = Math.max(saw.high, x.high));
          saw.feet = Math.min(saw.feet, x.high);
          if (!saw.swell && x.l.mode === 'end' && x.l.t >= 2) saw.swell = x.t;
          if (!saw.p2 && x.l.mode === 'end' && x.l.t >= 2.3) saw.p2 = x.t;
          if (c && (c.B.y ?? 0) > window.__lw.boltAt().y + 5) saw.badSave = JSON.stringify(c.B);
          if (c?.rw) saw.badSave = 'rw';
          if (x.m) saw.rake = Math.max(saw.rake, L.rakeAt().below);
        };
      });
      await page.evaluate(() => document.querySelector('#continue').click());
      await page.waitForFunction(() => window.__lw.S().opened, null, { timeout: 120000 });
      await page.waitForFunction((x) => window.__lw.frames >= x, (await page.evaluate(() => window.__lw.frames)) + 2, { timeout: 120000 });
      await page.evaluate(() => window.__film.hold());
    },
    /** only: he lets go after so many grains. */
    async pour(held = true, only = 0) {
      const { back } = await look();
      await g.key('e');
      if (only) return await g.until((x) => x.back <= back - only, `${only} grains`, 0.01), await g.key('e', 'keyup');
      if (!held) (await g.until((x) => x.back === 0 || x.driving, 'the last grain', 0.05), await g.key('e', 'keyup'));
    },
    /** From the last blow to the end of whatever comes after it. */
    async done(work = true) {
      if (work) await g.until((s) => s.m, 'he sets off');
      const x = await g.until((s) => !s.m && !s.driving && !s.up && s.l.mode !== 'end' && !s.cine, 'the end', 0.05);
      await g.key('e', 'keyup');
      await g.step(0.1, 5);
      return x;
    },
    close: () => ctx.close(),
  };
  await page.goto(url + '?tier=phone', { timeout: 120000 });
  await g.load();
  await page.evaluate(([a, r, fp]) => { const L = window.__lw; L.teleport(Math.sin(a) * r, Math.cos(a) * r); L.cam({ yaw: a - 0.35, face: a + Math.PI, ...(fp ? { fp: true } : {}) }); }, [at, r, fp]);
  await g.until((x) => x.inter === 'give', 'the ship offers to take it', 0.1, 40);
  return g;
}
/** On the ground, nothing left of the work, and never anything but play. */
function clean(x, seated) {
  if (x.seated !== seated || x.up) fail(`plates: ${x.seated} on her, ${x.up} on their way, not ${seated}`);
  if (x.saw.phases.join() !== 'play') fail('phases: ' + x.saw.phases);
  if (x.high > 0.05 || x.saw.feet < -0.04) fail(`he stands ${x.high} over the ground, lowest ${x.saw.feet}`);
  if (x.saw.badSave) fail('a save with ' + x.saw.badSave);
  if (x.m || x.driving) fail('still at it');
}
/** The save as another visit finds it. */
const saved = (g) => g.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('lw-save-v2')); return { B: d.ch1.B, rw: d.ch1.rw, p: d.ch1.p, lined: d.ch1.lined, bits: d.ext.plates.bits, phase: d.ch1.phase }; });

const CASES = {
  async 'the first plate'() {
    const g = await game('first');
    await g.pour();
    const a = await g.until((x) => x.m, 'the first blow');
    const x = await g.done();
    clean(x, 1);
    if (x.saw.beats !== 5 || x.saw.high < 2) fail(`beats ${x.saw.beats}, ${x.saw.high} m up`);
    if (x.l.step !== 'raise' || x.l.mode !== 'work') fail('the line does not go on: ' + say(x.l));
    if (Math.hypot(x.bolt[0] - a.bolt[0], x.bolt[1] - a.bolt[1]) > 2.5) fail('he comes down elsewhere: ' + x.bolt);
    return [g, `he was ${x.saw.high.toFixed(1)} m up`];
  },
  async 'the last three, her windows and her voice'() {
    const g = await game('tear'), was = (await g.look()).l.settled;
    await g.pour();
    const x = await g.done(), { kan, swell, p2 } = x.saw;
    clean(x, 4);
    if (x.saw.beats !== 9) fail('beats ' + x.saw.beats);
    if (!(swell - kan > 1.2 && swell - kan < 2.6)) fail(`her windows rise ${swell - kan} s after the last blow`);
    if (!(p2 > swell && p2 - swell < 0.6)) fail(`and she speaks ${p2 - swell} s later`);
    if (!(x.saw.rake > 0.5 && x.saw.rake < 2)) fail(`the rake is ${x.saw.rake} m below him`); // it comes with him, its rod does not stretch
    if (x.l.settled !== was) fail('the plates were put on her at once');
    if (x.lined !== 1 || x.p !== 2) fail(`p ${x.p}, lined ${x.lined}`);
    return [g, `last blow to windows ${(swell - kan).toFixed(2)} s, voice ${(p2 - kan).toFixed(2)} s`];
  },
  async 'in portions: one, then the rest'() {
    const g = await game('tear');
    await g.pour(true, 9);
    let x = await g.done();
    clean(x, 2);
    if (x.saw.beats !== 5 || x.lined) fail('the first portion: ' + say([x.saw.beats, x.lined]));
    await g.until((s) => s.inter === 'give', 'the ship offers to take more', 0.1, 40);
    await g.pour();
    x = await g.done();
    clean(x, 4);
    if (x.lined !== 1 || !x.saw.swell) fail('the line is not over');
    return [g, `beats of the last two: ${x.saw.beats}`];
  },
  async 'two, then the last one'() {
    const g = await game('tear');
    await g.pour(true, 17);
    clean(await g.done(), 3);
    await g.until((s) => s.inter === 'give', 'the ship offers to take more', 0.1, 40);
    await g.pour();
    const x = await g.done();
    clean(x, 4);
    if (x.lined !== 1 || x.saw.beats !== 5) fail('the last one alone: ' + say([x.lined, x.saw.beats]));
    return [g, ''];
  },
  async 'he lets go after the last grain: it goes on in the line'() {
    const g = await game('tear');
    await g.pour(false);
    const x = await g.done();
    clean(x, 4);
    if (x.saw.beats !== 9) fail('beats ' + x.saw.beats);
    return [g, ''];
  },
  async 'left after every beat'() {
    const out = [];
    for (let beat = 0; beat <= 9; beat++) {
      const g = await game('tear'), was = (await g.look()).l.settled;
      await g.pour(beat % 2 === 1);
      await g.until((s) => (s.m?.beat ?? -1) >= beat, 'beat ' + beat);
      const t = await g.leave(beat % 2 === 1);
      const gone = await g.until((s) => !s.m, 'he comes down', 0.05, 60);
      if (gone.high > 0.05) fail('left in the air: ' + gone.high);
      if (gone.t - t > 2.2) fail(`he is free only after ${gone.t - t} s`);
      const x = await g.done(false);
      clean(x, 4);
      if (x.lined !== 1 || !x.l.swelled || x.l.settled !== was) fail(`after beat ${beat}: ` + say([x.lined, x.l.swelled, x.l.settled, was])); // her windows have risen all the same
      if (g.errors.length) fail(g.errors.join());
      out.push((gone.t - t).toFixed(2));
      if (beat === 9) return [g, 'free after ' + out.join(' ') + ' s'];
      await g.close();
    }
  },
  async 'the page closed after every beat'() {
    for (let beat = 0; beat <= 9; beat++) {
      const g = await game('tear');
      await g.pour();
      await g.until((s) => (s.m?.beat ?? -1) >= beat, 'beat ' + beat);
      if (beat) await g.step(0.05, 3);
      await g.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')) && window.dispatchEvent(new Event('pagehide')));
      await g.page.reload({ timeout: 120000 });
      const s = await saved(g);
      if (s.bits !== 15 || s.rw || s.phase !== 'play') fail(`saved after beat ${beat}: ` + say(s));
      if (Math.hypot(s.B.x, s.B.z) < 3 || Math.hypot(s.B.x, s.B.z) > 8 || Math.abs(s.B.y) > 1.2) fail(`saved in the air after beat ${beat}: ` + say(s.B));
      await g.load();
      const x = await g.until((q) => q.l.mode === 'off' && !q.cine, 'puzzle 2 after beat ' + beat, 0.1, 120);
      clean(x, 4);
      if (x.lined !== 1 || x.p !== 2 || !(await g.page.evaluate(() => document.querySelector('#reward').hidden))) fail(`opened after beat ${beat}: ` + say(x));
      if (g.errors.length) fail(g.errors.join());
      if (beat === 9) return [g, ''];
      await g.close();
    }
  },
  async 'reduced motion'() {
    const g = await game('tear', { reduced: true });
    await g.pour();
    const places = new Set();
    const x = await g.until((s) => { if (s.m) places.add(s.m.bolt.map((v) => v.toFixed(1)).join()); return !s.m && s.lined && s.l.mode === 'off'; }, 'the end');
    clean(x, 4);
    if (places.size > 7) fail(`he moves through ${places.size} places`);
    return [g, `${places.size} places`];
  },
  async 'later, while the finger stays down'() {
    const g = await game('later');
    await g.pour();
    await g.until((s) => s.m, 'he sets off');
    const x = await g.done();
    clean(x, 5);
    if (x.l.mode !== 'off' || x.cine) fail('left behind: ' + say(x.l));
    // puzzle 2 runs meanwhile: he hangs on her, he has not jumped
    if (await g.page.evaluate(() => window.__lw.S().heard || document.querySelector('#hint').textContent.includes('跳んだ'))) fail('up at the plate he has heard the signal');
    return [g, `beats ${x.saw.beats}, plates ${x.bits.toString(2)}`];
  },
  async 'later, let go: it seats itself, and he can walk at once'() {
    const g = await game('later');
    await g.key('e');
    await g.until((s) => s.back < 4, 'most of it', 0.01);
    await g.key('e', 'keyup');
    const x = await g.until((s) => { if (s.m || s.driving || s.cine) fail('he is taken along'); return !s.up && s.seated === 5; }, 'the plate on its place', 0.05, 200);
    clean(x, 5);
    return [g, ''];
  },
  async 'later, where he cannot hang'() {
    // the next one goes on the hole behind the torn wing, before which he stands
    const g = await game('later', { bits: 0xfff, given: 6795, at: -2.25 });
    await g.pour();
    const x = await g.until((s) => { if (s.m || s.driving) fail('he hangs in the wing'); return !s.up && s.seated === 13; }, 'the plate on its place', 0.05, 200);
    await g.key('e', 'keyup');
    clean(x, 13);
    if (!(x.bits & 0xf000)) fail('another hole: ' + x.bits.toString(2));
    return [g, ''];
  },
  async 'from the far side, and with his own eyes'() {
    let g = await game('tear', { at: -0.6 });
    await g.pour();
    let x = await g.done();
    clean(x, 4);
    if (!x.saw.swell) fail('no end');
    if (g.errors.length) fail(g.errors.join());
    await g.close();
    g = await game('first', { fp: true });
    await g.pour();
    x = await g.done();
    clean(x, 1);
    if (x.saw.beats !== 5) fail('beats ' + x.saw.beats);
    if (!(await g.page.evaluate(() => window.__lw.cam().fp))) fail('his own eyes are lost');
    return [g, ''];
  },
  async 'another game begins meanwhile'() {
    const g = await game('tear');
    await g.pour();
    await g.until((s) => (s.m?.beat ?? -1) >= 4, 'the middle of it');
    await g.page.evaluate(() => window.__lw.toGather(1));
    await g.key('e', 'keyup');
    const x = await g.until((s) => !s.m && !s.driving && !s.cine && s.l.mode !== 'view' && s.l.mode !== 'dark', 'the first iron again', 0.1, 120);
    if (x.high > 0.05 || x.up || x.phase !== 'play') fail('left behind: ' + say(x));
    return [g, ''];
  },
  async 'the page hidden in the middle'() {
    const g = await game('tear');
    await g.pour();
    await g.until((s) => (s.m?.beat ?? -1) >= 4, 'the middle of it');
    const hide = (v) => g.page.evaluate((v) => { Object.defineProperty(document, 'hidden', { get: () => v, configurable: true }); Object.defineProperty(document, 'visibilityState', { get: () => (v ? 'hidden' : 'visible'), configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
    const t = (await g.look()).m.t;
    await hide(true);
    await g.page.evaluate(() => (window.__film.t += 60000));
    await g.step(0.1, 3);
    await hide(false);
    const s = await g.step(0.05);
    if (!s.m || s.m.t - t > 0.75) fail(`the clock ran on: ${t} to ${s.m?.t}`);
    clean(await g.done(), 4);
    return [g, ''];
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
    console.log('FAILED', i, name, e.message);
    for (const c of b.contexts()) await c.close();
  }
}
await b.close();
console.log(bad ? `${bad} FAILED` : 'all ok');
process.exit(bad ? 1 : 0);
