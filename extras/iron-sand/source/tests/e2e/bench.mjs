// The workbench, throwing and raking as a player meets them, on a phone and on a PC: the order of the action button, the
// button that throws in the place of the view, the first tool, the save, the reminder.
// LW_URL=http://localhost:4173/ [LW_SHOTS=dir] [LW_W=844 LW_H=390] node tests/e2e/bench.mjs
import { askNext } from './gather-helper.mjs';

const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', shots = process.env.LW_SHOTS, SLOW = 240000;
const W = Number(process.env.LW_W || 844), H = Number(process.env.LW_H || 390), touch = process.env.LW_PC !== '1';
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
let page, failed = 0;
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const check = (ok, what, more = '') => {
  if (!ok) failed++;
  log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(more));
};
const at = (fn, arg, what) => page.waitForFunction(fn, arg, { timeout: SLOW, polling: 50 }).catch(() => { throw new Error('timed out waiting for: ' + what); });
const frames = async (n) => { const f = await page.evaluate(() => window.__lw.frames); await at((x) => window.__lw.frames >= x, f + n, 'frames'); };
const T = () => page.evaluate(() => window.__lw.tools()), G = () => page.evaluate(() => window.__lw.gather());
const shown = (s) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden'; }, s);
const text = (s) => page.evaluate((s) => document.querySelector(s)?.textContent, s);
const shot = async (n) => shots && page.screenshot({ path: `${shots}/${W}-${n}.png` });
const act = async () => (touch ? page.locator('#tAct').dispatchEvent('pointerdown', { pointerId: 9 }).then(() => page.locator('#tAct').dispatchEvent('pointerup', { pointerId: 9 })) : page.keyboard.press('e'));
async function open() {
  page = await ctx.newPage();
  page.on('pageerror', (e) => { failed++; console.log('[pageerror]', e.message); });
  await page.goto(url + (touch ? '?tier=phone' : '?tier=test'), { timeout: SLOW });
  await at(() => window.__lw?.frames > 1, null, 'the page');
  await page.evaluate(() => window.__lw.fastText(true));
}

await open();
await page.evaluate(() => document.querySelector('#start').click());
await at(() => !document.querySelector('#skip').hidden, null, 'skip');
await page.evaluate(() => document.querySelector('#skip').click());
await at(() => window.__lw.S().phase === 'play', null, 'puzzle 1');
await frames(2);
check((await T()).stage === 'none' && (await T()).seen && (await T()).here === null && !(await shown('#tThrow')), 'in puzzle 1 the heap lies there, and nothing speaks of a bench or of throwing');
if (touch) check(await shown('#tEye'), 'the view has its button');
await page.evaluate(() => window.__lw.toGather(1));
await at(() => window.__lw.line().mode === 'work', null, 'the first iron');
await frames(2);
let t = await T();
check(t.stage === 'wreck' && t.seen && t.lead === 'dig' && (await shown('#goalLead')), 'a wreck; the goal leads to the dark sand', t);
await page.evaluate(() => window.__lw.toBench());
await frames(2);
check((await T()).here === null && (await G()).inter !== 'bench', 'the wreck cannot be used yet');
await page.evaluate(() => { window.__lw.teleport(0, 11); window.__lw.giveIron(12); });
await frames(2);
t = await T();
check(t.lead === 'bring' && !t.canThrow, 'with twelve grains he is led to the ship', t);
if (touch) check(!(await shown('#tThrow')) && (await shown('#tEye')), 'nothing speaks of throwing yet');
const down = () => (touch ? page.locator('#tAct').dispatchEvent('pointerdown', { pointerId: 9 }) : page.keyboard.down('e')), up = () => (touch ? page.locator('#tAct').dispatchEvent('pointerup', { pointerId: 9 }) : page.keyboard.up('e'));
const giveAll = async (what) => { await page.evaluate(() => window.__lw.teleport(0, 5)); await at(() => window.__lw.gather().inter === 'give', null, 'the ship takes it'); await down(); await at((n) => window.__lw.gather().back === 0, null, what); await up(); };
await giveAll('the first iron is in the ship');
await at(() => !window.__lw.line().driving && window.__lw.line().plates.seated.length === 1, null, 'he has driven it home: only then does the bench call him');

// the bench
await page.evaluate(() => { window.__lw.toBench(); window.__lw.giveIron(5); });
await at(() => window.__lw.gather().inter === 'bench', null, 'the bench before the sand on his back');
await frames(1);
check((await T()).lead === 'raise' && (await text('#promptT')).includes('作業台をつくる'), 'he may put it together', await text('#promptT'));
await shot('bench-ready');
await page.evaluate(() => {
  const look = () => {
    if (document.querySelector('.bench-page.on')) return;
    if (window.__lw.tools().visits === 1) window.aside = true;
    requestAnimationFrame(look);
  };
  look();
});
await act();
await at(() => window.__lw.tools().stage === 'up', null, 'the bench stands');
await at(() => window.__lw.tools().visits === 1, null, 'the first time the page opens by itself');
await at(() => document.querySelector('.bench-page.on'), null, 'the page is seen');
check(await page.evaluate(() => window.aside), 'the view moved aside before that');
await shot('page-first');
await page.evaluate(() => window.__lw.openBench(false));
await frames(2);
check((await T()).lead === 'open' && (await text('#promptT')).includes('作業台を開く'), 'closed, he is led to open it', await text('#promptT'));
// a press that lasts some frames, as a finger's does
if (touch) await page.locator('#tAct').dispatchEvent('pointerdown', { pointerId: 9 });
else await page.keyboard.down('e');
await at(() => window.__lw.tools().visits === 2, null, 'its page');
await frames(3);
check((await G()).back === 5, 'the press that opened it hands nothing in', await G());
if (touch) await page.locator('#tAct').dispatchEvent('pointerup', { pointerId: 9 });
else await page.keyboard.up('e');
await page.evaluate(() => { window.__lw.toBench(); window.__lw.openBench(); });
await frames(3);
check((await shown('.bench-page')) && !(await shown('#prompt')) && !(await shown('#tAct')), 'one page, nothing else presses');
// he stands while he chooses, also with the stick still pushed; pushed anew (below) it closes
const spot = () => page.evaluate(() => { const { x, z } = window.__lw.bolt(); return [x, z].map((v) => v.toFixed(2)).join(' '); });
const stood = await spot();
await page.evaluate(() => { window.__lw.openBench(false); });
await page.keyboard.down('a');
await page.evaluate(() => window.__lw.openBench());
await frames(1);
const from = await spot();
await frames(6);
check((await T()).open && Math.hypot(...(await spot()).split(' ').map((v, i) => v - from.split(' ')[i])) < 0.6, 'he comes to a stand before it, the key still down', [stood, from, await spot()]);
await page.keyboard.up('a');
await page.evaluate(() => window.__lw.toBench());
await frames(2);
t = await T();
check(JSON.stringify(t.offers.map((o) => o.id + ' ' + o.state)) === '["width can"]' && (await page.locator('.bench-page [data-tool]').count()) === 1, 'one tool, and nothing else', t.offers);
check(!(await shown('.bench-page .bp-note')) && (await page.evaluate(() => document.querySelector('.bench-page [data-give]').classList.contains('gone'))), 'no word of what comes later, and nothing to hand in here');
await shot('bench-one');
await at(() => document.querySelector('.bench-page.on'), null, 'its page');
if (touch) await page.evaluate(() => document.querySelector('.bench-page [data-tool=width]').click());
else {
  await frames(3);
  await page.keyboard.press('e'); // the keys are on the only card, and his own key makes it
}
await at(() => !window.__lw.tools().open, null, 'the tool is on him, and the page closes by itself');
await frames(2);
t = await T();
let g = await G();
check(t.lv.width === 1 && t.worn.width === 1 && t.kit.rake === 0.8 && t.lead === 'comb', 'the first tool is made; he is sent over the dark sand', t);
check(g.ship === 0 && g.given === 12 && g.back > 5 && g.back === g.dug - 12, 'it cost twelve grains; his back kept its own, and what the rake gathered as he tried it', g);
await page.evaluate(() => window.__lw.toBench());
await frames(2);
check((await T()).here === null && !(await shown('.bench-page')), 'the bench has nothing for him until the tear is closed');
await askNext(page, 2);
g = await G();
check(g.given === 36 && g.ship === 24 && g.back === 0 && (await T()).lead === null && !(await shown('#goalLead')), 'the tear is closed: puzzle 2, and nothing leads him any more', g);

// throwing
await page.evaluate(() => { window.__lw.teleport(0, 11); window.__lw.giveIron(12); });
await frames(2);
check((await T()).canThrow, 'now he can throw', await T());
check(touch ? (await shown('#tThrow')) && !(await shown('#tEye')) : await page.evaluate(() => !document.querySelector('#kThrow').hidden), touch ? 'the view has given its place to throwing' : 'the help line names R');
await shot('throw-button');
await page.evaluate(() => window.__lw.cam({ yaw: 0, face: Math.PI }));
if (touch) { await page.locator('#tThrow').dispatchEvent('pointerdown', { pointerId: 7 }); await page.locator('#tThrow').dispatchEvent('pointerup', { pointerId: 7 }); }
else await page.keyboard.press('r');
await at(() => window.__lw.gather().ship >= 36, null, 'the first ball in the ship');
g = await G();
check(g.back === 0 && g.out === 0 && g.hits === 1 && g.ship === 39, 'every grain is over, and three more for the middle', g);
if (touch) {
  await page.evaluate(() => window.__lw.menu?.(true));
  await page.evaluate(() => document.querySelector('.mv-pause').click());
  check(await shown('.ch2-view-row'), 'the view is in the pause menu');
  await shot('pause-view');
  await page.evaluate(() => document.querySelector('.ch2-view-row [data-v="on"]').click());
  check(await page.evaluate(() => window.__lw.bolt().fp), 'and it works there');
  await page.evaluate(() => { document.querySelector('.ch2-view-row [data-v="off"]').click(); document.querySelector('.ch2-menu-close').click(); });
} else {
  await page.keyboard.press('f');
  check(await page.evaluate(() => window.__lw.bolt().fp), 'F is the view');
  await page.keyboard.press('f');
}

// the open bench
await page.evaluate(() => { window.__lw.toBench(); window.__lw.openBench(); });
await frames(2);
// the view chosen while it is open is the view afterwards
const fp = () => page.evaluate(() => window.__lw.bolt().fp);
const view = async (eyes) => {
  if (!touch) return page.keyboard.press('f');
  await page.evaluate(() => document.querySelector('.mv-pause').click());
  await page.evaluate((v) => { document.querySelector(`.ch2-view-row [data-v="${v}"]`).click(); document.querySelector('.ch2-menu-close').click(); }, eyes ? 'on' : 'off');
};
await view(true);
await page.evaluate(() => window.__lw.openBench(false));
await frames(2);
check(await fp(), 'his eyes, chosen at the bench, stay when it closes');
await page.evaluate(() => { window.__lw.toBench(); window.__lw.openBench(); });
await frames(2);
check((await fp()) && !(await page.evaluate(() => !window.__lw.tools().open)), 'and it opens for one who sees through them');
await view(false);
await page.evaluate(() => window.__lw.openBench(false));
await frames(2);
check(!(await fp()), 'and so does the view from behind');
await page.evaluate(() => { window.__lw.giveIron(5); window.__lw.toBench(); window.__lw.openBench(); });
await frames(2);
t = await T();
check(JSON.stringify(t.offers.map((o) => o.id + ' ' + o.state)) === '["width short","basket short","throw short"]', 'three tools', t.offers);
await shot('bench-page');
// the sand on his back goes over from here too
await page.locator('.bench-page [data-give]').dispatchEvent('pointerdown', { pointerId: 5 });
await at(() => window.__lw.gather().back === 0, null, 'handed in at the bench');
await page.locator('.bench-page').dispatchEvent('pointerup', { pointerId: 5 });
await frames(2);
g = await G();
check(g.ship === 44, 'five more in the ship', g);
await page.keyboard.down('s');
await at(() => !window.__lw.tools().open, null, 'walking closes the page');
await page.keyboard.up('s');
await frames(2);
check(!(await shown('.bench-page')) && (await shown('#goal')), 'closed by walking on, and everything is back');
// a finger still down, or a double tap, buys nothing; leaving in the middle of the work loses nothing
await page.evaluate(() => { window.__lw.giveShip(200); window.__lw.toBench(); });
await frames(1);
const tap = (open) => page.evaluate((open) => { if (open) window.__lw.openBench(); const e = document.querySelector('[data-tool=basket]'), o = { bubbles: true, detail: 1 }; e.dispatchEvent(new PointerEvent('pointerdown', o)); e.dispatchEvent(new MouseEvent('click', o)); }, open);
await tap(true);
check((await T()).lv.basket === 0, 'a tap that came with the opening buys nothing');
await at(() => window.__lw.tools().open, null, 'open');
await frames(6);
await tap(); await tap();
await page.evaluate(() => window.__lw.openBench(false));
await frames(2);
t = await T();
check(t.lv.basket === 1 && t.kit.cap === 100, 'then one tap buys one level, and it is his though he left at once', t.lv);
await page.evaluate(() => { window.__lw.openBench(); });
await frames(2);
const box = await page.evaluate(() => { const r = document.querySelector('.bench-page').getBoundingClientRect(); return [r.left, r.top, innerWidth - r.right, innerHeight - r.bottom]; });
check(box.every((v) => v >= 0), 'the page fits the screen', box);
await page.evaluate(() => window.__lw.openBench(false));

if (!touch) {
  // the keyboard: one press, one level, with Enter held and with Space
  await page.evaluate(() => { window.__lw.giveShip(3000); window.__lw.toBench(); window.__lw.openBench(); });
  await frames(6);
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 6; i++) { await page.keyboard.down('Enter'); await frames(1); }
  await page.keyboard.up('Enter');
  check((await T()).lv.throw === 1, 'Enter held down buys one level', (await T()).lv);
  await at(() => !document.querySelector('.bp-row .now'), null, 'made');
  await page.keyboard.press(' ');
  await frames(1);
  check((await T()).lv.throw === 2 && (await T()).open, 'Space buys as well', (await T()).lv);
  await page.evaluate(() => window.__lw.openBench(false));
}

// the rake
await page.evaluate(() => window.__lw.toIron(14));
await frames(2);
const raked = await page.evaluate(() => { const a = Math.atan2(window.__lw.bolt().z, window.__lw.bolt().x), d = Math.hypot(window.__lw.bolt().x, window.__lw.bolt().z); return window.__lw.rakeTo(Math.cos(a) * (d + 6), Math.sin(a) * (d + 6)); });
check(raked >= 4, 'six metres of dark sand give grains', raked);

// the reminder
await page.evaluate(() => { window.__lw.giveShip(100); window.__lw.remindIn(0.05); });
await at(() => document.querySelector('.bench-remind.on'), null, 'the faint reminder');
check((await text('.bench-remind')) === '作業台で強化する', 'its words');
await page.waitForTimeout(1500);
await shot('remind');
await page.evaluate(() => { window.__lw.toBench(); window.__lw.openBench(); });
await frames(2);
check(!(await T()).remind && (await T()).reminder.n === 0, 'opening the bench begins it anew');
await page.evaluate(() => window.__lw.openBench(false));

// saved and gone on with
const before = await T(), iron = await G();
await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
const ground = await page.evaluate(() => JSON.parse(localStorage.getItem('lw-ground-v1')));
check(typeof ground?.comb === 'string' && ground.comb.length > 4, 'the combed ground is beside the save', ground);
await page.close();
await open();
await page.evaluate(() => document.querySelector('#continue').click());
await at(() => window.__lw.S().p === 2 && window.__lw.S().phase === 'play' && !window.__lw.S().gather, null, 'puzzle 2 again');
await frames(3);
t = await T();
g = await G();
check(JSON.stringify(t.lv) === JSON.stringify(before.lv) && t.up && t.kit.rake === 0.8, 'tools and bench are back', t);
check(g.back === iron.back && g.ship === iron.ship + iron.out && g.given === iron.given + iron.out, 'and every grain', [g, iron]);
if (touch) check((await shown('#tThrow')) && !(await page.evaluate(() => window.__lw.bolt().fp)), 'he can throw at once, seen from behind');

// in puzzle 2 the signal waits while he stands at the bench
await page.evaluate(() => window.__lw.toBench());
await frames(3);
check(await page.evaluate(() => document.querySelector('#sig').classList.contains('rests')) && (await G()).inter === 'bench', 'the signal of puzzle 2 rests at the bench');
await shot('p2-bench');
await browser.close();
log(failed ? `${failed} FAILED` : 'ALL OK');
process.exit(failed ? 1 : 0);
