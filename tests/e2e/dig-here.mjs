// 「ここを掘る」 keeps its word (game/dig-rules.ts), for all four parts: inside and outside of the reach of each, Bolt and the
// view turned separately, whoever sees the words and holds finds the part, and where they do not stand nothing is found.
// Also for one who runs on as he presses. In puzzle 2 the arc of the signal steps back (「足もと」) where the words stand.
// The clock is moved by hand and nothing is drawn. LW_URL as in run-all; LW_PART=2: only that part; LW_REPORT=1: a table, judging nothing.
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL = process.env.LW_URL || 'http://localhost:4173/', ONLY = Number(process.env.LW_PART || 0), REPORT = !!process.env.LW_REPORT;
const HIT = { 1: 6.5, 2: 5.5, 3: 6, 4: 5.5 }, ARM = 0.8;
let bad = 0;
const check = (ok, what) => {
  if (!ok && !REPORT) bad++;
  console.log(ok ? '  check ok:' : '  CHECK FAILED:', what);
};
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const save = (p) => JSON.stringify({ v: 2, chapter: 1, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: {}, ch1: { p, phase: 'play', opened: true, matched: p !== 2, found: false, carry: false, done: false, hints: 0, times: [80, 80, 80, 0], hintLv: 0, talkN: 0, fHint: true, metRocket: true, heard: true, echoHint: true, waited: true, wHint: true, tMatch: 0, waiting: false, t0: 0, B: { x: 20, y: 0, z: 60 }, el: 10, tau: [0, 0, 0.2, 0.54][p - 1], rw: false, lost: 0 } });

const errors = [];
async function game(p) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((s) => localStorage.setItem('lw-save-v2', s), save(p));
  await page.addInitScript(heldClock);
  const g = {
    page,
    async load() {
      await page.goto(URL + '?tier=phone', { timeout: 120000 });
      await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 120000 });
      await page.evaluate(() => {
        window.__film.blind = true;
        document.querySelector('#continue').click();
      });
      await page.waitForFunction(() => window.__lw.S().opened && window.__lw.S().phase === 'play', null, { timeout: 120000 });
      await page.evaluate((p) => {
        const l = window.__lw, F = window.__film, wait = (ms) => { for (let i = 0; i < ms / 40; i++) F.step(40); };
        F.hold();
        const home = p === 1 ? l.pumpAt() : p === 2 ? l.t2() : p === 3 ? l.p3().P3 : l.p4().P4;
        const act = (t) => window.dispatchEvent(new KeyboardEvent(t, { key: 'e', code: 'KeyE', bubbles: true }));
        const key = (t, k) => window.dispatchEvent(new KeyboardEvent(t, { key: k, bubbles: true }));
        const says = () => (document.querySelector('#prompt').hidden ? '' : document.querySelector('#promptT').textContent);
        const digs = (ms = 1600) => {
          act('keydown');
          let gone = '';
          for (let t = 0; t < ms && !l.S().found; t += 40) {
            F.step(40);
            if (!l.S().found && !says().includes('ここを掘る') && t < 600) gone = says() || '-';
          }
          act('keyup');
          F.step(40);
          return { found: l.S().found, after: says(), gone };
        };
        /** Stand d m from the part (from the side a), look `turn` away from it, the view `view` away from it. */
        const stand = (d, a, turn, view) => {
          const x = home.x + Math.sin(a) * d, z = home.z + Math.cos(a) * d, to = Math.atan2(home.x - x, home.z - z);
          l.teleport(x, z);
          l.cam({ yaw: to + Math.PI + view, fp: false, face: to + turn });
          wait(120);
          const b = l.bolt();
          return { says: says(), d: Math.hypot(b.x - home.x, b.z - home.z), sig: document.querySelector('#sigL').textContent, dark: l.iron(b.x + Math.sin(to + turn) * 0.8, b.z + Math.cos(to + turn) * 0.8) > 0.2 };
        };
        window.__dig = { stand, digs, wait, key, act, says, home };
      }, p);
      await page.waitForFunction(() => window.__film.q.length > 0, null, { timeout: 60000, polling: 50 }); // the last real picture has been drawn: from here on the clock is ours
    },
  };
  return g;
}

for (const p of [1, 2, 3, 4].filter((n) => !ONLY || n === ONLY)) {
  console.log('part', p);
  const g = await game(p), hit = HIT[p];
  const cases = [];
  for (const d of p === 2 ? [12.4, 10, 6.9, 5.3, 4.1] : [hit + 4, hit + 1.4, hit - 0.2, hit - 1.4]) for (const turn of [0, Math.PI]) cases.push([d, turn, turn ? 0 : Math.PI]);
  cases.push([hit + 0.5, Math.PI / 2, 0], [hit + ARM + 0.15, 0, 0], [hit + ARM - 0.15, 0, Math.PI], [hit + 0.5, Math.PI, Math.PI]);
  let fresh = false, side = p === 1 ? 2.2 : 0;
  for (const [d, turn, view] of cases) {
    if (!fresh) await g.load();
    fresh = true;
    const r = await g.page.evaluate(([d, a, t, v]) => { const s = window.__dig.stand(d, a, t, v); return { ...s, ...window.__dig.digs() }; }, [d, side, turn, view]);
    const here = r.says.includes('ここを掘る');
    const what = `${r.d.toFixed(1)} m, he looks ${((turn * 180) / Math.PI).toFixed(0)} deg away, the view ${((view * 180) / Math.PI).toFixed(0)}: 「${r.says}」 ${r.found ? 'found' : 'not found'}`;
    check(here === r.found, what);
    // on dark sand, where he digs for iron, he does not turn round for it: there only his hand counts
    if (r.d < hit - ARM || r.d > hit + ARM || turn === 0 || !r.dark) check(here === r.d < hit + ARM, '   the words stand just where he can reach it');
    if (here) check(!r.gone, '   and stay while he digs ' + r.gone);
    if (r.found) check(!r.after, '   nothing old stands there after it ' + r.after);
    if (p === 2) check(here === (r.sig === '足もと'), '   the arc says ' + r.sig);
    if (r.found) fresh = false;
    else await g.page.evaluate(() => window.__dig.wait(2500));
  }
  // he runs away from it and presses while the words still stand
  await g.load();
  const run = await g.page.evaluate(([d, a]) => {
    const D = window.__dig;
    D.stand(d, a, Math.PI, Math.PI);
    D.key('keydown', 'w');
    let n = 0;
    while (window.__lw.S() && n++ < 100) {
      const b = window.__lw.bolt();
      if (Math.hypot(b.x - D.home.x, b.z - D.home.z) > d + 1.9) break;
      window.__film.step(16);
    }
    const said = D.says(), from = window.__lw.bolt(), r = D.digs(), b = window.__lw.bolt();
    D.key('keyup', 'w');
    return { ...r, said, v: from.v, from: Math.hypot(from.x - D.home.x, from.z - D.home.z), to: Math.hypot(b.x - D.home.x, b.z - D.home.z) };
  }, [hit - 1.4, side]);
  check(run.said.includes('ここを掘る') === run.found, `running off at ${run.v.toFixed(1)} m/s, pressed at ${run.from.toFixed(1)} m, stands at ${run.to.toFixed(1)} m: 「${run.said}」 ${run.found ? 'found' : 'not found'}`);
  await g.page.context().close();
}
await browser.close();
if (errors.length) console.log('page errors:', errors);
console.log(bad || errors.length ? `FAILED (${bad})` : 'dig-here: all ok');
process.exit(bad || errors.length ? 1 : 0);
