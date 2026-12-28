// The first of each tool is made as a scene at the workbench: what is seen meanwhile, that it can be left at any moment and
// nothing is lost, and what comes after it. The clock is moved on by hand (clock.mjs), and only the pictures looked at are drawn.
// LW_URL=http://localhost:4173/ [LW_SHOTS=dir] [LW_W=844 LW_H=390] node tests/e2e/craft.mjs
import { heldClock } from './clock.mjs';

const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', shots = process.env.LW_SHOTS, SLOW = 240000;
const W = Number(process.env.LW_W || 844), H = Number(process.env.LW_H || 390);
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let ctx, page, failed = 0;
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const check = (ok, what, more = '') => {
  if (!ok) failed++;
  log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(more));
};
const L = (fn, arg) => page.evaluate(fn, arg);
/** Move on by so many seconds, in pictures of 1/30 s. until: stops when it is true. */
const go = (s, until) => L(([s, f]) => { const ok = f && new Function('return ' + f); let n = 0; for (; n < s * 30; n++) { if (ok?.()) break; window.__film.step(1000 / 30); } return n / 30; }, [s, until]);
const look = () => L(() => { const l = window.__lw, t = l.tools(), g = l.gather(), b = l.bolt(), seen = (s) => [...document.querySelectorAll(s)].filter((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); if (!r.width || c.visibility === 'hidden') return false; for (let p = e; p; p = p.parentElement) if (getComputedStyle(p).opacity === '0' || p.hidden) return false; return true; }).map((e) => e.id || e.className); return { film: l.crafting(), open: t.open, lead: t.lead, lv: t.lv, worn: t.worn, body: t.body, back: g.back, ship: g.ship, given: g.given, x: b.x, z: b.z, face: t.face, buttons: seen('button, .tb, .goal, .hud, #prompt, .bench-page'), focus: document.activeElement?.dataset?.tool ?? null }; });
const shot = async (n) => {
  if (!shots) return;
  await L(() => { window.__film.blind = false; window.__film.step(1); });
  await page.screenshot({ path: `${shots}/craft-${n}.png` });
  await L(() => { window.__film.blind = true; });
};
async function open({ touch = true, reduced = false, keep = false } = {}) {
  const state = keep ? await ctx.storageState() : undefined;
  if (ctx) await ctx.close();
  ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: touch, reducedMotion: reduced ? 'reduce' : 'no-preference', storageState: state });
  page = await ctx.newPage();
  page.on('pageerror', (e) => { failed++; console.log('[pageerror]', e.message); });
  await page.addInitScript(heldClock);
  // CSS goes by the page's own clock: what fades is there or gone at once
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '*{transition:none!important}' }))));
  await page.goto(url + (touch ? '?tier=phone' : '?tier=test'), { timeout: SLOW });
  await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: SLOW });
  await L(() => window.__lw.fastText(true));
}
async function begin(o) {
  await open(o);
  await L(() => document.querySelector('#start').click());
  await page.waitForFunction(() => !document.querySelector('#skip').hidden, null, { timeout: SLOW });
  await L(() => document.querySelector('#skip').click());
  await page.waitForFunction(() => window.__lw.S().phase === 'play', null, { timeout: SLOW });
  await L(() => { window.__film.hold(); window.__film.blind = true; });
}
/** The first iron, at the open bench, the one card before him. */
async function atFirst(o) {
  await begin(o);
  await L(() => { const l = window.__lw; l.toGather(1); l.setTools({}); });
  await go(1);
  await L(() => { const l = window.__lw; l.giveShip(12); l.toBench(); });
  await go(1);
  await L(() => window.__lw.openBench());
  await go(1.2);
}
const make = async (id) => { await L((id) => document.querySelector(`.bench-page [data-tool=${id}]`).click(), id); };
const OUT = Math.atan2(5.5, -6.1), off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// the first rake, on a phone
await atFirst();
let s = await look();
check(s.open && s.lead === 'open' && s.buttons.includes('bench-page on'), 'the bench is open with its one card', s);
check((await L(() => document.querySelector('.bench-page [data-tool=width] .nm').textContent + '|' + document.querySelector('.bench-page [data-tool=width] .say').textContent)) === '熊手|はば 0.8m', 'the card names the thing, and how wide it is');
await make('width');
await go(0.3);
s = await look();
check(s.film?.id === 'width' && s.lv.width === 1 && s.worn.width === 0 && s.ship === 0, 'it counts at once, and the scene begins', s);
const seen = new Set();
let took = 0.3;
for (let i = 0; i < 30; i++) {
  s = await look();
  if (!s.film) break;
  if (i === 14 || i === 24) await shot('rake-' + i);
  s.buttons.forEach((b) => seen.add(b));
  took += await go(0.3, '!window.__lw.crafting()');
}
check(seen.size === 0, 'nothing to press is seen all the while', [...seen]);
check(took > 6 && took < 8, 'it lasts six to eight seconds', took);
await go(0.1);
s = await look();
check(!s.film && !s.open && s.lead === 'comb' && s.worn.width === 1 && s.body.includes('Rake'), 'then it is over: the rake is on him, and he is led over the dark sand', s);
const r = Math.hypot(s.x, s.z);
check(r > 13 && r < 15 && off(s.face, OUT) < 0.5, 'he stands some metres outside the bench and looks on along the way', { r, face: s.face, OUT });
check(s.back > 0, 'and what the rake gathered on the way is on his back', s.back);
check(s.buttons.includes('goal') || s.buttons.some((b) => b.includes('goal')), 'the goal is back', s.buttons);
check(await L(() => document.querySelector('#goalLead').textContent === '黒い砂の上を歩く'), 'and says where to go');
await go(1);
await page.keyboard.down('w');
await go(1);
await page.keyboard.up('w');
const s2 = await look();
check(Math.hypot(s2.x, s2.z) > r + 1 && s2.back > s.back, 'straight on is over the dark sand, and it gathers', [r, Math.hypot(s2.x, s2.z), s.back, s2.back]);
await shot('after');

// the rake is seen as he puts it on: from over his shoulder down to the ground it stays in the picture
await atFirst();
await make('width');
await go(4.75, 'window.__lw.crafting()?.t > 4.62');
let out = 0, on = 0;
for (let i = 0; i < 24; i++) {
  const p = await L(() => window.__lw.crafting()?.seen);
  if (p) (on++, (Math.abs(p[0]) > 0.98 || Math.abs(p[1]) > 0.98) && out++);
  await go(0.034);
}
check(on > 18 && out === 0, 'the rake stays in the picture while he hangs it behind him', [on, out]);
// F does nothing unseen
await page.keyboard.press('f');
await go(0.1);
check(!(await L(() => window.__lw.cam().fp)), 'the way of seeing is not changed behind the scene');

// left with the stick at any moment
for (const [t, what] of [[0.8, 'at the first blow'], [4.2, 'while he holds it up'], [5.2, 'while it swings over his shoulder'], [6.2, 'on the way']]) {
  await atFirst();
  await make('width');
  await go(t);
  const was = await look();
  await page.keyboard.down('s');
  await go(0.07);
  await page.keyboard.up('s');
  await go(0.5);
  s = await look();
  check(was.film && !s.film && !s.open && s.worn.width === 1 && s.body.includes('Rake') && s.lead === 'comb' && (await L(() => !document.querySelector('#stage').classList.contains('bench-film'))), `the stick leaves it ${what}, and the rake is on him`, { was, s });
  if (t === 4.2) {
    // the page closed in the middle of it
    await atFirst();
    await make('width');
    await go(t);
    check(!!(await look()).film, 'again in the scene');
    await L(() => window.dispatchEvent(new Event('pagehide')));
    await open({ keep: true });
    await L(() => document.querySelector('#continue').click());
    await page.waitForFunction(() => window.__lw.S().phase === 'play', null, { timeout: SLOW });
    await L(() => { window.__film.hold(); window.__film.blind = true; });
    await go(0.5);
    s = await look();
    check(!s.film && !s.open && s.lv.width === 1 && s.worn.width === 1 && s.body.includes('Rake') && s.lead === 'comb', 'closed in the middle and opened again: the rake is on him, the scene does not come back', s);
  }
}

// the others, with the keys
await begin({ touch: false });
await L(() => { const l = window.__lw; l.toGather(1); l.endLine(); });
await go(1);
await L(() => { const l = window.__lw; l.setTools({ width: 1 }); l.giveShip(4000); l.giveIron(20); l.toBench(); });
await go(1);
await L(() => window.__lw.openBench());
await go(1.2);
for (const id of ['basket', 'throw', 'pull']) {
  await make(id);
  await go(0.3);
  let t = 0.3, none = true, held = false;
  const from = await look();
  check(from.film?.id === id, `${id}: its own scene`, from);
  while ((s = await look()).film && t < 9) {
    none &&= !s.buttons.length;
    held ||= s.film.on;
    if (s.film.on && t < 9 && shots) await shot(id + '-' + t.toFixed(1));
    t += await go(0.5, '!window.__lw.crafting()');
  }
  check(none && held && t > 3 && t < 5.2, `${id}: nothing to press, three to five seconds`, { none, held, t });
  await go(1.5);
  s = await look();
  check(s.open && s.buttons.includes('bench-page on') && s.worn[id] === 1 && s.focus === id, `${id}: the page is back, the keys on its card`, s);
  check(Math.abs(Math.hypot(s.x, s.z) - 9.71) < 0.15 && off(s.face, OUT + Math.PI) < 0.3, `${id}: he is at his place again`, [Math.hypot(s.x, s.z), s.face]);
  check((id === 'pull' ? s.back >= from.back : s.back === from.back) && s.given === from.given && s.ship === from.ship, `${id}: not a grain is lost, or made up`, [s, from]);
}
// a further level: short, and the page stays
await make('basket');
let t = 0, page1 = true;
for (; t < 4 && (t < 0.2 || (await L(() => !!document.querySelector('.bp-row .now') || window.__lw.tools().worn.basket < 2))); t += 0.1) (await go(0.1), page1 &&= (await look()).buttons.includes('bench-page on'));
check(page1 && t < 1.6 && !(await look()).film, 'a further level: no scene, the page stays, it is on him within a second and a half', t);
await go(1);
// a tap or his key ends a scene, and the page comes back
await L(() => { window.__lw.setTools({ basket: 0, throw: 0 }); window.__lw.toBench(); window.__lw.openBench(); });
await go(1.2);
await make('basket');
await go(1);
await page.keyboard.press('e');
await go(0.6);
s = await look();
check(!s.film && s.open && s.worn.basket === 1 && s.buttons.includes('bench-page on') && s.ship === (await look()).ship, 'E ends it, and the page is back', s);
await go(0.6);
await make('throw');
await go(1);
await page.mouse.click(W / 3, H / 2);
await go(0.6);
s = await look();
check(!s.film && s.open && s.worn.throw === 1, 'so does a tap', s);
// two at once: one after the other
await L(() => { window.__lw.setTools({ basket: 0, throw: 0 }); window.__lw.toBench(); window.__lw.openBench(); });
await go(1.2);
await make('basket');
await make('throw');
let between = 0;
for (let i = 0, on = false; i < 120; i++) {
  await go(0.1);
  s = await look();
  if (!s.film && s.worn.throw) break;
  on ||= !!s.film;
  if (on && s.buttons.length) between++;
}
check(between === 0, 'the page does not flash up between two scenes', between);
await go(1);
s = await look();
check(s.worn.basket === 1 && s.worn.throw === 1 && s.open && !s.film, 'two bought at once come one after the other', s);
// Escape closes the bench as well
await L(() => { window.__lw.setTools({ basket: 0 }); window.__lw.toBench(); window.__lw.openBench(); });
await go(1.2);
await make('basket');
await go(1);
await page.keyboard.press('Escape');
await go(0.6);
s = await look();
check(!s.film && !s.open && s.worn.basket === 1, 'Escape leaves the bench, and the basket is on him', s);

// with reduced motion: cuts instead of a moving view, the same end
await atFirst({ reduced: true });
await make('width');
await go(0.4);
await go(9, '!window.__lw.crafting()');
await go(0.3);
s = await look();
check(!s.open && s.worn.width === 1 && s.lead === 'comb', 'with reduced motion it ends the same', s);

await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL OK');
process.exit(failed ? 1 : 0);
