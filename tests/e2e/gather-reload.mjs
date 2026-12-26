// The page is closed in every step of the first iron, in line (nothing dug, in the middle of a scoop, back full, in mid-pour,
// just handed in, with the tool, while the last plates close, in the last view) and later (in a puzzle with sand on his back,
// with a part in his arms as well, on the reward) and opened again: no grain is lost or made, the ground stays dug, and the
// game goes on from there. And from the pump there is no way to puzzle 2 but through the line. LW_URL, LW_OUT as in run-all.
import { mkdirSync } from 'node:fs';
import { LINE_STEPS, inGather } from './gather-helper.mjs';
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
async function newPage(store = null) {
  const ctx = await b.newContext({ viewport: { width: 667, height: 375 }, reducedMotion: 'reduce' });
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  if (store) await page.addInitScript((s) => { for (const k in s) localStorage.setItem(k, s[k]); }, store);
  await page.goto(url + '?tier=phone', { timeout: 120000 });
  await until(() => window.__lw?.frames > 1, 'boot');
}
async function newGame() {
  await newPage();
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
  return { iron: save.ext.iron, now: await g(), s: await S(), feel: await page.evaluate(() => window.__lw.feel()), line: await page.evaluate(() => window.__lw.line()) };
}
/** Nothing lost, nothing made: what he dug up is on his back or in the ship, and as the save has it. */
const sound = (r) => r.now.dug === r.now.back + r.now.given && r.now.back === r.iron.back && r.now.ship === r.iron.ship && !r.now.pouring && r.now.inter !== 'install';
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
  must(r.now.on && r.now.next === 2 && r.now.dug === 0 && r.line.step === 'dig' && r.line.mode === 'work' && (await page.evaluate(() => document.querySelector('.iron-line')?.hidden ?? true)), 'nothing dug: the first step again, no amounts yet');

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
  must(sound(r) && r.now.back === 40 && r.line.step === 'bring' && (await page.evaluate(() => document.querySelector('.iron-line').classList.contains('full'))), 'a full back');

  await toShip('give');
  await page.evaluate(() => { window.__lw.maxStep = 0.05; });
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().ship >= 6, 'some of it is in the ship');
  r = await reload();
  must(sound(r) && r.now.back > 0 && r.now.ship >= 6 && r.line.step === 'bring' && r.line.asked === 0 && r.feel.intake === 0 && !r.feel.grains, `in mid-pour: ${r.now.ship} in the ship, ${r.now.back} on his back, the hatch closed`);
  must((await holes()) === h1, 'the ground as it was');

  await giveAll();
  r = await reload();
  must(sound(r) && r.now.ship === 40 && r.line.step === 'raise' && r.line.asked === 1, 'just handed in: the bench is next, one plate is on her');

  await LINE_STEPS.raise(page);
  await LINE_STEPS.open(page);
  await page.evaluate(() => window.__lw.giveIron(20));
  r = await reload();
  must(sound(r) && r.line.step === 'comb' && r.line.toolAt === 40 && r.now.ship === 28 && r.now.back === 20, 'with the first tool, on his way over the dark sand');
  await page.evaluate(() => window.__lw.giveIron(99));
  await toShip('give');
  await page.evaluate(() => { window.__lw.maxStep = 0.05; });
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().given >= 50, 'some of it is in the ship');
  r = await reload();
  must(sound(r) && r.line.step === 'seal' && r.line.lined === 0 && r.line.asked >= 2 && r.line.asked < 4, `while the tear closes: ${r.now.given - 40} of 24 are in, ${r.line.asked} plates`);
  await toShip('give');
  await page.keyboard.down('e');
  await until(() => window.__lw.line().mode === 'end', 'the tear is closed');
  await page.evaluate(() => { window.__lw.maxStep = 0.001; });
  await frames(1);
  const ended = await S();
  r = await reload();
  must(ended.gather && r.now.given === 64 && r.now.back === 16 && r.s.p === 2 && !r.s.gather && r.s.lined === 1 && r.line.asked === 5 && !(await page.isHidden('#sig')), 'in the last view: puzzle 2 at once');

  await page.evaluate(() => window.__lw.giveIron(6));
  r = await reload();
  must(sound(r) && r.s.p === 2 && !r.s.gather && r.now.back === 22 && !(await page.isHidden('#sig')), 'in puzzle 2 with sand on his back');

  await page.evaluate(() => { const t = window.__lw.t2(); window.__lw.teleport(t.x, t.z); });
  await until(() => window.__lw.sig().clear, 'the clear signal');
  await page.keyboard.down('e');
  await until(() => window.__lw.S().carry, 'the antenna in his arms');
  await page.keyboard.up('e');
  r = await reload();
  must(sound(r) && r.s.carry && r.now.back === 22, 'with the antenna in his arms and sand on his back');
  await page.screenshot({ path: OUT + '/both.png' });
  await toShip('install');
  // he lets go between the second and the third fastening, and walks off with it: two of them hold
  await page.evaluate(() => { window.__lw.maxStep = 0.05; });
  await page.keyboard.down('e');
  await until(() => window.__lw.fit().marks === 2, 'two fastenings hold');
  await page.keyboard.up('e');
  await frames(2);
  must(await page.evaluate(() => window.__lw.fit().t === 1.4 && !document.querySelector('#ring').hidden) && (await S()).carry, 'he lets go: two fastenings stay, and are still to be seen');
  await page.evaluate(() => { window.__lw.maxStep = 0.25; window.__lw.teleport(0, 12); });
  await frames(2);
  must(await page.evaluate(() => window.__lw.fit().marks === 2), 'also when he walks off with it');
  await toShip('install');
  await page.keyboard.down('e');
  await until(() => window.__lw.S().phase !== 'play', 'the antenna is on');
  await page.keyboard.up('e');
  await until(() => !document.querySelector('#reward').hidden, 'the reward');
  r = await reload('reward');
  must(r.now.back === 22 && r.now.given === 64, 'on the reward');
  await until(() => !document.querySelector('#rwNext').hidden, 'the button to go on');
  await page.evaluate(() => document.querySelector('#rwNext').click());
  await until(() => window.__lw.movie().id || window.__lw.S().p === 3, 'on after the reward');
  if (await page.evaluate(() => window.__lw.movie().id)) {
    await page.keyboard.down('Enter');
    await until(() => !window.__lw.movie().id, 'the movie skipped');
    await page.keyboard.up('Enter');
  }
  await inGather(page, 3);
  must(!(await page.isHidden('#clock')) && (await g()).back === 22, 'puzzle 3 begins by itself, the sand still on his back');
  await giveAll();
  must((await g()).given === 86 && (await page.evaluate(() => window.__lw.line().good)) === 1, 'and goes into the ship there, a good hand-in');
  await page.context().close();

  // from the pump there is no way round the line
  const snap = { p: 1, phase: 'reward', opened: true, matched: true, found: true, carry: false, done: false, hints: 0, times: [80, 0, 0, 0], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: false, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: 4, y: 0, z: 9 }, el: 10, tau: 0, rw: true };
  await newPage({ 'lw-save-v2': JSON.stringify({ v: 2, chapter: 1, ch1: snap, seen: ['ch1-A'], ext: {} }) });
  await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#continue').click(); });
  await until(() => !document.querySelector('#reward').hidden && !document.querySelector('#rwNext').hidden, 'the reward of the pump');
  await page.evaluate(() => document.querySelector('#rwNext').click());
  await until(() => window.__lw.line().mode === 'work', 'the first iron');
  await page.evaluate(() => window.__lw.teleport(0, 4.4));
  await until(() => window.__lw.gather().inter === null, 'the ship offers nothing');
  for (let i = 0; i < 3; i++) { await page.keyboard.press('e'); await frames(2); }
  must((await S()).gather && (await S()).p === 2 && (await page.isHidden('#sig')) && (await g()).given === 0, 'the pump on: the first iron, and nothing at the ship begins the next puzzle');
  must(!errors.length, 'no errors on the page ' + errors.join(' | '));
} catch (e) {
  console.log('FAIL', e.message, errors.join(' | '), JSON.stringify(await g().catch(() => null)));
  await page.screenshot({ path: OUT + '/fail.png' }).catch(() => {});
  process.exitCode = 1;
}
await b.close();
