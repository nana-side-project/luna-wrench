// The signs that he was awake before the game begins (docs/design/second-waking.md): the night after the crash gives the plain back as it was;
// the old prints are on the plain, but not in her memory of coming down, and the test fire takes those near the ship; his head turns after
// the groove once, his feet never stop, nothing is said, and it is not done again from a save. LW_URL as in run-all.
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const snap = (o) => JSON.stringify({ v: 2, chapter: 1, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: {}, ch1: { p: 2, phase: 'play', opened: true, matched: false, found: false, carry: false, done: false, hints: 0, times: [80, 0, 0, 0], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: true, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: 14, y: 0, z: 30 }, el: 10, tau: 0, rw: false, lined: 1, ...o } });
const errors = [];
let bad = 0;
const must = (ok, what, more = '') => (ok || bad++, console.log(ok ? 'ok' : 'FAIL', what, ok ? '' : JSON.stringify(more)));
async function open(save) {
  const ctx = await b.newContext({ viewport: { width: 480, height: 222 } }), page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((s) => { if (s && !localStorage.getItem('lw-save-v2')) localStorage.setItem('lw-save-v2', s); }, save);
  const until = (f, what, a) => page.waitForFunction(f, a, { timeout: 120000, polling: 50 }).catch(() => { throw new Error('timed out: ' + what); });
  const lw = (f, a) => page.evaluate(f, a), frames = async (n) => { const f = await lw(() => window.__lw.frames); await until((x) => window.__lw.frames >= x, 'frames', f + n); };
  const load = async () => {
    await page.goto(url + '?tier=phone', { timeout: 120000 });
    await until(() => window.__lw?.frames > 1, 'game running');
    if (save) (await lw(() => document.querySelector('#continue').click()), await until(() => ['play', 'end', 'cine'].includes(window.__lw.S().phase), 'play'));
  };
  await load();
  return { ctx, page, until, lw, frames, load };
}
try {
  let g = await open(snap({}));
  const state = () => g.lw(() => JSON.stringify([window.__lw.plainState(), window.__lw.nightTraces(), window.__lw.nightNow()]));
  await g.frames(3);
  const was = await state();
  const hours = [];
  for (const t of [0.5, 2.35, 3.7, 4.5]) {
    await g.lw((t) => window.__lw.night(t), t);
    await g.frames(2);
    hours.push(await g.lw(() => window.__lw.plainState().tau));
  }
  // the sun of the picture is really lower in the west, below the plain, and back in the east when the light comes down the ship (0..0.8 is the day)
  must(hours[0] > 0.78 && hours[0] < 0.8 && hours[1] > 0.83 && hours[1] < 0.97 && hours[2] < 0.01 && hours[3] < 0.01, 'evening in the west, night, and the hour the game begins in', hours);
  must((await state()) !== was, 'the night is on');
  await g.lw(() => window.__lw.night(null));
  await g.frames(2);
  const is = await state();
  must(is === was, 'and the plain, the sun, the stars and Bolt are as before it', { was, is });
  must((await g.lw(() => window.__lw.oldWay())).shown, 'the old prints are there');
  let there = false; // on a busy machine the shot is not ready in the time the game gives it: asked again
  for (let i = 0; i < 6 && !there; i++) there = await g.lw(() => window.__lw.landingAt('L1', 1));
  must(there, 'her memory of coming down is on');
  await g.frames(2);
  must(!(await g.lw(() => window.__lw.oldWay())).shown, 'but not in her memory of coming down');
  await g.lw(() => window.__lw.landingAt());

  // he walks past the groove, 4 m beside it, to the south
  await g.lw(() => window.__lw.teleport(12, 30));
  await g.frames(3);
  must(!(await g.lw(() => window.__lw.oldWay())).done, 'far from the groove he has not looked');
  await g.lw(() => { window.__lw.teleport(5, 21); window.__lw.cam({ fp: false, yaw: Math.PI, pitch: 0.2, dist: 7 }); window.__most = 0; window.__said = ''; const see = () => { window.__most = Math.max(window.__most, window.__lw.oldWay().k); window.__said += document.querySelector('#sub').textContent; requestAnimationFrame(see); }; see(); });
  await g.page.keyboard.down('w');
  await g.until(() => window.__lw.oldWay().done, 'the glance');
  const from = await g.lw(() => window.__lw.bolt());
  await g.until(() => window.__most > 0.5 && window.__lw.oldWay().k === 0, 'the glance is over');
  const to = await g.lw(() => window.__lw.bolt());
  await g.page.keyboard.up('w');
  must(Math.hypot(to.x - from.x, to.z - from.z) > 1, 'his head turns after it, and his feet go on', { from, to });
  must((await g.lw(() => window.__said)) === '', 'nothing is said');
  await g.lw(() => (window.__most = 0, window.__lw.teleport(12, 30)));
  await g.frames(3);
  await g.lw(() => window.__lw.teleport(5, 21));
  await g.page.waitForTimeout(1500);
  must((await g.lw(() => window.__most)) === 0, 'and it is once only');
  await g.lw(() => window.dispatchEvent(new Event('pagehide')));
  await g.load();
  must((await g.lw(() => window.__lw.oldWay())).done, 'from the save too');
  await g.ctx.close();

  g = await open(snap({ p: 4, done: true, phase: 'end', matched: true, found: true, tau: 0.54 }));
  must((await g.lw(() => window.__lw.oldWay())).swept > 25, 'after the test fire there is none near the ship');
  await g.ctx.close();
  if (errors.length) must(false, 'errors on the page', errors);
} catch (e) {
  bad++;
  console.log('FAIL', e.message);
}
await b.close();
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
