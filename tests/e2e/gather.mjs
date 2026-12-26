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

  const label = () => page.evaluate(() => [document.querySelector('#tAct').textContent, document.querySelector('#prompt').hidden ? '' : document.querySelector('#promptT').textContent]);
  // it begins calmly
  await page.evaluate(() => { window.__lw.teleport(5.7, 0.6); window.__lw.maxStep = 0.05; window.__lw.toGather(1); });
  await frames(3);
  must((await g()).calm && (await label()).join() === '…,' && (await page.evaluate(() => document.querySelector('#goal').classList.contains('goal-waits') && !window.__lw.sight().length)), 'at first nothing is said, framed or offered');
  await page.evaluate(() => { window.__lw.maxStep = 0.25; });
  await until(() => !window.__lw.gather().calm && window.__lw.gather().inter === 'dig' && !document.querySelector('#prompt').hidden, 'the first words');
  must((await label()).every((t) => t.includes('鉄を掘る')), 'where he stands on dark sand beside the ship, the first words are to dig');
  await until(() => window.__lw.sight().some((m) => m.id === 'iron' && m.text === '鉄' && m.box), 'his sight names the dark sand');
  must(true, 'a circle and one word: 鉄');
  // the next part, of which nobody has spoken: his hand right over it finds nothing
  await page.evaluate(() => { const t = window.__lw.t2(); window.__lw.teleport(t.x, t.z); });
  await until(() => window.__lw.gather().inter === 'dig', 'a dig over the antenna');
  await page.keyboard.down('e');
  await until(() => !document.querySelector('#toast').hidden, 'the answer to that dig');
  await page.keyboard.up('e');
  must(await page.evaluate(() => !window.__lw.S().found && window.__lw.gather().misses === 0), 'no part comes up before she has spoken of it, and it is no miss');
  // it has been named and read; whoever digs beside it is shown it once more
  await page.evaluate(() => { const L = window.__lw; L.teleport(15, 6); L.cam({ yaw: 0.6, pitch: 0.24, dist: 8, fp: false, face: 0.6 }); });
  await until(() => window.__lw.sight().some((m) => m.id === 'iron'), 'named from here');
  await until(() => !window.__lw.sight().some((m) => m.id === 'iron'), 'read, and gone');
  const pale = (await g()).inter === 'dig' && !(await g()).dark;
  await page.keyboard.down('e');
  await until(() => !document.querySelector('#toast').hidden, 'a dig in pale sand');
  await page.keyboard.up('e');
  await until(() => window.__lw.sight().some((m) => m.id === 'iron'), 'named again');
  must(pale, 'a dig in pale sand brings the circle back');
  // a quiet minute
  await page.evaluate(() => { window.__lw.fastText(false); window.__lw.quietFor(60); });
  await until(() => document.querySelector('#sub').textContent.includes('ト？'), 'she calls him');
  must((await g()).calls === 1 && (await g()).next === 2, 'after a quiet minute she calls him, and nothing begins');
  await until(() => !document.querySelector('#sub').dataset.who, 'the call has gone');
  await page.evaluate(() => { window.__lw.fastText(true); window.__lw.quietFor(61); });
  await frames(4);
  must((await g()).calls === 1, 'a minute later she leaves him in peace');

  await page.evaluate(() => window.__lw.toIron());
  await until(() => window.__lw.gather().dark, 'dark sand before him');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().scoops >= 3, 'holding on, he digs on');
  await page.keyboard.up('e');
  const dug = await g();
  must(dug.back === dug.dug && dug.back >= 8 && (await line())?.includes(`${dug.back}／40`), `the sand is on his back and on the screen: ${await line()}`);
  await page.screenshot({ path: OUT + '/dug.png' });

  // under the same finger he digs on, and does not hand in what he has just scooped up
  await page.evaluate(() => { window.__lw.maxStep = 0.05; });
  const before = await g();
  // begun a few steps off, gone on with at the ship
  await page.evaluate(() => window.__lw.toIron(9));
  await until(() => window.__lw.gather().dark, 'dark sand');
  await page.keyboard.down('e');
  await until((n) => window.__lw.gather().scoops > n, 'a scoop', before.scoops);
  await page.evaluate(() => window.__lw.toIron(5.5));
  await until((n) => window.__lw.gather().scoops > n + 3, 'he digs on with the button still down', before.scoops);
  await frames(4);
  must((await g()).ship === 0 && (await g()).back > before.back, `with the button still down he digs on, place after place, and hands nothing in: ${(await g()).back}`);
  await page.keyboard.up('e');
  await page.evaluate(() => { window.__lw.maxStep = 0.25; });

  // far from the ship with a full back: where the sand goes
  await page.evaluate(() => { window.__lw.giveIron(99); window.__lw.teleport(9, 20); const az = Math.atan2(-9, 20); window.__lw.cam({ yaw: -az - 0.25, pitch: 0.2, dist: 8, fp: false, face: Math.PI - az }); });
  await until(() => window.__lw.sight().some((m) => m.id === 'port' && m.text && m.box), 'a circle where the sand goes in');
  must(!(await page.evaluate(() => window.__lw.sight().some((m) => m.id === 'iron'))), 'the sand is not named again, the way into the ship is');
  must((await label())[0] === '…', 'with a full back the button steps back');
  await page.evaluate(() => { const az = Math.atan2(-9, 20); window.__lw.cam({ yaw: Math.PI - az }); });
  await until(() => [...document.querySelectorAll('.rk')].some((e) => /ロケット ▶|◀ /.test(e.textContent) && e.parentElement.style.display !== 'none'), 'the way home on the strip');
  must(true, 'the ship behind him: its mark waits at the edge of the strip');
  // a tap is a short hand-in, not nothing
  await page.evaluate(() => { window.__lw.teleport(0, 5); window.__lw.maxStep = 0.05; });
  await until(() => window.__lw.gather().inter === 'give', 'the prompt to hand in');
  must((await label())[0].includes('長押し'), 'the button says to hold it');
  await page.keyboard.press('e');
  await until(() => window.__lw.gather().ship > 0 && !window.__lw.gather().pouring, 'a little of it is in the ship');
  await frames(4);
  must((await g()).ship < 20 && (await g()).ship + (await g()).back === 40, `a tap hands in a little: ${(await g()).ship}`);
  // let go in the middle: it stops there
  await page.evaluate(() => { window.__lw.teleport(0, 5); window.__lw.maxStep = 0.05; });
  await until(() => window.__lw.gather().inter === 'give', 'the prompt to hand in');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().ship >= 12, 'some of it is in the ship');
  await page.keyboard.up('e');
  await frames(2);
  const part = await g();
  await frames(4);
  must(part.back > 0 && part.back + part.ship === 40 && (await g()).back === part.back && !part.pouring, `he lets go: ${part.ship} are in, ${part.back} stay on his back`);
  await page.evaluate(() => { window.__lw.maxStep = 0.25; });
  await until(() => window.__lw.gather().inter === 'give', 'the prompt to hand in');
  must((await page.textContent('#promptT')).includes('砂をわたす'), 'by the ship: hand it in');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().ship >= 40 && (window.__lw.maxStep = 0.001), 'all of it is in the ship'); // time nearly stands still
  await frames(3);
  must((await g()).next === 2 && !(await g()).asking, 'still holding, he does not ask by mistake');
  await page.keyboard.up('e');
  await page.keyboard.press('e');
  await frames(2);
  must(!(await g()).asking && (await g()).next === 2, 'a tap right after it is no question either');
  await page.evaluate(() => { window.__lw.maxStep = 0.25; });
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
