// The gathering time between two puzzles (docs/ARCHITECTURE.md), with the keys a player uses: no part is on his hands
// after a reload, nothing begins by itself, dark sand comes up, the amounts show, a hand-in can be let go and taken up
// again, all of it is kept, and Mira's answer begins the next puzzle. LW_URL, LW_OUT as in run-all.
import { mkdirSync } from 'node:fs';
import { askNext, inGather } from './gather-helper.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', OUT = process.env.LW_OUT || 'test-results/gather';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 667, height: 375 }, reducedMotion: 'reduce' });
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const t0 = Date.now(), must = (v, what) => {
  if (!v) throw new Error(what);
  console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ok ${what}`);
};
const until = (fn, what, arg) => page.waitForFunction(fn, arg, { timeout: 90000, polling: 30 }).catch(() => { throw new Error('timed out: ' + what); });
const g = () => page.evaluate(() => window.__lw.gather());
const frames = async (n) => { const f = await page.evaluate(() => window.__lw.frames); await until((x) => window.__lw.frames >= x, 'frames', f + n); };
const line = () => page.evaluate(() => { const e = document.querySelector('.iron-line'); return e && !e.hidden ? e.textContent : null; });
try {
  await page.goto(url + '?tier=phone', { timeout: 120000 });
  await until(() => window.__lw?.frames > 1, 'boot');
  await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#start').click(); });
  await until(() => !document.querySelector('#skip').hidden, 'skip');
  await page.evaluate(() => document.querySelector('#skip').click());
  await until(() => window.__lw.S().phase === 'play', 'play');
  // puzzle 1: dark sand gives nothing yet, and is no miss
  await page.evaluate(() => window.__lw.toIron());
  await until(() => window.__lw.gather().inter === 'dig', 'dig');
  await page.keyboard.down('e');
  await until(() => !document.querySelector('#toast').hidden, 'a dig in puzzle 1');
  await page.keyboard.up('e');
  must((await g()).back === 0 && (await line()) === null, 'in puzzle 1 dark sand gives nothing, and no amounts show');
  await page.evaluate(() => window.__lw.toGather(1));
  await inGather(page, 2);
  must((await g()).inter !== null && (await line()) === null, 'the gathering time begins, still without amounts');

  await page.evaluate(() => window.__lw.toIron());
  await until(() => window.__lw.gather().dark, 'dark sand before him');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().scoops >= 3, 'holding on, he digs on');
  await page.keyboard.up('e');
  const dug = await g();
  must(dug.back === dug.dug && dug.back >= 8 && (await line())?.includes(`${dug.back}／40`), `the sand is on his back and on the screen: ${await line()}`);
  await page.screenshot({ path: OUT + '/dug.png' });

  await page.evaluate(() => { window.__lw.giveIron(99); window.__lw.teleport(0, 5); });
  await until(() => window.__lw.gather().inter === 'give', 'the prompt to hand in');
  must((await page.textContent('#promptT')).includes('砂をわたす'), 'by the ship: hand it in');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().ship >= 40, 'all of it is in the ship');
  await frames(3);
  must((await g()).next === 2 && !(await g()).asking, 'still holding, he does not ask by mistake');
  await page.keyboard.up('e');
  const kept = await page.evaluate(() => ({ save: JSON.parse(localStorage['lw-save-v2']), ground: JSON.parse(localStorage['lw-ground-v1'] || 'null') }));
  must(kept.save.ext.iron.ship === 40 && kept.save.ext.iron.back === 0 && kept.save.ch1.gather === true, 'the hand-in is saved at once');
  must(kept.ground?.id === kept.save.ext.iron.id && kept.ground.map.length > 0, 'and so is the dug ground, in its own entry');

  await page.evaluate(() => window.__lw.giveIron(7));
  await page.reload({ timeout: 120000 });
  await until(() => window.__lw?.frames > 1, 'boot again');
  await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#continue').click(); });
  await inGather(page, 2);
  await frames(2);
  const s = await page.evaluate(() => window.__lw.S()), again = await g();
  must(s.p === 2 && !s.carry && !s.found && !s.matched, 'つづきから: the gathering time, and no part in his hands');
  must(again.ship === 40 && again.back === 7, 'the iron is still there');
  must(await page.evaluate((k) => { for (let x = -40; x < 40; x += 0.5) for (let z = -40; z < 40; z += 0.5) if (window.__lw.dug(x, z)) return true; return false; }), 'the ground is still dug');
  await page.screenshot({ path: OUT + '/again.png' });
  must((await page.textContent('#goalT')) === 'ミラに、次の部品のことを聞く', 'the goal is to ask her');

  await page.evaluate(() => window.__lw.teleport(0, 5));
  await until(() => window.__lw.gather().inter === 'give', 'hand in');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().ship === 47, 'handed in');
  await page.keyboard.up('e');
  await askNext(page, 2, { keys: true });
  await until(() => !document.querySelector('#sig').hidden, 'the signal of puzzle 2');
  must((await line())?.includes('47'), 'she is asked, puzzle 2 begins, the amounts stay');
  await page.screenshot({ path: OUT + '/p2.png' });
  must(!errors.length, 'no errors on the page ' + errors.join(' | '));
} catch (e) {
  console.log('FAIL', e.message, errors.join(' | '), JSON.stringify(await g().catch(() => null)));
  await page.screenshot({ path: OUT + '/fail.png' }).catch(() => {});
  process.exitCode = 1;
}
await b.close();
