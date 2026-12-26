// The page is closed in every state of the gathering (nothing dug, in the middle of a scoop, back full, in mid-pour, just
// handed in, while she is asked, in a puzzle with sand on his back, with a part in his arms as well, on the reward) and
// opened again: no grain is lost or made, the ground stays dug, and the game goes on from there. At the end a second
// game goes on without any iron at all. LW_URL, LW_OUT as in run-all.
import { mkdirSync } from 'node:fs';
import { askNext, inGather } from './gather-helper.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', OUT = process.env.LW_OUT || 'test-results/gather-reload';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [], t0 = Date.now();
let page;
const must = (v, what) => {
  if (!v) throw new Error(what);
  console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ok ${what}`);
};
const until = (fn, what, arg) => page.waitForFunction(fn, arg, { timeout: 120000, polling: 30 }).catch(() => { throw new Error('timed out: ' + what); });
const g = () => page.evaluate(() => window.__lw.gather());
const S = () => page.evaluate(() => window.__lw.S());
const frames = async (n) => { const f = await page.evaluate(() => window.__lw.frames); await until((x) => window.__lw.frames >= x, 'frames', f + n); };
/** Half metres of the plain that have been dug. */
const holes = () => page.evaluate(() => { let n = 0; for (let x = -50; x < 50; x += 0.5) for (let z = -50; z < 50; z += 0.5) n += window.__lw.dug(x + 0.25, z + 0.25); return n; });
async function newGame() {
  const ctx = await b.newContext({ viewport: { width: 667, height: 375 }, reducedMotion: 'reduce' });
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url + '?tier=phone', { timeout: 120000 });
  await until(() => window.__lw?.frames > 1, 'boot');
  await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#start').click(); });
  await until(() => !document.querySelector('#skip').hidden, 'skip');
  await page.evaluate(() => document.querySelector('#skip').click());
  await until(() => window.__lw.S().phase === 'play', 'play');
}
/** Leave the page as it stands, come back by 「つづきから」; how it was and how it is. */
async function reload(phase = 'play') {
  // the page goes on for a frame or two until it is left: what counts is what it was saved with
  await page.reload({ timeout: 120000 });
  await page.keyboard.up('e');
  await until(() => window.__lw?.frames > 1, 'boot again');
  const save = await page.evaluate(() => JSON.parse(localStorage['lw-save-v2']));
  await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#continue').click(); });
  await until((p) => window.__lw.S().phase === p && window.__lw.S().opened, 'going on', phase);
  await frames(2);
  return { iron: save.ext.iron, now: await g(), s: await S(), feel: await page.evaluate(() => window.__lw.feel()) };
}
/** Nothing lost, nothing made: what he dug up is on his back or in the ship, and as the save has it. */
const sound = (r) => r.now.dug === r.now.back + r.now.ship && r.now.back === r.iron.back && r.now.ship === r.iron.ship && !r.now.pouring && r.now.inter !== 'install';
const toShip = async (inter) => { await page.evaluate(() => window.__lw.teleport(0, 5)); await until((i) => window.__lw.gather().inter === i, `the ship offers: ${inter}`, inter); };
const giveAll = async () => {
  await toShip('give');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().back === 0, 'handed in');
  await page.keyboard.up('e');
};
try {
  await newGame();
  await page.evaluate(() => window.__lw.toGather(1));
  await inGather(page, 2);
  let r = await reload();
  must(r.now.on && r.now.next === 2 && r.now.dug === 0 && (await page.evaluate(() => document.querySelector('.iron-line')?.hidden ?? true)), 'nothing dug: the gathering time again, no amounts yet');

  await page.evaluate(() => window.__lw.toIron());
  await until(() => window.__lw.gather().dark, 'dark sand before him');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().scoops >= 2, 'two scoops');
  r = await reload();
  const h1 = await holes();
  must(sound(r) && r.now.on && r.now.back >= 8 && h1 > 0, `in the middle of a scoop: ${r.now.back} on his back, the ground still dug`);
  must(r.feel.tray === 1 && r.feel.share > 0, 'the tray stands open with its load at once');

  await page.evaluate(() => window.__lw.giveIron(99));
  r = await reload();
  must(sound(r) && r.now.back === 40 && (await page.evaluate(() => document.querySelector('.iron-line').classList.contains('full'))), 'a full back');

  await toShip('give');
  await page.evaluate(() => { window.__lw.maxStep = 0.05; });
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().ship >= 6, 'some of it is in the ship');
  r = await reload();
  must(sound(r) && r.now.back > 0 && r.now.ship >= 6 && r.feel.intake === 0 && !r.feel.grains, `in mid-pour: ${r.now.ship} in the ship, ${r.now.back} on his back, the hatch closed`);
  must((await holes()) === h1, 'the ground as it was');

  await giveAll();
  r = await reload();
  must(sound(r) && r.now.ship === 40 && r.now.on, 'just handed in');

  await page.evaluate(() => { window.__lw.giveIron(5); window.__lw.maxStep = 0.05; void window.__lw.askMira(); });
  await until(() => window.__lw.gather().asking, 'she is asked');
  r = await reload();
  must(sound(r) && r.s.p === 2 && r.now.back === 5, `while the picture goes dark: ${r.now.on ? 'the gathering time' : 'puzzle 2'}`);
  if (r.now.on) await askNext(page, 2);

  await page.evaluate(() => window.__lw.giveIron(6));
  r = await reload();
  must(sound(r) && r.s.p === 2 && !r.s.gather && r.now.back === 11 && !(await page.isHidden('#sig')), 'in puzzle 2 with sand on his back');

  await page.evaluate(() => { const t = window.__lw.t2(); window.__lw.teleport(t.x, t.z); });
  await until(() => window.__lw.sig().clear, 'the clear signal');
  await page.keyboard.down('e');
  await until(() => window.__lw.S().carry, 'the antenna in his arms');
  await page.keyboard.up('e');
  r = await reload();
  must(sound(r) && r.s.carry && r.now.back === 11, 'with the antenna in his arms and sand on his back');
  await page.screenshot({ path: OUT + '/both.png' });
  await toShip('install');
  await page.keyboard.down('e');
  await until(() => window.__lw.S().phase !== 'play', 'the antenna is on');
  await page.keyboard.up('e');
  await until(() => !document.querySelector('#reward').hidden, 'the reward');
  r = await reload('reward');
  must(r.now.back === 11 && r.now.ship === 40, 'on the reward');
  await until(() => !document.querySelector('#rwNext').hidden, 'the button to go on');
  await page.evaluate(() => document.querySelector('#rwNext').click());
  await until(() => window.__lw.movie().id || window.__lw.S().gather, 'on after the reward');
  if (await page.evaluate(() => window.__lw.movie().id)) {
    await page.keyboard.down('Enter');
    await until(() => !window.__lw.movie().id, 'the movie skipped');
    await page.keyboard.up('Enter');
  }
  await inGather(page, 3);
  await giveAll();
  must((await g()).ship === 51, 'and in the next gathering time the rest goes into the ship');
  await askNext(page, 3, { keys: true });
  must((await S()).p === 3, 'on to puzzle 3');
  await page.context().close();

  // a game without a grain
  await newGame();
  for (const k of [1, 2, 3]) {
    await page.evaluate((k) => window.__lw.toGather(k), k);
    await askNext(page, k + 1, { keys: true });
    const now = await g();
    must(now.dug === 0 && now.given === 0 && (await page.evaluate(() => document.querySelector('.iron-line')?.hidden ?? true)), `without iron: puzzle ${k + 1} begins, no amounts`);
  }
  must(!errors.length, 'no errors on the page ' + errors.join(' | '));
} catch (e) {
  console.log('FAIL', e.message, errors.join(' | '), JSON.stringify(await g().catch(() => null)));
  await page.screenshot({ path: OUT + '/fail.png' }).catch(() => {});
  process.exitCode = 1;
}
await b.close();
