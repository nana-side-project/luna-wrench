// Chapter 2 as one run, the frame round its stations (docs/design/ch2-run.md): how a save of chapter 1 goes on into it, what every station finds when
// the page was closed in it, what is left behind when the game begins anew, a memory watched inside a place, the movie's files late or missing, the last card.
// It asks only for what holds with any station in it. The page's clock is moved on by hand (clock.mjs).
// LW_URL: a built game, served. LW_ONLY: comma list of parts (done, rw, stations, recall, late, lost, card). LW_SHOTS: a folder for pictures (844 x 390).
import path from 'node:path';
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL_ = process.env.LW_URL || 'http://localhost:4173/', ONLY = process.env.LW_ONLY?.split(','), SHOTS = process.env.LW_SHOTS;
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const must = (ok, what) => { if (!ok) throw new Error(what); log('  ok:', what); };
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const page = await ctx.newPage(), errors = [];
page.setDefaultTimeout(120000);
page.on('pageerror', (e) => errors.push(e.stack || e.message));
await page.addInitScript(heldClock);
await page.addInitScript(() => {
  const s = sessionStorage.getItem('seed');
  if (s) localStorage.setItem('lw-save-v2', s);
  sessionStorage.removeItem('seed');
  window.__film.blind = true; // a picture nobody looks at costs nothing
});
const lw = (fn, a) => page.evaluate(fn, a);
const now = () => lw(() => ({ ...window.__lw.ch2(), end: !document.querySelector('#end').hidden, S: window.__lw.S().phase, movie: window.__lw.movie().id }));
/** Move the clock on; stops as soon as `till` holds in the page. Returns the seconds it took. */
async function go(secs, till = null, ms = 100, blind = true) {
  const src = till ? `(${till})()` : 'false';
  for (let t = 0; t < secs; t += ms / 1000) {
    // a real breath now and then: files arrive in real time
    if (await lw(async ([ms, src, blind]) => { window.__film.blind = blind; window.__film.step(ms); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); window.__each?.(); return (0, eval)(src); }, [ms, src, blind])) return t;
  }
  if (till) throw new Error(`not within ${secs} s: ${till}`);
  return secs;
}
/** Black, or `rest`, which is on from its first picture. */
const dark = async () => { const n = await now(); return n.veil > 0.99 || n.on === 'rest'; };
const shot = async (name) => {
  if (!SHOTS) return;
  await go(0.05, null, 50, false);
  await page.screenshot({ path: path.join(SHOTS, name + '.jpg'), type: 'jpeg', quality: 90 });
};
const CH1 = { p: 4, phase: 'play', opened: true, matched: true, found: true, carry: false, done: false, hints: 0, times: [80, 90, 100, 110], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: true, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: 0, y: 0, z: 5 }, el: 10, tau: 0.54, rw: false, lined: 2 };
/** The crater when all of it is over (as `?from=end` has it: src/debug/from-hooks.ts). */
const LIT = { a: [204.228, -39.686], b: 135, c: [2, -23.55, 174.3], free: 1, g: [3, -35, 20], carried: null, over: true, seen: ['fit', 'face', 'say:face', 'say:alone', 'took:C', 'end'] };
const solved = { state: 'solved', flags: {}, hintStep: 0, hintClock: 0, time: 60 };
const save = (more) => ({ v: 2, chapter: 1, tau: 0.54, fuel: 0, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: {}, puzzles: {}, ch1: CH1, ...more });
/** Load the page with this save and press 「つづきから」; the clock stands from then on. */
async function open(s) {
  if (s) await lw((s) => sessionStorage.setItem('seed', JSON.stringify(s)), s).catch(async () => { // no page yet
    await page.goto(URL_ + '?tier=phone', { waitUntil: 'commit' });
    await lw((s) => sessionStorage.setItem('seed', JSON.stringify(s)), s);
  });
  await page.goto(URL_ + '?tier=phone', { waitUntil: 'load', timeout: 240000 });
  await page.waitForFunction(() => window.__lw && window.__lw.frames > 1, null, { polling: 50 });
  await lw(() => {
    window.__film.hold();
    window.__film.timers = true;
    // whatever stands in the picture, frame by frame: the plain is never seen before a station shows it
    window.__seen = { end: 0, plain: 0, frames: 0 };
    window.__each = () => {
      const c = window.__lw.ch2(), z = window.__seen;
      z.frames++;
      if (!document.querySelector('#end').hidden) z.end++;
      if (c.veil < 0.99 && c.chapter === 2 && !c.on) z.plain++;
    };
    document.querySelector('#continue').click();
    window.__each();
  });
}
/** Until this station is on. A blank one before it (chapters/ch2/station.ts) wants a tap; a real one goes on by itself. */
async function come(at, secs = 12) {
  for (let t = 0; t < secs; t += 0.5) {
    if (await go(0.5, null).then(() => lw((at) => window.__lw.ch2().on === at, at))) return;
    await lw((at) => at === 'end' && window.__lw.ch2().below === 'dark' && window.dispatchEvent(new PointerEvent('pointerup')), at);
  }
  throw new Error(`${at} did not begin in ${secs} s`);
}
const chapter2 = (at) => save({ chapter: 2, tau: at === 'rest' ? 0.54 : 0.73, fuel: 3, bolt: at === 'end' ? { x: -25, z: 316.2, face: 3 } : { x: -20.5, z: 238.5, face: 0 }, ch1: { ...CH1, done: true },
  puzzles: Object.fromEntries({ south: ['c2-crack'], dark: ['c2-crack', 'c2-relay', 'c2-trail'], end: ['c2-crack', 'c2-relay', 'c2-trail', 'c2-light'] }[at]?.map((k) => [k, k === 'c2-light' ? { ...solved, data: LIT } : solved]) ?? []), ext: { ch2: { at, clean: true, hand: at === 'end' || at === 'dark' } } });

const parts = {
  async done() {
    await open(save({ ch1: { ...CH1, done: true } }));
    must(await dark(), 'a finished chapter 1 goes on at once, in the dark or in its first station');
    await go(3, () => window.__lw.ch2().on === 'rest');
    await go(0.5);
    const n = await now(), seen = await lw(() => window.__seen);
    must(n.at === 'rest' && n.kept.at === 'rest' && n.chapter === 2, 'and its first station is `rest`');
    must(!seen.end, 'the old end card (and the music that comes with it) is never seen');
    must(n.fuel === 3, 'three percent in her tank');
    must(n.kept.clean, 'the ground where he will lie is smoothed');
  },
  async rw() {
    await open(save({ ch1: { ...CH1, phase: 'reward', rw: true } }));
    await go(60, () => !document.querySelector('#rwNext').hidden);
    await lw(() => document.querySelector('#rwNext').click());
    await go(3, () => window.__lw.ch2().on === 'rest');
    const n = await now();
    must(await lw(() => document.querySelector('#reward').hidden), 'the reward has faded before `rest` begins');
    must(n.at === 'rest' && !n.end, '「続ける」 on the last reward leads to `rest`');
    await page.reload();
    await page.waitForFunction(() => window.__lw && window.__lw.frames > 1);
    must(await lw(() => JSON.parse(localStorage.getItem('lw-save-v2')).ext.ch2.at === 'rest'), 'and it is kept at once');
  },
  async stations() {
    for (const at of ['rest', 'yui', 'prints', 'crack', 'south', 'dark', 'end']) {
      await open(chapter2(at));
      must(await dark(), `${at}: closed there, nothing else is seen first`);
      await come(at);
      await go(0.3);
      const n = await now(), z = await lw(() => window.__seen);
      must(n.at === at && !z.plain && !n.end, `${at}: the same station, and nothing of the plain before it`);
      must(at === 'rest' || at === 'yui' || (Math.abs(n.tau - 0.73) < 1e-6 && n.gold === 1), `${at}: its hour and its gold`);
      if (at === 'end') must(n.phase === 'play' && n.veil < 0.99, 'end: he walks in the light, and the card does not come again');
      await lw(() => document.querySelector('#againOp').click()); // 「オープニングから遊ぶ」, from wherever he is
      await go(0.2);
      const a = await now(), b = await lw(() => ({ act: document.querySelector('#tAct')?.textContent, word: document.querySelector('.mv-word.on')?.textContent ?? '', near: !!document.querySelector('.ch2-near'), title: !!document.querySelector('.ch2-chtitle.show'), breath: !!document.querySelector('.mv-breath:not([hidden])') }));
      must(a.chapter === 1 && !a.on && !a.stage && !a.rules && a.gold === 0 && Math.abs(a.tau) < 1e-6 && a.veil === 0 && a.fuel === 0 && a.S === 'cold' && !b.word && !b.near && !b.title && !b.breath, `${at}: left for a new game, nothing of it stays`);
    }
  },
  async recall() {
    await open(chapter2('end'));
    await come('end');
    await lw(() => { window.__lw.dark({}); window.__lw.darkAt(3, 2, 40); window.__lw.S().phase = 'play'; });
    await go(1);
    const look = () => lw(() => ({ b: window.__lw.ch2().bolt, tau: window.__lw.ch2().tau, gold: window.__lw.ch2().gold, stage: window.__lw.ch2().stage, rules: window.__lw.ch2().rules, yaw: window.__lw.bolt().yaw, fov: window.__lw.bolt().fov, act: document.querySelector('#tAct').textContent, S: window.__lw.S().phase }));
    const was = await look();
    must(was.stage && was.rules, 'he is in the crater');
    await lw(() => window.__lw.recall('ch1-A'));
    // the cabin was never fetched here: it comes behind the dark
    for (let i = 0; i < 400 && !(await lw(() => window.__lw.movie().cabin)); i++) (await go(0.02, null, 20), await page.waitForTimeout(10));
    must(await lw(() => window.__lw.movie().cabin), 'a memory in the crater fetches the cabin and plays in it');
    must(await lw(() => window.__lw.movie().pack === 'ready'), 'made ready behind the dark');
    await go(3);
    await lw(() => window.__lw.skipSeq?.() ?? window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true })));
    await go(1);
    if (await lw(() => !!window.__lw.movie().id)) { await lw(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }))); }
    await go(8, () => !window.__lw.movie().id && window.__lw.ch2().veil === 0);
    const is = await look();
    must(JSON.stringify(is) === JSON.stringify(was), 'and everything is as it was: ' + JSON.stringify(is));
    must(await lw(() => window.__lw.movie().pack === 'idle'), 'the cabin is thrown away again');
  },
  async late() {
    // they come: the movie is seen, and both are thrown away in the dark after it
    await open(chapter2('yui'));
    for (let i = 0; i < 500 && (await now()).movie !== 'c2-yui'; i++) (await go(0.02, null, 20), await page.waitForTimeout(10));
    await go(150, () => window.__lw.ch2().on === 'prints'); // the movie, whole
    const f = await now(), m = await lw(() => window.__lw.movie());
    must(f.on === 'prints' && !f.kept.missed && m.seen.includes('c2-yui'), 'the files come: the movie, then his waking');
    must(f.workshop === 'idle' && m.pack === 'idle' && f.veil === 1, 'workshop and cabin are thrown away behind the dark');
    must(f.crater.steps >= 1, `the crater is begun there (its first step: ${Math.round(f.crater.longest)} ms here)`);
    for (const how of ['missing', 'slow']) {
      const slow = [];
      await page.route(/workshop.*\.glb/, (r) => (how === 'missing' ? r.abort() : slow.push(r)));
      await open(chapter2('yui'));
      const secs = await go(14, () => window.__lw.ch2().on === 'prints', 100);
      const n = await now();
      must(secs < 9.5, `the workshop ${how}: after ${secs.toFixed(1)} s it goes on without the movie`);
      must(n.kept.missed, 'and the movie waits among the memories');
      if (how === 'slow') must(secs > 6, 'it was waited for');
      for (const r of slow) await r.abort().catch(() => {});
      await page.unroute(/workshop.*\.glb/);
    }
  },
  async lost() {
    await open(chapter2('south'));
    await come('south');
    must(await lw(() => getComputedStyle(document.querySelector('#goal')).visibility === 'hidden'), 'a goal without words shows no box');
    // the crack: a goal with words, and something she can answer
    await open(chapter2('crack'));
    await come('crack');
    await go(15, () => window.__lw.S().phase === 'play' && !window.__lw.movie().id && document.querySelector('#sub').textContent === '');
    must(await lw(() => getComputedStyle(document.querySelector('#goal')).visibility === 'visible' && document.querySelector('#goalT').textContent !== ''), 'the goal follows what the station says');
    await go(80);
    must(!(await now()).ask && (await lw(() => document.querySelector('#ask').hidden)), 'for a minute and a half nobody offers help');
    await go(15, () => !document.querySelector('#ask').hidden);
    must(await lw(() => !!document.querySelector('#ask.ch2-near')), 'then 「ミラに聞く」 stands by his thumb');
    await shot('ask');
    await lw(() => document.querySelector('#ask').click());
    await go(6, () => document.querySelector('#sub').textContent.length > 8);
    must(true, 'and she answers');
    await lw(() => document.querySelector('#status').click());
    const rows = await lw(() => [...document.querySelectorAll('.ch2-menu [data-extra]:not([hidden]) > span')].map((x) => x.textContent));
    must(rows.includes('ミラに聞く') && !rows.includes('ボルトの記録'), 'the menu: she can always be asked; no record before his hand has fitted: ' + rows);
    await shot('menu');
  },
  async card() {
    await open(chapter2('dark'));
    await come('dark');
    await open(chapter2('end'));
    await come('end');
    await lw(() => window.__lw.goCh2('end', true));
    await come('end');
    await go(1, () => !document.querySelector('#end').hidden);
    await lw(() => { window.__lw.dark({}); window.__lw.darkAt(3, 2, 40); });
    await go(2);
    must((await now()).S === 'end', 'the last card stands, and he with it');
    must(await lw(() => document.activeElement?.textContent === 'このまま歩く' && document.querySelector('#stage').classList.contains('watch')), '「このまま歩く」 has the focus');
    await shot('card');
    await lw(() => [...document.querySelectorAll('.card.calm .btn')].find((b) => b.textContent === 'オープニングから遊ぶ').click());
    await shot('card-asks');
    must(await lw(() => !!localStorage.getItem('lw-save-v2') && !document.querySelector('.calm-ask').hidden), 'it asks once more before anything is forgotten');
    await lw(() => [...document.querySelectorAll('.calm-ask .btn')].at(-1).click());
    await lw(() => [...document.querySelectorAll('.card.calm .btn')].find((b) => b.textContent === 'このまま歩く').click());
    await go(0.3);
    const n = await now();
    must(!n.end && n.S === 'play' && n.at === 'end', 'he walks on');
    await lw(() => window.__lw.S() && document.querySelector('#status').click());
    await shot('menu-crater');
    const rows = await lw(() => [...document.querySelectorAll('.ch2-menu [data-extra]:not([hidden]) > span')].map((x) => x.textContent));
    must(rows.includes('ボルトの記録') === (await now()).kept.hand, 'the record stands in the menu only once his hand has fitted');
    await lw(() => document.querySelector('.ch2-menu [data-k="ch2-record"] button').click());
    must(await lw(() => [...document.querySelectorAll('.ch2-rec-list > *')].map((x) => x.textContent).join() === '1回目,記録なし,2回目,停止から14日,3回目,眠りから3日'), 'and says how long he was awake, each time');
    await shot('record');
  },
};
let bad = 0;
for (const [name, run] of Object.entries(parts)) {
  if (ONLY && !ONLY.includes(name)) continue;
  log(name);
  try {
    await run();
  } catch (e) {
    bad++;
    log('  FAILED:', e.message, JSON.stringify(await now().catch(() => null)));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `failed-${name}.png`) }).catch(() => {});
  }
  for (const e of errors.splice(0)) (bad++, log('  PAGE ERROR:', e));
}
await browser.close();
log(bad ? `${bad} wrong` : 'all well');
process.exit(bad ? 1 : 0);
