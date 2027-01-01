// The first iron, in line (docs/ARCHITECTURE.md), with the keys a player uses: it begins with a look at the tear that his first
// step ends, one line says what to do, nothing else is offered, dark sand comes up, the amounts show, a hand-in can be let
// go and taken up again, whoever does not go on is helped, all of it is kept, the ship is asked for each plate, and when the
// tear is closed puzzle 2 begins by itself. LW_URL, LW_OUT as in run-all.
import { leaveScene } from './leave-helper.mjs';
import { mkdirSync } from 'node:fs';
import { LINE_STEPS, inGather } from './gather-helper.mjs';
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
  const label = () => page.evaluate(() => [document.querySelector('#tAct').textContent, document.querySelector('#prompt').hidden ? '' : document.querySelector('#promptT').textContent]);
  const L = () => page.evaluate(() => window.__lw.line());
  const goal = () => page.evaluate(() => [document.querySelector('#goalT').textContent, document.querySelector('#goalLead').hidden ? '' : document.querySelector('#goalLead').textContent]);
  // it begins calmly, in the dark and then with a look at the tear
  const hear = () => page.evaluate(() => { window.__said = ''; const s = document.querySelector('#sub'); new MutationObserver(() => { if (s.textContent.length > 3) window.__said += s.textContent + '|'; }).observe(s, { childList: true, characterData: true, subtree: true }); });
  await hear();
  await page.evaluate(() => { window.__lw.maxStep = 0.02; window.__lw.toGather(1); });
  await frames(3);
  must((await L()).mode === 'dark' && (await L()).calls.call === 0 && Number(await page.evaluate(() => document.querySelector('.mv-veil').style.opacity)) === 1, 'it is dark after the movie');
  await page.evaluate(() => { window.__lw.maxStep = 0.25; });
  await until(() => window.__lw.line().mode === 'view' && (window.__lw.maxStep = 0.02), 'the view on the tear');
  await frames(2);
  must((await L()).calls.call === 0 && (await page.evaluate(() => window.__said.includes('……コエ……ガ……ザザッ……'))), 'she begins to speak');
  must((await g()).calm && (await page.evaluate(() => document.querySelector('#stage').matches('.watch.scene') && !['#goal', '#tAct', '#joy', '#prompt'].some((q) => document.querySelector(q).checkVisibility({ visibilityProperty: true })) && !window.__lw.sight().length && !!window.__lw.op().cineCam)), 'nothing is framed or offered meanwhile');
  await page.screenshot({ path: OUT + '/tear.png' });
  await page.evaluate(() => { window.__lw.maxStep = 0.25; });
  await until(() => window.__lw.line().calls.call === 1, 'the spark');
  must((await L()).mode === 'view' && (await L()).t < 3, 'and the tear sparks and cuts her off');
  await leaveScene(page, () => window.__lw.line().mode === 'work');
  const early = (await L()).t;
  await frames(2);
  must((await goal()).join() === '船の穴を、鉄でふさぐ,黒い砂を掘る' && (await line()) === null, 'then one line says what to do, and there are no amounts yet');
  must((await L()).step === 'dig' && early < 4.6, 'the word that leaves ended the view');
  await until(() => !window.__lw.op().cineCam && !window.__lw.op().release && window.__lw.sight().some((m) => m.id === 'iron' && m.text === '鉄' && m.box), 'his sight names the dark sand');
  must(true, 'a circle and one word: 鉄');
  await page.evaluate(() => window.__lw.teleport(0, 4.4));
  await frames(2);
  must((await g()).inter !== 'talk' && (await page.evaluate(() => document.querySelector('#tThrow').hidden)), 'at the ship there is nothing to ask, and nothing to throw');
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
  // forty seconds without going on
  await page.evaluate(() => { window.__lw.stuckFor(39.8); });
  await until(() => window.__lw.line().calls.rise === 1 && [...document.querySelector('#goal').classList].some((c) => c.startsWith('ch2-glow')), 'the goal glows, and the light of the tear rises');
  must((await g()).next === 2 && (await L()).step === 'dig' && (await page.evaluate(() => !document.querySelector('#sub').dataset.who)), 'nothing begins and nobody speaks');
  const tried = (await L()).calls.again;
  await until((n) => window.__lw.line().calls.again > n, 'the ship tries again, softly', tried);
  must(true, 'every few seconds the ship tries to speak again');

  // one scoop right beside the ship, and let go: what the line says is what the button does
  await page.evaluate(() => window.__lw.toIron(5.5));
  await until(() => window.__lw.gather().dark, 'dark sand beside the ship');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().scoops >= 1, 'a scoop');
  await page.keyboard.up('e');
  await frames(2);
  must((await L()).step === 'dig' && (await g()).back > 0 && (await g()).inter === 'dig' && (await g()).dark && Math.hypot(...(await page.evaluate(() => [window.__lw.bolt().x, window.__lw.bolt().z]))) < 6.5, 'too little yet, and dark sand under his hand: the button digs on, also beside the ship');
  await page.evaluate(() => window.__lw.toIron());
  await until(() => window.__lw.gather().dark, 'dark sand before him');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().scoops >= 4, 'holding on, he digs on');
  await page.keyboard.up('e');
  const dug = await g();
  must((await L()).step === 'bring' && (await goal())[1] === 'ロケットへ、砂をわたす', 'twelve grains: now bring them');
  must(dug.back === dug.dug && dug.back >= 12 && (await line())?.includes(`${dug.back}／40`), `the sand is on his back and on the screen: ${await line()}`);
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
  must((await L()).step === 'bring' && (await L()).asked === 0, 'that is not enough yet');
  // let go in the middle: it stops there
  await page.evaluate(() => { window.__lw.teleport(0, 5); window.__lw.maxStep = 0.05; });
  await until(() => window.__lw.gather().inter === 'give', 'the prompt to hand in');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().ship >= 6, 'some of it is in the ship');
  await page.keyboard.up('e');
  await frames(2);
  const part = await g();
  await frames(4);
  must(part.ship < 12 && part.back + part.ship === 40 && (await g()).back === part.back && !part.pouring, `he lets go: ${part.ship} are in, ${part.back} stay on his back`);
  await page.evaluate(() => { window.__lw.maxStep = 0.25; });
  await until(() => window.__lw.gather().inter === 'give', 'the prompt to hand in');
  must((await page.textContent('#promptT')).includes('砂をわたす'), 'by the ship: hand it in');
  await page.keyboard.down('e');
  await until(() => window.__lw.gather().ship >= 40, 'all of it is in the ship');
  await frames(3);
  await page.keyboard.up('e');
  must((await L()).step === 'raise' && (await L()).asked === 1 && (await L()).lined === 0, 'the first plate is asked for, and the bench is next');
  const kept = await page.evaluate(() => ({ save: JSON.parse(localStorage['lw-save-v2']), ground: JSON.parse(localStorage['lw-ground-v1'] || 'null') }));
  must(kept.save.ext.iron.ship === 40 && kept.save.ext.iron.back === 0 && kept.save.ch1.gather === true && kept.save.ch1.lined === 0, 'the hand-in is saved at once');
  must(kept.ground?.id === kept.save.ext.iron.id && kept.ground.map.length > 0, 'and so is the dug ground, in its own entry');

  await page.evaluate(() => window.__lw.giveIron(7));
  await page.reload({ timeout: 120000 });
  await until(() => window.__lw?.frames > 1, 'boot again');
  await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#continue').click(); });
  await inGather(page, 2);
  await frames(2);
  const s = await page.evaluate(() => window.__lw.S()), again = await g();
  must(s.p === 2 && !s.carry && !s.found && !s.matched, 'つづきから: the first iron, and no part in his hands');
  must(again.ship === 40 && again.back === 7, 'the iron is still there');
  must(await page.evaluate((k) => { for (let x = -40; x < 40; x += 0.5) for (let z = -40; z < 40; z += 0.5) if (window.__lw.dug(x, z)) return true; return false; }), 'the ground is still dug');
  await page.screenshot({ path: OUT + '/again.png' });
  must((await goal()).join() === '船の穴を、鉄でふさぐ,作業台をつくる' && (await L()).mode === 'work' && (await L()).asked === 1, 'at the same step, with the plate that was closed');

  // the bench and the first tool; while it wants to be made no sand is taken
  await page.evaluate(() => window.__lw.teleport(0, 5));
  await frames(2);
  must((await g()).inter !== 'give', 'nothing else is offered at the ship');
  await LINE_STEPS.raise(page);
  await LINE_STEPS.open(page);
  must((await L()).step === 'comb' && (await goal())[1] === '黒い砂の上を歩く' && (await L()).toolAt === 40, 'then the way over the dark sand');
  // in parts: first the little he has, with what the rake gathered as he tried it (how much that is follows from the sand there)
  await LINE_STEPS.seal(page);
  must((await g()).back === 0 && (await L()).asked === 2 && (await L()).step === 'comb', 'a few grains: one plate more, and he goes for the rest');
  const few = (await g()).given - (await L()).toolAt;
  must(few >= 8 && few < 20, `the first part is ${few}`);
  await page.evaluate((n) => window.__lw.giveIron(n), 24 - few - 1);
  await frames(2);
  must((await L()).step === 'comb', 'one too few is not enough');
  await LINE_STEPS.comb(page);
  await page.evaluate(() => window.__lw.giveIron(99));
  await frames(2);
  must((await L()).step === 'seal' && (await goal())[1] === 'ロケットへ、砂をわたす', 'as soon as he has what is missing, he is sent home');
  await page.evaluate(() => window.__lw.teleport(0, 5));
  await until(() => window.__lw.gather().inter === 'give', 'hand in');
  // from here on: after his last blow on the plates she speaks sooner than a slow machine has taken its pictures
  await hear();
  await page.keyboard.down('e');
  await until(() => window.__lw.line().mode === 'end' && window.__lw.line().t > 0.2 && (window.__lw.maxStep = 0.02), 'the tear is closed');
  const end = await g(), l = await L();
  must(end.given - l.toolAt === 24 && end.back === 40 - (24 - few) && l.asked === 4 && l.lined === 1, `the hand-in stops by itself at 24, ${end.back} stay on his back`);
  must(!!(await page.evaluate(() => window.__lw.op().cineCam)) && end.inter === null, 'the view is on the tear once more');
  await frames(6);
  await page.screenshot({ path: OUT + '/closed.png' });
  await page.keyboard.up('e');
  await page.evaluate(() => { window.__lw.maxStep = 0.25; });
  await until(() => !window.__lw.S().gather, 'puzzle 2 by itself');
  must((await L()).settled === l.settled && (await L()).asked === 5, 'the plates that still fly are left alone, and the next is asked for');
  await until(() => !document.querySelector('#sig').hidden && window.__lw.line().mode === 'off' && !window.__lw.op().cineCam, 'the signal of puzzle 2, and the view behind him');
  await until(() => window.__said.includes('アンテナ'), 'she speaks');
  must(await page.evaluate(() => window.__said.indexOf('……コエ……デタ。……アリガト。') >= 0 && window.__said.indexOf('デタ') < window.__said.indexOf('アンテナ')), 'first she thanks him: her voice is back');
  must((await goal()).join() === '通信アンテナを探す,' && !(await page.evaluate(() => document.querySelector('#tThrow').hidden && document.querySelector('#kThrow').hidden)), 'puzzle 2 has begun by itself, she speaks, and he can throw');
  must(await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); return JSON.parse(localStorage['lw-save-v2']).ch1.lined === 1; }), 'and so it is saved');
  await frames(3);
  must(!(await page.evaluate(() => window.__lw.sight().some((m) => m.id === 'bench'))), 'and no circle draws him to a bench where there is nothing to make');
  await page.screenshot({ path: OUT + '/p2.png' });
  must(!errors.length, 'no errors on the page ' + errors.join(' | '));
} catch (e) {
  console.log('FAIL', e.message, errors.join(' | '), JSON.stringify(await g().catch(() => null)));
  await page.screenshot({ path: OUT + '/fail.png' }).catch(() => {});
  process.exitCode = 1;
}
await b.close();
