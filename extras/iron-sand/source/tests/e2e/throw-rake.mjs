// Throwing a ball of sand and pulling the rake as a player does it, on a phone and on a PC: the line he aims by, turning
// finely (by key, by stick, by a second finger), the middle, a ball that falls short and is thrown again, first person,
// the lines in the soil with prints on top of them, where the rake is raised, the pull, and all of it after a reload.
// LW_URL=http://localhost:4173/ [LW_SHOTS=dir] [LW_W=844 LW_H=390] [LW_PC=1] node tests/e2e/throw-rake.mjs
import { askNext } from './gather-helper.mjs';

const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', shots = process.env.LW_SHOTS, SLOW = 150000;
const touch = process.env.LW_PC !== '1', W = Number(process.env.LW_W || (touch ? 844 : 1280)), H = Number(process.env.LW_H || (touch ? 390 : 720));
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: touch, reducedMotion: 'no-preference' });
let page, failed = 0;
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const check = (ok, what, more = '') => {
  if (!ok) failed++;
  log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(more));
};
const at = (fn, arg, what) => page.waitForFunction(fn, arg, { timeout: SLOW, polling: 50 }).catch(() => { throw new Error('timed out waiting for: ' + what); });
const frames = async (n) => { const f = await page.evaluate(() => window.__lw.frames); await at((x) => window.__lw.frames >= x, f + n, 'frames'); };
const L = (fn, arg) => page.evaluate(fn, arg), G = () => L(() => window.__lw.gather()), T = () => L(() => window.__lw.tools()), lined = () => L(() => window.__lw.lined()), balls = () => L(() => window.__lw.balls());
const shot = async (n) => shots && page.screenshot({ path: `${shots}/${W}-${n}.png` });
const finger = (type) => page.locator('#tThrow').dispatchEvent(type, { pointerId: 7 });
const press = () => (touch ? finger('pointerdown') : page.keyboard.down('r')), letGo = () => (touch ? finger('pointerup') : page.keyboard.up('r'));
/** d m from the ship at a bearing, facing her but for `off` rad. */
const stand = async (d, a, off = 0, fp = false) => {
  await L(([d, a, off, fp]) => { const l = window.__lw, x = Math.sin(a) * d, z = Math.cos(a) * d; l.teleport(x, z); l.cam({ yaw: a + off, face: a + Math.PI + off, dist: 8, pitch: 0.24, fp, fpPitch: 0.06 }); }, [d, a, off, fp]);
  await frames(2);
};
async function open() {
  page = await ctx.newPage();
  page.on('pageerror', (e) => { failed++; console.log('[pageerror]', e.message); });
  await page.goto(url + (touch ? '?tier=phone' : '?tier=test'), { timeout: SLOW });
  await at(() => window.__lw?.frames > 1, null, 'the page');
  await L(() => window.__lw.fastText(true));
}

await open();
await L(() => document.querySelector('#start').click());
await at(() => !document.querySelector('#skip').hidden, null, 'skip');
await L(() => document.querySelector('#skip').click());
await at(() => window.__lw.S().phase === 'play', null, 'puzzle 1');
await L(() => window.__lw.toGather(1));
await askNext(page, 2);

/* ---------- the first throw, wide of the mark: every one gets there until one is in ---------- */
await stand(12, 1.1, 0);
await L(() => { window.__lw.giveIron(20); window.__lw.throwNow(70); });
await at(() => window.__lw.balls().some((b) => b.way === 'lie'), null, 'it comes down beside the ship');
await shot('t0-first-wide');
await at(() => window.__lw.gather().ship === 44, null, 'and goes home by itself');
check((await G()).hits === 1 && (await balls()).length === 0, 'the first ball gets there wherever he throws it');

/* ---------- aiming ---------- */
await L(() => window.__lw.giveIron(30));
await stand(13, 0.4, 0.55);
await press();
await at(() => window.__lw.lined()?.drawn, null, 'he stands drawn back');
let j = await lined();
check(j.kind === 'wide', 'facing past her it would go wide', j);
await frames(3);
await shot('t1-wide');
await L(() => (window.__lw.maxStep = 0.08));
const before = await L(() => window.__lw.bolt());
await page.keyboard.down('d');
await at(() => window.__lw.lined()?.kind === 'in', null, 'turned back towards her');
await at(() => window.__lw.lined()?.centre, null, 'and to the middle');
await page.keyboard.up('d');
await frames(4);
const now = await L(() => window.__lw.bolt());
check(Math.hypot(now.x - before.x, now.z - before.z) < 0.05, 'he only turns, he does not walk', [before, now]);
check((await L(() => window.__lw.feel().intake)) > 0.5, 'the hatch opens before him');
await shot('t2-middle');
await L(() => (window.__lw.maxStep = 0.25));
await letGo();
await at(() => window.__lw.balls()[0]?.t > 1.2, null, 'in the air');
let g = await G();
check(g.back === 0 && g.out === 30, 'all of it is in the ball', g);
await shot('t3-air');
await at(() => /＋39　まんなか/.test(document.querySelector('.iron-line')?.textContent), null, 'in, and it is said');
await shot('t4-in');
g = await G();
check(g.ship === 83, 'three tenths more for the middle', g);

/* ---------- too far: it lies there, he picks it up and throws again ---------- */
await L(() => window.__lw.giveIron(40));
await stand(30, 0.9);
if (touch) check(await L(() => document.querySelector('#tThrow').classList.contains('far') && !document.querySelector('#tThrow').classList.contains('full')), 'the button says: nearer, and is not lit');
await press();
await at(() => window.__lw.lined()?.drawn, null, 'drawn back');
check((await lined()).kind === 'short', 'too far for his arm');
await frames(3);
await shot('t5-short');
await letGo();
await at(() => window.__lw.balls()[0]?.way === 'lie' && window.__lw.balls()[0].t > 1.6, null, 'it lies there');
const [b] = await balls();
check(Math.abs(Math.hypot(b.x, b.z) - 16) < 1 && (await G()).out === 40, 'fourteen metres nearer, and it stays there', b);
await at(() => window.__lw.sight().some((s) => /投げた砂/.test(s.text)), null, 'his sight names it').then(() => check(true, 'his sight names it, straight before him, and his own back does not hide it'), (e) => check(false, e.message));
check(await L(() => /また投げられる/.test(document.querySelector('#hint').textContent) && !document.querySelector('#hint').hidden && getComputedStyle(document.querySelector('.compass .way.dot')).display !== 'none'), 'one line says what to do, and a dot stands on the compass');
await shot('t5-lies-ahead');
await stand(23, 1.05);
await shot('t6-lies');
await stand(17, 0.9);
await at(() => window.__lw.gather().back === 40, null, 'taken up again by walking there');
check((await balls()).length === 0 && (await G()).out === 0, 'all of it');
await stand(14, 0.9);
await L(() => window.__lw.throwNow(8));
await at(() => window.__lw.gather().ship === 123, null, 'thrown on from there');
check(true, 'and in');

/* ---------- running, and through his own eyes ---------- */
await L(() => window.__lw.giveIron(10));
await stand(16, 2.2);
await page.keyboard.down('w');
await frames(2);
await press();
await letGo();
await at(() => window.__lw.gather().out > 0, null, 'a short press throws as he runs');
check((await L(() => window.__lw.bolt())).v > 1, 'he runs on');
await page.keyboard.up('w');
await at(() => window.__lw.gather().out === 0, null, 'in');
await L(() => window.__lw.giveIron(10));
await stand(12, 2.2, 0, true);
await press();
await at(() => window.__lw.lined()?.drawn, null, 'drawn back');
await frames(3);
check((await L(() => window.__lw.bolt())).fp && (await lined()).kind === 'in', 'in first person he throws the way he looks');
await shot('t7-eyes');
await letGo();
await at(() => window.__lw.gather().out > 0, null, 'off');
await at(() => window.__lw.gather().out === 0, null, 'in');
await L(() => window.__lw.cam({ fp: false }));

/* ---------- real fingers: one holds the button, another turns him, on the stick and on the picture ---------- */
if (touch) {
  const cdp = await ctx.newCDPSession(page), send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const mid = (id) => L((id) => { const r = document.querySelector(id).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, id);
  const face = () => L(() => window.__lw.lined()?.dir), turned = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  await L(() => { window.__lw.giveIron(10); window.__lw.maxStep = 0.08; });
  await stand(13, 0.4, 0.55);
  const one = { ...(await mid('#tThrow')), id: 1 }, stick = { ...(await mid('#joy')), id: 2 };
  await send('touchStart', one);
  await at(() => window.__lw.lined()?.drawn, null, 'drawn back under a finger');
  // the thumb that holds it slides: a little is nothing, more turns him, slowly near the ship
  const d0 = await face();
  await send('touchMove', { ...one, x: one.x - 6 });
  await frames(2);
  const d1 = await face();
  for (const dx of [20, 35, 50]) await send('touchMove', { ...one, x: one.x - dx });
  await frames(2);
  const d2 = await face();
  check(Math.abs(turned(d0, d1)) < 1e-6 && turned(d1, d2) > 0.1 && (await lined()).drawn, 'the thumb on the button aims by sliding', [d0, d1, d2]);
  one.x -= 50;
  // (emulated touches are all lifted at once, never one alone: so the picture first, then the stick)
  const a0 = await face(), p0 = await L(() => window.__lw.bolt()), pic = { x: W * 0.45, y: H * 0.55, id: 3 };
  await send('touchStart', one, pic);
  for (const dx of [15, 30, 45, 60]) await send('touchMove', one, { ...pic, x: pic.x - dx });
  await frames(3);
  const a1 = await face();
  check(turned(a0, a1) > 0.05 && (await lined()).drawn, 'a finger on the picture turns him, the other still holds', [a0, a1]);
  const rest = { ...pic, x: pic.x - 60 }, push = { ...stick, x: stick.x + 40 };
  await send('touchStart', one, rest, stick);
  await send('touchMove', one, rest, push);
  await frames(6);
  const a2 = await face(), p1 = await L(() => window.__lw.bolt());
  check(turned(a1, a2) < -0.05 && Math.hypot(p1.x - p0.x, p1.z - p0.z) < 0.05 && (await lined()).drawn, 'and so does a thumb on the stick, and he does not walk', [a1, a2, p0, p1]);
  // the holding finger slips off the button: it still holds
  await send('touchMove', { ...one, x: one.x - 60, y: one.y - 50 }, rest, push);
  await frames(2);
  check((await lined())?.drawn && (await G()).out === 0, 'slipping off the button throws nothing');
  await send('touchEnd');
  await at(() => window.__lw.gather().out > 0, null, 'let go, and it flies');
  check(true, 'lifted, it flies');
  await L(() => { window.__lw.maxStep = 0.25; });
  await at(() => window.__lw.gather().out === 0 || window.__lw.balls()[0]?.way === 'lie', null, 'down');
  await L(() => { const b = window.__lw.balls()[0]; if (b) window.__lw.teleport(b.x, b.z); });
  await at(() => window.__lw.gather().out === 0, null, 'taken up');
}

/* ---------- the rake ---------- */
await L(() => { const l = window.__lw; l.maxStep = 0.05; l.setTools({ width: 1, basket: 2 }); });
const way = await L(() => { const p = window.__lw.toIron(12); return Math.atan2(p.z, p.x); });
/** Walk outwards along the streak from r0 to r1 m. */
async function walk(r0, r1, aside = 0) {
  await L(([a, r, s]) => { const l = window.__lw; l.teleport(Math.cos(a) * r - Math.sin(a) * s, Math.sin(a) * r + Math.cos(a) * s); l.cam({ yaw: -a - Math.PI / 2, face: Math.PI / 2 - a, dist: 8, pitch: 0.24 }); }, [way, r0, aside]);
  await frames(2);
  await page.keyboard.down('w');
  await at((r) => Math.hypot(window.__lw.bolt().x, window.__lw.bolt().z) > r, r1, `${r1} m from the ship`);
}
const n0 = (await G()).back;
// looked at in every frame: on a busy machine he is past the 8 m before a question from outside reaches the page
await L((n0) => {
  const l = window.__lw, near = (window.near = { frames: 0, down: 0, more: 0 });
  const look = () => {
    const b = l.bolt(), r = Math.hypot(b.x, b.z);
    if (r > 7.6 && near.frames) return;
    if (r > 5.4 && r <= 7.6) (near.frames++, (near.down += l.rakeAt().down ? 1 : 0), (near.more = l.gather().back - n0));
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}, n0);
await walk(5.5, 7.6);
const near = await L(() => window.near);
check(near.frames > 1 && !near.down && !near.more, 'raised beside the ship: nothing clings to him', [near, n0, await G()]);
await at(() => window.__lw.rakeAt().down && Math.hypot(window.__lw.bolt().x, window.__lw.bolt().z) > 19, null, 'and down farther out');
await shot('r1-rake');
await page.keyboard.up('w');
await frames(4);
g = await G();
check(g.back - n0 >= 12, 'walking gathers', [n0, g.back]);
const on = (r, s) => L(([a, r, s]) => window.__lw.combed(Math.cos(a) * r - Math.sin(a) * s, Math.sin(a) * r + Math.cos(a) * s), [way, r, s]);
check((await on(12, 0)) > 0.8 && (await on(16, 0)) > 0.8 && (await on(6.5, 0)) === 0 && (await on(14, 1.2)) === 0, 'lines where it was pulled, and only there');
const got = g.back;
await walk(9, 18);
await page.keyboard.up('w');
check((await G()).back - got <= 3, 'the same way twice gives nothing more', [got, (await G()).back]);
// a wider one with magnets, beside the first
await L(() => { const l = window.__lw; l.setTools({ width: 3, basket: 2, pull: 2 }); });
const wide0 = (await G()).back;
await walk(9.5, 19, 1.3);
await shot('r2-wide');
await page.keyboard.up('w');
await frames(3);
check((await G()).back > wide0 + 5, 'the wide one brings more', [wide0, (await G()).back]);
// the cold place of the photo: raised
const cold = await L(() => { const z = window.__lw.zones()[0]; window.__lw.teleport(z.x, z.z); return z; });
await frames(4);
await page.keyboard.down('w');
await frames(12);
await page.keyboard.up('w');
check(!(await L(() => window.__lw.rakeAt())).down && (await L((z) => window.__lw.combed(z.x, z.z), cold)) === 0, 'in the cold it is raised');

/* ---------- kept ---------- */
const kept = await on(16, 0), iron = await G();
await L(() => window.dispatchEvent(new Event('pagehide')));
await L(() => window.__lw.cam({ fp: true }));
await page.close();
await open();
await L(() => document.querySelector('#continue').click());
await at(() => window.__lw.S().p === 2 && window.__lw.S().phase === 'play', null, 'puzzle 2 again');
await frames(3);
check(kept > 0.8 && (await on(16, 0)) > 0.8 && (await on(14, 0)) > 0.8, 'the lines are there again after a reload');
g = await G();
check(g.back === iron.back && g.ship === iron.ship && (await T()).lv.width === 3, 'and what he had', [g, iron]);
if (touch) check(!(await L(() => window.__lw.bolt().fp)) && (await L(() => document.querySelector('#tEye').hidden)), 'on a phone he begins in third person, the view in the menu');
await stand(9, Math.PI / 2 - way, Math.PI);
await shot('r3-after-reload');
await browser.close();
log(failed ? `${failed} FAILED` : 'ALL OK');
process.exit(failed ? 1 : 0);
