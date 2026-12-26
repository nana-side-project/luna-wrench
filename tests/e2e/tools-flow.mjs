// The bench and throwing as one piece: the first visit, all tools in an order of the player's own, what each gives and
// what Bolt wears for it, a ball that falls short, when 「作業台で強化する」 shows and when it does not, the page left in
// every state and opened again, and a game that goes on without any tool. (bench.mjs has the page's touches and
// throw-rake.mjs the feel of hand and rake.)
// LW_URL=http://localhost:4173/ [LW_SHOTS=dir] [LW_W=844 LW_H=390] node tests/e2e/tools-flow.mjs
import { askNext, inGather } from './gather-helper.mjs';

const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', shots = process.env.LW_SHOTS, SLOW = 150000, W = Number(process.env.LW_W || 844), H = Number(process.env.LW_H || 390);
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let page, failed = 0;
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const check = (ok, what, more = '') => {
  if (!ok) failed++;
  log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(more));
};
const at = (fn, arg, what) => page.waitForFunction(fn, arg, { timeout: SLOW, polling: 40 }).catch(() => { throw new Error('timed out waiting for: ' + what); });
const L = (fn, arg) => page.evaluate(fn, arg), G = () => L(() => window.__lw.gather()), T = () => L(() => window.__lw.tools());
const frames = async (n) => { const f = await L(() => window.__lw.frames); await at((x) => window.__lw.frames >= x, f + n, 'frames'); };
const shown = (s) => L((s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden'; }, s);
const shot = async (n) => shots && page.screenshot({ path: `${shots}/${W}-${n}.png` });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function boot() {
  page.on('pageerror', (e) => { failed++; console.log('[pageerror]', e.message); });
  await page.goto(url + '?tier=phone', { timeout: SLOW });
  await at(() => window.__lw?.frames > 1, null, 'the page');
  await L(() => window.__lw.fastText(true));
}
async function newGame(gather = true) {
  page = await (await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })).newPage();
  await boot();
  await L(() => document.querySelector('#start').click());
  await at(() => !document.querySelector('#skip').hidden, null, 'skip');
  await L(() => document.querySelector('#skip').click());
  await at(() => window.__lw.S().phase === 'play', null, 'puzzle 1');
  if (!gather) return;
  await L(() => window.__lw.toGather(1));
  await inGather(page, 2);
}
/** Closed as it stands, as when the phone is put away, and gone on with. What was his before and is after. */
async function reload(what) {
  const was = await L(() => { window.dispatchEvent(new Event('pagehide')); return { g: window.__lw.gather(), t: window.__lw.tools() }; });
  const ctx = page.context();
  await page.close();
  page = await ctx.newPage();
  await boot();
  await L(() => document.querySelector('#continue').click());
  await at(() => window.__lw.S().phase === 'play' && window.__lw.S().opened, null, 'going on');
  await frames(3);
  const g = await G(), t = await T();
  // all that is thrown is the ship's by then; not a grain is lost or made
  check(g.back === was.g.back && g.out === 0 && g.ship === was.g.ship + was.g.out && g.given === was.g.given + was.g.out && same(t.lv, was.t.lv) && same(t.kit, was.t.kit) && t.up === was.t.up && same(t.worn, t.lv) && !t.open && !t.aiming && !(await L(() => window.__lw.balls().length)), `reload ${what}: every grain, every level, and he wears them`, { was, g, t });
  return { g, t };
}
const buy = async (id) => {
  const lv = (await T()).lv[id];
  await at(() => !document.querySelector('.bp-row .now'), null, 'his hands are free');
  for (let i = 0; i < 20 && (await T()).lv[id] === lv; i++) {
    await L((id) => { const e = document.querySelector(`[data-tool=${id}]`), o = { bubbles: true, detail: 1 }; e?.dispatchEvent(new PointerEvent('pointerdown', o)); e?.dispatchEvent(new MouseEvent('click', o)); }, id);
    await frames(1);
  }
  return (await T()).lv[id] === lv + 1;
};
/** So many frames, whether the faint words were there in one of them. */
const reminded = async (n) => { let on = false; for (let i = 0; i < n; i++) { await frames(1); on ||= await L(() => !!document.querySelector('.bench-remind.on')); } return on; };

try {
  /* ---------- the first visit, and the page closed at every step of it ---------- */
  await newGame(false);
  check(!(await shown('#tThrow')) && (await shown('#tEye')), 'where nothing is gathered there is no throwing, and the view has its button');
  await L(() => window.__lw.toGather(1));
  await inGather(page, 2);
  await L(() => { window.__lw.teleport(0, 11); window.__lw.giveIron(12); });
  await frames(2);
  await L(() => window.__lw.throwNow(0));
  await at(() => window.__lw.balls().length === 1, null, 'the first ball in the air');
  let r = await reload('with the first ball in the air');
  check(r.t.stage === 'ready' && r.t.lead === 'raise', 'the ship has it, and he is led to the heap', r.t);
  await L(() => { window.__lw.teleport(0, 14); window.__lw.cam({ yaw: 0, face: Math.PI, dist: 8, pitch: 0.24 }); });
  await at(() => window.__lw.sight().some((s) => /作業台/.test(JSON.stringify(s))), null, 'the thin circle').then(() => check(true, 'the thin circle says 「作業台」'), (e) => check(false, e.message));
  await L(() => window.__lw.toBench());
  await at(() => window.__lw.gather().inter === 'bench', null, 'the bench under the button');
  await page.keyboard.press('e');
  await at(() => window.__lw.tools().open && !document.querySelector('.bench-page.on'), null, 'he puts it together');
  r = await reload('while he puts the bench together');
  check(r.t.up && r.t.lead === 'open' && r.t.visits === 0, 'it stands, and he is led to open it', r.t);
  await L(() => window.__lw.toBench());
  await at(() => window.__lw.gather().inter === 'bench', null, 'the bench again');
  await page.keyboard.press('e');
  await at(() => window.__lw.tools().visits === 1, null, 'its page');
  check(same((await T()).offers.map((o) => `${o.id} ${o.price}`), ['width 12', 'basket 90', 'throw 150']), 'three tools at first, with their prices', (await T()).offers);

  /* ---------- an order of his own: the first tool is not the rake ---------- */
  await L(() => { window.__lw.giveShip(4432 - 12); window.__lw.openBench(false); });
  await frames(1);
  await L(() => { window.__lw.toBench(); window.__lw.openBench(); });
  await frames(6);
  const order = ['throw', 'basket', 'basket', 'pull', 'width', 'basket', 'pull', 'width', 'throw', 'width'];
  const gives = { width: ['rake', 0.8, 1.3, 2.1], basket: ['cap', 100, 260, 700], throw: ['reach', 22, 34], pull: ['pull', 0.5, 1] }, body = { throw: ['GearArm'], pull: ['GearBack'], width: ['GearBack', 'Rake'], basket: [] };
  const have = { throw: 0, basket: 0, pull: 0, width: 0 };
  for (const [i, id] of order.entries()) {
    if (i < 3) check(!(await T()).offers.some((o) => o.id === 'pull'), `${i} made: 引きよせ is not there yet`);
    if (!(await buy(id))) throw new Error('could not make ' + id);
    have[id]++;
    if (i === 0) check((await T()).lead === null && !(await shown('#goalLead')), 'the first tool made, whichever it is: nothing leads him any more');
    await at((id) => window.__lw.tools().worn[id] === window.__lw.tools().lv[id], id, `${id} on him`);
    await frames(2);
    const t = await T(), [k, ...v] = gives[id];
    check(t.kit[k] === v[have[id] - 1] && t.lv[id] === have[id] && body[id].every((n) => t.body.includes(n)), `${id} ${have[id]}: ${k} ${v[have[id] - 1]}, and it is on him`, t);
    if (i === 3) {
      // magnets without a rake: grains come, no lines are drawn
      check(!t.body.includes('Rake') && t.kit.rake === 0, 'magnets without a rake');
      r = await reload('in the middle of making, page open');
      await L(() => { window.__lw.toBench(); window.__lw.openBench(); });
      await frames(6);
    }
  }
  let t = await T();
  check((await G()).ship === 0 && t.offers.every((o) => o.state !== 'can'), 'chapter 1 up to here costs 4,432 grains, no more and no less', [await G(), t.offers]);
  await shot('f1-all-made');
  await buy('width').then((ok) => check(!ok, 'and nothing more can be had'));

  /* ---------- the reminder, shown and not shown ---------- */
  const soon = () => L(() => window.__lw.remindIn(0.05));
  await L(() => { window.__lw.openBench(false); window.__lw.teleport(0, 16); window.__lw.setTools({ width: 1, basket: 0, throw: 0, pull: 0 }); });
  await frames(2);
  await soon();
  check(!(await reminded(4)) && (await T()).reminder.t === 0, 'no reminder while nothing can be paid for');
  await L(() => window.__lw.giveShip(95));
  await L(() => { window.__lw.toBench(); window.__lw.openBench(); });
  await frames(2);
  await soon();
  check(!(await reminded(3)), 'none while the bench is open');
  await L(() => { window.__lw.openBench(false); window.__lw.teleport(0, 16); window.__lw.remindIn(60); });
  await frames(2);
  const c0 = (await T()).reminder.t;
  await L(() => window.__lw.freeze(true));
  await page.waitForTimeout(2500);
  await L(() => window.__lw.freeze(false));
  const c1 = (await T()).reminder.t;
  check(c1 >= c0 && c1 - c0 < 1.2, 'a pause is not counted', [c0, c1]);
  await soon();
  await at(() => document.querySelector('.bench-remind.on'), null, 'the reminder');
  await page.waitForTimeout(1400);
  await shot('f2-remind');
  await at(() => !document.querySelector('.bench-remind.on'), null, 'it goes');
  t = await T();
  check(t.reminder.n === 1 && t.reminder.t < 3 && !t.remind, 'it goes by itself, and the next three minutes begin', t.reminder);
  await L(() => window.__lw.remindIn(90));
  check(!(await reminded(3)), 'after ninety more seconds it is not there again');
  await soon();
  await at(() => document.querySelector('.bench-remind.on'), null, 'the second reminder');
  check(true, 'but after three minutes');
  // where the words above his head stand it waits
  await L(() => window.__lw.teleport(0, 4.6));
  await at(() => !document.querySelector('#prompt').hidden, null, 'words above his head');
  await L(() => { const l = window.__lw; l.toBench(); l.openBench(); });
  await frames(2);
  await L(() => { window.__lw.openBench(false); window.__lw.teleport(0, 4.6); });
  await frames(3);
  await soon();
  check(!(await reminded(3)) && (await T()).reminder.n === 0, 'it does not spend itself where it cannot be seen', (await T()).reminder);
  await L(() => window.__lw.teleport(0, 16));
  await at(() => document.querySelector('.bench-remind.on'), null, 'the words that waited').then(() => check(true, 'and comes when the picture is clear'), (e) => check(false, e.message));
  await askNext(page, 2);
  await soon();
  check(!(await reminded(4)), 'none in a puzzle');
  check(await shown('#tThrow'), 'he may throw in puzzle 2');
  await reload('in puzzle 2');
  await page.context().close();

  /* ---------- a ball that falls short, and the page closed while he throws ---------- */
  await newGame();
  await L(() => { window.__lw.giveShip(300); window.__lw.setTools({ width: 1 }); window.__lw.teleport(0, 11); window.__lw.giveIron(5); });
  await frames(2);
  await L(() => window.__lw.throwNow(0));
  await at(() => window.__lw.gather().out === 0, null, 'one is in');
  await L(() => { window.__lw.teleport(0, 32); window.__lw.giveIron(30); window.__lw.cam({ yaw: 0, face: Math.PI }); });
  await frames(2);
  await page.keyboard.down('r');
  await at(() => window.__lw.lined()?.drawn, null, 'drawn back');
  r = await reload('drawn back');
  await page.keyboard.up('r');
  check(r.g.back === 30, 'the sand is on his back again', r.g);
  await L(() => { window.__lw.teleport(0, 32); window.__lw.throwNow(0); });
  await at(() => window.__lw.balls()[0]?.way === 'lie', null, 'it lies there');
  await page.waitForTimeout(2500);
  await frames(2);
  check((await L(() => window.__lw.balls()[0]?.way)) === 'lie' && (await G()).out === 30, 'too far off, it stays where it came down');
  // with little room on his back he takes a part of it
  const b0 = await L(() => window.__lw.balls()[0]);
  await L(() => window.__lw.giveIron(25));
  await L((b) => window.__lw.teleport(b.x + 0.5, b.z), b0);
  await at(() => window.__lw.gather().back === 40, null, 'as much as there is room for');
  const g = await G();
  check(g.out === 15 && (await L(() => window.__lw.balls().reduce((n, b) => n + b.n, 0))) === 15, 'the rest is a smaller ball', g);
  await reload('with a ball on the ground and a full back');
  await L(() => { window.__lw.teleport(0, 11); window.__lw.cam({ yaw: 0, face: Math.PI }); });
  await frames(2);
  await L(() => window.__lw.throwNow(60));
  await at(() => window.__lw.balls()[0]?.way === 'roll', null, 'wide, it rolls to the ship');
  await reload('while a ball rolls');

  /* ---------- a ball that lies about while the story goes on ---------- */
  await askNext(page, 2);
  await L(() => { window.__lw.teleport(0, 40); window.__lw.giveIron(20); });
  await frames(2);
  const n0 = (await G()).back;
  await L(() => window.__lw.throwNow(0));
  await at(() => window.__lw.balls()[0]?.way === 'lie', null, 'it lies there in puzzle 2');
  await L(() => { const t = window.__lw.t2(); window.__lw.teleport(t.x, t.z); });
  await frames(2);
  await page.keyboard.down('e');
  await at(() => window.__lw.S().carry, null, 'the part in his arms');
  await page.keyboard.up('e');
  await L(() => window.__lw.teleport(0, 4.6));
  await at(() => window.__lw.gather().inter === 'install', null, 'at the ship');
  await page.keyboard.down('e');
  await at(() => window.__lw.S().phase !== 'play', null, 'fitted');
  await page.keyboard.up('e');
  await at(() => !document.querySelector('#reward').hidden && !document.querySelector('#rwNext').hidden, null, 'the reward');
  await L(() => document.querySelector('#rwNext').click());
  if (await L(() => window.__lw.movie().id)) {
    await page.keyboard.down('Enter');
    await at(() => !window.__lw.movie().id, null, 'the movie skipped');
    await page.keyboard.up('Enter');
  }
  await inGather(page, 3);
  await frames(2);
  const kept = await L(() => window.__lw.balls());
  check(kept.length === 1 && kept[0].way === 'lie' && kept[0].n === n0 && (await G()).out === n0, 'the part fitted, a movie passed: the ball lies where it lay, with all its grains', [n0, kept]);
  await page.context().close();

  /* ---------- on without any tool ---------- */
  await newGame();
  await L(() => { window.__lw.giveShip(400); window.__lw.toBench(); window.__lw.raiseBench(); });
  await at(() => window.__lw.tools().visits === 1, null, 'the page');
  await frames(3);
  await page.locator('.bench-page [data-close]').click();
  await at(() => !window.__lw.tools().open, null, 'closed with nothing made');
  for (const n of [2, 3, 4]) {
    await askNext(page, n, { keys: n > 2 });
    t = await T();
    check(t.made === 0 && t.lead === null && !(await shown('#goalLead')) && !t.remind, `puzzle ${n} begins without a tool, and nothing speaks of the bench`, t);
    await soon();
    check(!(await reminded(2)), '... nor later in it');
    if (n === 4) break;
    await L((n) => window.__lw.toGather(n), n);
    await inGather(page, n + 1);
    await L(() => window.__lw.teleport(0, 15));
    await at(() => !window.__lw.gather().calm, null, 'the calm is over');
    await soon();
    check((await T()).lead === 'open' && !(await reminded(3)), 'between the puzzles one line leads to the first tool, and no faint words beside it');
  }
} catch (e) {
  failed++;
  console.log('FAIL', e.message);
  if (shots) await page.screenshot({ path: `${shots}/fail-tools.png` }).catch(() => {});
}
await browser.close();
log(failed ? `${failed} FAILED` : 'ALL OK');
process.exit(failed ? 1 : 0);
