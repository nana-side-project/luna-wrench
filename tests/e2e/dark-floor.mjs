// The trial of chapter 2, the dark crater, played from the start button until light stands in all seven blades, once with keys and once
// with two thumbs on the glass (LW_BY=keys or touch: only that). He turns every mirror into the dark and back, goes down the dust, finds
// his face, stands lost for a while, carries the globe to the frozen mirror and that into the light under the ice, wakes one blade after
// the other, and brings the globe into the ring. On the way the page is loaded anew five times, once in the middle of the last scene.
// Then it looks that a save of the first trial does no harm, and that the finished game knows nothing of all this.
//   LW_URL=http://localhost:4173/ node tests/e2e/dark-floor.mjs [folder for pictures]
// The page's clock is moved on by hand (clock.mjs), so a slow machine plays at the pace of a real one, and the time told at the end is the
// player's. Where the crater has its places is read from the page; which way the light has to go this script knows, as a player who has found it.
import fs from 'node:fs';
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL = process.env.LW_URL || 'http://localhost:4173/', shots = process.argv[2], RAD = Math.PI / 180;
if (shots) fs.mkdirSync(shots, { recursive: true });
const A = { u: 12, v: 46 }, B = { u: -6, v: 6 }, M = { u: 15, v: 1 }, FLOWER = { u: 3, v: -35 }, POCKET = { u: -22, v: -8.5 };
const azOf = (a, b) => (Math.atan2(b.u - a.u, b.v - a.v) / RAD + 360) % 360, apart = (a, b) => ((a - b + 540) % 360) - 180;
// LW_VIEW=667x375: the size of the screen; LW_REDUCED=1: he has asked for less movement
const [WIDE, HIGH] = (process.env.LW_VIEW || '844x390').split('x').map(Number), motion = process.env.LW_REDUCED ? 'reduce' : 'no-preference';
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

const last = {};
async function play(by) {
  const ctx = await b.newContext({ viewport: { width: WIDE, height: HIGH }, hasTouch: true, reducedMotion: motion });
  await ctx.addInitScript(heldClock);
  // what the first trial left behind on his phone
  await ctx.addInitScript(() => { if (!localStorage.getItem('try-dark:lw-save-v2')) localStorage.setItem('try-dark:lw-save-v2', JSON.stringify({ v: 2, chapter: 2, puzzles: { 'c2-mirrors': { state: 'solved', data: { near: 0, far: -1.57, linked: true } } }, bolt: { x: -20, z: 262, face: 0 } })); });
  let page, cdp, secs = 0, pics = 0, now = '';
  const ok = (yes, what) => { if (!yes) throw new Error('not so: ' + what + ' ' + now); console.log(`  ${by}  ${secs.toFixed(0).padStart(4)} s  ${what}`); };
  async function open(q, button) {
    await page?.close();
    page = await ctx.newPage();
    cdp = await ctx.newCDPSession(page);
    finger = null;
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(URL + q, { timeout: 120000 });
    await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 240000, polling: 100 });
    await page.evaluate(() => { window.__film.hold(); window.__film.timers = true; });
    if (button) await page.evaluate((s) => document.querySelector(s).click(), button);
  }
  /** n steps of 1/20 s; every one is worked out, only the last is drawn if asked for. Promises run between the steps, as they do in a game. */
  const step = async (n = 1, draw = false) => {
    secs += n / 20;
    const s = await page.evaluate(async ([n, draw]) => {
      for (let i = 0; i < n; i++) {
        window.__film.blind = !(draw && i === n - 1);
        window.__film.step(50);
        for (let k = 0; k < 8; k++) await 0;
      }
      return { ...window.__lw.visit(), sub: document.querySelector('#sub').textContent, ask: !document.querySelector('#ask').hidden, act: document.querySelector('#tAct').textContent, eye: document.querySelector('#tEye').textContent };
    }, [n, draw]);
    now = JSON.stringify({ him: s.him, hand: s.hand, carried: s.carried, deed: s.deed, light: s.light, on: s.on, phase: s.phase });
    return s;
  };
  const until = async (f, what, most = 60, n = 4) => { for (let i = 0; i < (most * 20) / n; i++) { const s = await step(n); if (f(s)) return s; } throw new Error(`timed out: ${what} ${JSON.stringify(await step())}`); };
  const shot = async (name) => {
    if (!shots) return;
    await step(1, true);
    await page.evaluate(() => { const g = document.querySelector('#gl'), c = document.createElement('canvas'); c.id = 'copy'; c.width = g.width; c.height = g.height; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; window.__film.blind = false; window.__film.step(16); c.getContext('2d').drawImage(g, 0, 0); g.after(c); });
    await page.screenshot({ path: `${shots}/${by}-${String(++pics).padStart(2, '0')}-${name}.png`, timeout: 120000 });
    await page.evaluate(() => document.querySelector('#copy').remove());
  };
  last[by] = () => shot('fail');
  // ---- his hands: a stick (x to the right, y ahead) and two buttons
  let finger = null, held = [];
  const middle = async (id) => page.evaluate((id) => { const r = document.querySelector(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, id);
  const points = (list) => list.map((p) => ({ x: p.x, y: p.y, id: p.id }));
  async function stick(x, y) {
    if (by === 'keys') {
      const want = [x > 0.3 ? 'd' : x < -0.3 ? 'a' : null, y > 0.3 ? 'w' : y < -0.3 ? 's' : null].filter(Boolean);
      for (const k of held) if (!want.includes(k)) await page.keyboard.up(k);
      for (const k of want) if (!held.includes(k)) await page.keyboard.down(k);
      held = want;
      return;
    }
    if (!x && !y) {
      if (finger) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      finger = null;
      return;
    }
    const m = await middle('#joy');
    if (!finger) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points([(finger = { ...m, id: 1 })]) });
    finger = { x: m.x + x * 46, y: m.y - y * 46, id: 1 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points([finger]) });
  }
  /** which: the great button, or the one beside it */
  async function press(which) {
    if (by === 'keys') {
      const k = which === 'act' ? 'e' : 'f';
      await page.keyboard.down(k);
      await step(1);
      await page.keyboard.up(k);
      return step(1);
    }
    const id = which === 'act' ? '#tAct' : '#tEye', p = await middle(id);
    await page.evaluate((id) => { window.__tapped = new Promise((r) => document.querySelector(id).addEventListener('pointerup', () => r(1), { once: true })); }, id);
    await page.touchscreen.tap(p.x, p.y);
    await Promise.race([page.evaluate(() => window.__tapped), new Promise((r) => setTimeout(r, 1500))]);
    return step(2);
  }
  /** He goes there: the view turns to it, the stick is pushed ahead. stop: what ends the walk before. */
  async function go(u, v, near = 0.7, stop = null) {
    await stick(0, 1);
    let s;
    for (let i = 0; ; i++) {
      s = await step(2);
      if (Math.hypot(u - s.him.u, v - s.him.v) < near || stop?.(s)) break;
      if (i > 700) throw new Error(`does not get to ${u}, ${v}: ${JSON.stringify(s.him)}`);
      await page.evaluate((az) => window.__lw.cam({ yaw: -az * Math.PI / 180 }), azOf(s.him, { u, v }));
    }
    await stick(0, 0);
    return step(3);
  }
  /** He turns on the spot to look that way. */
  async function face(az) {
    await page.evaluate((az) => window.__lw.cam({ yaw: -az * Math.PI / 180 }), az);
    await stick(0, 1);
    await step(1);
    await stick(0, 0);
    return step(3);
  }
  const way = (s) => (s.hand === 'G' ? s.cage : s.light[s.hand].az);
  /** The stick held until the light goes that way; let go near it, the glass comes to rest by itself. */
  async function aim(to, off = 1.4) {
    let s = await step(), was = 0;
    for (let i = 0; i < 1500; i++) {
      const d = apart(to, way(s));
      if (Math.abs(d) < off) break;
      if (Math.sign(d) !== was) await stick((was = Math.sign(d)), 0);
      s = await step(1);
      if (s.phase !== 'play') break;
    }
    await stick(0, 0);
    return step(24);
  }
  const sum = (s) => `${s.on.join('')} blades ${Object.keys(s.blades).join('')}`;

  // ---------- the rim
  await open('?tier=phone&try=dark', '#start');
  let s = await until((s) => s.phase === 'play' && s.chapter === 2 && s.deed, 'the rim');
  ok(s.lamp === 0 && sum(s) === 'BG blades ' && s.goal.t === '凍ったクレーター' && !s.goal.p, 'he stands on the rim, the lamp out; the light goes down to the mirror and on to the camp, whole; the card names no thing to do');
  await shot('the-rim');
  ok(s.deed.do === 'turn' && s.deed.w === 'A', 'the mirror up here can be turned from the first second');
  await step(10); // the very first moment after the start takes no press yet
  await press('act');
  await step(30);
  await shot('the-rim-mirror');
  // flung round, the glass takes him between itself and the lip: he once slid off there with his hand on it, and hung for good
  const was = way(s = await step()), stuck = [];
  for (const u of [10.8, 11.3, 12, 12.8, 13.3]) {
    await page.evaluate((u) => void window.__lw.darkAt(u, 45.25), u);
    s = await step(20);
    if (s.hand !== 'A' || s.deed?.do !== 'leave' || s.down) { stuck.push(u); break; }
  }
  ok(!stuck.length, `between the glass and the lip he keeps his feet, and 「はなれる」 is there${stuck.length ? ' (not at ' + stuck + ')' : ''}`);
  await press('act');
  s = await step(30);
  ok(!s.hand && !s.down && s.deed?.w === 'A', 'and he lets go of it, and stands where he stood');
  await press('act');
  s = await aim(was);
  await stick(-1, 0);
  let blade = false;
  for (let i = 0; i < 40; i++) { s = await step(1); blade ||= '3' in s.blades; }
  await stick(0, 0);
  ok(sum(s) === ' blades ', 'turned away, and in the same picture everything below is dark');
  await step(20);
  s = await aim(azOf(A, FLOWER));
  await stick(0, 1);
  for (let i = 0; i < 80 && !('3' in s.blades); i++) s = await step(1);
  await stick(0, 0);
  ok('3' in s.blades && s.seen.blade, 'far back over the ridge a black tip answers');
  ok(s.burns[3] > 0.5 && s.burns.every((m, i) => i === 3 || !m), `and it burns there to be seen, ${s.burns[3].toFixed(1)} m of it, no other`);
  await shot('the-tip-answers');
  await step(30);
  await press('act');
  s = await step(80);
  ok(!s.sub, 'and nobody tells him where');
  ok(s.goal.p === 'あの氷が、光るところ', 'the card keeps what he has seen, no more');
  // back to the lower mirror: left and right, up and down
  await press('act');
  await step(20);
  s = await aim(azOf(A, B), 0.8);
  for (let i = 0; i < 300 && !s.on.includes('B'); i++) { const e = (1.6 - 38) / Math.hypot(A.u - B.u, A.v - B.v) - s.light.A.slope; await stick(0, e > 0 ? 1 : -1); s = await step(1); }
  await stick(0, 0);
  s = await step(30);
  ok(s.on.includes('B') && s.on.includes('G'), 'the light goes down again, as he found it');
  await press('act');
  await step(20);
  // ---------- down
  await go(8, 46.2, 0.5);
  await go(1.6, 27, 1.5, (s) => s.down === 'chute' && s.him.h < 14);
  s = await step(1);
  ok(s.down === 'chute' && s.lamp > 0.3, 'down through the dust, the lamp on');
  await shot('the-fall');
  s = await until((s) => !s.down, 'the floor', 10);
  s = await step(16);
  await shot('the-floor');
  await until((s) => !s.sub && s.seen['say:frost'], 'her line of the frost', 20);
  await go(-6.5, 7.6, 0.4);
  await press('act');
  s = await step(20);
  ok(s.hand === 'B', 'at the lower mirror');
  await stick(1, 0);
  const seen = new Set();
  let turned = 0;
  for (let i = 0; i < 400 && turned < 380; i++) { const w = way(s); s = await step(1); turned += apart(way(s), w); for (const x of s.on) seen.add(x); }
  await stick(0, 0);
  ok(turned >= 380 && seen.has('M') && seen.has('G') && s.hand === 'B', `it goes all the way round (${[...seen].join(' ')} answer on the way), and never stops by itself`);
  s = await aim(azOf(B, M));
  ok(s.on.includes('M') && s.legs.at(-1).self === 'T', 'the light goes into the ice at the knob, and out of it below in the bowl');
  await shot('the-vein');
  await press('act');
  s = await until((s) => s.sub.includes('足もと'), 'her line of the vein', 8);
  ok(!s.over, 'she only wonders');
  // ---------- loaded anew
  await step(10);
  await open('?tier=phone&try=dark', '#continue');
  s = await until((s) => s.phase === 'play', 'the game goes on');
  ok(s.on.includes('M') && s.seen.vein && s.him.h < 1, 'loaded anew: the light still stands');
  // ---------- lost
  s = await until((s) => s.lost > 40, 'he stands about', 60);
  s = await until((s) => s.signs === 1, 'a sign of the world', 60);
  ok(!s.ask && !s.sub, 'after a while something glints, without a word');
  s = await until((s) => s.ask, 'she may be asked', 60);
  ok(!s.sub, 'then she may be asked; she says nothing by herself');
  await page.evaluate(() => document.querySelector('#ask').click());
  s = await until((s) => s.sub, 'her answer', 6);
  ok(s.sub.startsWith('あ') || s.sub.includes('くぼみ'), 'asked, she tells what she sees: ' + s.sub);
  await until((s) => !s.sub, 'she has said it', 20);
  // ---------- 暗さ
  await page.keyboard.press('Escape');
  await step(2);
  const rows = await page.evaluate(() => [...document.querySelectorAll('[data-extra]')].filter((r) => !r.hidden).map((r) => r.textContent.trim()));
  ok(rows.length === 2 && rows[0].startsWith('暗さ'), 'the pause menu has 暗さ and ミラに聞く: ' + rows.join(' / '));
  await page.evaluate(() => document.querySelector('[data-extra="dark"] [data-v="2"]').click());
  ok((await page.evaluate(() => window.__lw.visit().bright)) === 2, 'あかるめ holds at once');
  await shot('menu');
  await page.evaluate(() => document.querySelector('[data-extra="dark-ask"] button').click());
  s = await until((s) => s.phase === 'play' && s.sub, 'the menu closes, she answers', 8);
  ok(s.sub.length > 0, 'asked from there she says what light does: ' + s.sub);
  await until((s) => !s.sub, 'she has said it', 20);
  // ---------- the camp
  await go(-15, 1.5);
  s = await go(-32.4, -1.6, 0.6);
  ok(s.eye === '持つ' && s.act === '回す', 'at the white globe: 回す and 持つ');
  await shot('the-camp');
  await press('two');
  s = await step(4);
  ok(s.carried === 'g' && s.act === '置く' && !s.on.includes('G'), 'he has it on his back');
  await go(-25.4, 0.2, 0.5);
  await face(20);
  await press('act');
  s = await step(10);
  const G = s.light.G;
  ok(!s.carried && s.free === 0, 'the globe stands where it looks into the pocket, dark');
  // the frozen mirror
  await go(-20, -3);
  await go(POCKET.u + 0.3, POCKET.v + 1.7, 0.4);
  s = await face(azOf((await step()).him, POCKET));
  if (s.eye === '持つ' && s.deed.w === 'C') await press('two');
  s = await step(10);
  ok(s.carried === null && s.light.C.free === false, 'the small mirror is frozen in: it rocks and stays');
  s = await until((s) => s.sees || s.seen.face, 'his face in the dark glass', 3).catch(() => null);
  console.log(`  ${by}        his face in it: ${s ? 'seen' : 'not from here'}`);
  await shot('the-pocket');
  await go(-6.5, 7.6, 0.4);
  await press('act');
  await step(20);
  s = await aim(azOf(B, G));
  ok(s.on.includes('G') && s.thaw, 'light in it: it shines to all sides, into the pocket too');
  await shot('the-globe-shines');
  s = await until((s) => s.free === 1, 'the frost lets go', 6);
  ok(s.light.C.free, 'the frost has let go');
  s = await aim(azOf(B, M));
  ok(s.on.includes('M') && !s.on.includes('G'), 'and the light back into the ice');
  await press('act');
  await step(20);
  // ---------- the small mirror, down the ice
  await go(-19, 1);
  await go(POCKET.u + 0.8, POCKET.v + 1.8, 0.5);
  await press('two');
  s = await step(6);
  ok(s.carried === 'c', 'the small mirror comes along');
  await step(10);
  await open('?tier=phone&try=dark', '#continue');
  s = await until((s) => s.phase === 'play', 'the game goes on');
  ok(!s.carried && s.light.C.free && s.bright === 2, 'loaded anew: what he carried stands beside him, and the dark is as he chose it');
  await go(s.light.C.u, s.light.C.v, 1.7);
  await face(azOf((await step()).him, s.light.C));
  s = await step();
  ok(s.deed.w === 'C', 'at it');
  await press('two');
  s = await step(6);
  ok(s.carried === 'c', 'the small mirror on his back again');
  await go(-26, 0.5);
  await go(-34.4, -4.6);
  await go(-21.5, -27, 2, (s) => s.down === 'slide');
  s = await step(10);
  ok(s.down === 'slide', 'down the smooth ice on his boots');
  await shot('the-slide');
  await go(-14, -27, 1.5);
  s = await go(-3, -24.4, 1.2);
  await shot('the-bowl');
  await go(3.4, -21.9, 0.4);
  await face(190);
  await press('act');
  s = await step(30);
  ok(s.hand === 'C' && s.on.includes('C'), 'put down by the light, it slides into it, and is in his hand');
  const woke = new Set();
  await stick(1, 0);
  for (let i = 0; i < 160; i++) { s = await step(1); for (const k in s.blades) woke.add(k); if (Object.keys(s.blades).length > 1) throw new Error('two at a time'); }
  await stick(0, 0);
  ok(woke.size >= 2, `one blade after the other wakes: ${[...woke].join(' ')}`);
  s = await aim(azOf(s.light.C, FLOWER));
  ok('3' in s.blades && s.blades[3] > 0.7, 'the tall one, all of it');
  await shot('one-blade');
  await press('act');
  s = await until((s) => s.sub.includes('ひとつ'), 'her line', 8);
  await step(20);
  // ---------- up the cleft, for the globe
  await go(16, -25, 1);
  await go(31, -27, 1.5);
  await go(38, -16, 1.5);
  s = await go(33, -4, 1.2);
  ok(s.him.h > -1, 'up through the cleft');
  await shot('the-cleft');
  await go(20, 6, 1.2);
  await go(-10, 9, 1.2);
  await go(G.u + 1.2, G.v + 1, 0.4);
  await face(azOf((await step()).him, G));
  await press('two');
  s = await step(6);
  ok(s.carried === 'g', 'the globe on his back again');
  await go(-34, -1, 1);
  await go(-34.4, -4.6);
  await go(-21.5, -27, 2, (s) => s.down === 'slide');
  await until((s) => !s.down, 'the bowl', 12);
  await go(-10, -24, 1.2);
  await go(-2, -26, 1);
  s = await go(FLOWER.u, FLOWER.v + 1, 0.4, (s) => s.busy || s.phase !== 'play');
  s = await until((s) => s.phase === 'cine' && s.busy, 'all of it, at once', 5, 1);
  ok(Object.keys(s.blades).length === 7 && s.all, 'light stands in all seven');
  const told = secs;
  await shot('all-at-once');
  await step(50);
  // ---------- the page is closed in the middle of it
  await open('?tier=phone&try=dark', '#continue');
  s = await until((s) => s.phase === 'cine' && s.busy, 'the last scene, from its beginning', 20);
  ok(!s.over, 'closed in the last scene: it is there again when he comes back');
  s = await until((s) => s.hail > 0.95, 'he lifts a hand', 40);
  ok(s.all && s.lamp === 0, 'his lamp out, his shadow on the wall, he lifts a hand');
  s = await step(20);
  ok(Math.hypot(s.him.u - s.light.G.u, s.him.v - s.light.G.v) < 5.9 && s.shown, 'and he stands in the picture before the lamp');
  await shot('his-shadow');
  await until((s) => s.sub.includes('この景色'), 'her last line', 60);
  await shot('up-the-blade');
  s = await until((s) => s.phase === 'play', 'the stick is his again', 60);
  ok(s.over && s.all && s.state === 'solved', 'the light stays');
  await step(50);
  await shot('after');
  // he may turn it all off, and on again, without a new scene
  await open('?tier=phone&try=dark', '#continue');
  s = await until((s) => s.phase === 'play', 'the game goes on');
  ok(s.over && s.all && (await step(40)).phase === 'play', 'loaded anew: light still stands in the ice, and no scene begins');
  await page.evaluate(() => window.__lw.visitDo('finale'));
  await step(30);
  await page.keyboard.press('Enter');
  await step(24);
  await page.keyboard.press('Enter');
  s = await until((s) => s.phase === 'play', 'the scene left', 6);
  ok(s.all, 'the last scene can be left, and leaves the same light behind');
  const store = await page.evaluate(() => Object.keys(localStorage));
  ok(store.every((k) => k.startsWith('try-dark')) && (await page.evaluate(() => localStorage.getItem('try-dark:lw-save-v2').includes('c2-mirrors'))), "neither the player's own game nor the first trial's save is touched");
  if (by === 'keys') { // the finished game
    await open('?tier=phone');
    s = await step(2);
    ok(s.state === 'locked' || s.state === undefined, 'the finished game knows no such chapter');
    ok(!(await page.evaluate(() => document.querySelector('[data-extra]'))), 'nor such rows in its menu');
    await page.evaluate(() => document.querySelector('#start').click());
    s = await step(20);
    ok(s.chapter === 1 && s.phase !== 'play', 'its start button begins chapter 1');
  }
  await ctx.close();
  return told;
}
const which = process.env.LW_BY ? [process.env.LW_BY] : ['keys', 'touch'];
await Promise.all(which.map(async (by) => {
  try {
    const t = await play(by);
    if (errors.length) throw new Error('errors on the page: ' + errors.join(' | '));
    console.log(`dark crater by ${by}: ok, ${(t / 60).toFixed(1)} minutes to the light, knowing the way`);
  } catch (e) {
    console.log(`FAIL ${by}`, e.message, errors.join(' | '));
    await last[by]?.().catch(() => {});
    process.exitCode = 1;
  }
}));
await b.close();
