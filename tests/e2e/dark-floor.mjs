// The trial of chapter 2, the dark crater, played from the start button until light stands in all seven blades, once with keys and once
// with two thumbs on the glass (LW_BY=keys or touch: only that). He finds the great mirror from the rim, goes down the dust, turns that
// all the way round and sees the ice answer, stands lost for a while, frees the old mirror from the snow (with keys by his lamp alone, with
// thumbs by the light), carries it into the light under the ice, wakes one blade after the other, and brings the globe into the ring. On the way the page is loaded anew five times, once in the middle of the last scene.
// Then it looks that a save of the first trial does no harm, and that the finished game knows nothing of all this.
//   LW_URL=http://localhost:4173/ node tests/e2e/dark-floor.mjs [folder for pictures]
// The page's clock is moved on by hand (clock.mjs), so a slow machine plays at the pace of a real one, and the time told at the end is the
// player's. Where the crater has its places is read from the page; which way the light has to go this script knows, as a player who has found it.
import fs from 'node:fs';
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL = process.env.LW_URL || 'http://localhost:4173/', shots = process.argv[2], RAD = Math.PI / 180;
if (shots) fs.mkdirSync(shots, { recursive: true });
const A = { u: 12, v: 46 }, B = { u: -6, v: 6 }, M = { u: 4, v: -4 }, FLOWER = { u: 3, v: -35 }, OLD = { u: -19.5, v: -4.5 }, G = { u: -34, v: -2 };
const azOf = (a, b) => (Math.atan2(b.u - a.u, b.v - a.v) / RAD + 360) % 360, apart = (a, b) => ((a - b + 540) % 360) - 180;
// LW_VIEW=667x375: the size of the screen; LW_REDUCED=1: he has asked for less movement
const [WIDE, HIGH] = (process.env.LW_VIEW || '844x390').split('x').map(Number), motion = process.env.LW_REDUCED ? 'reduce' : 'no-preference';
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

const last = {};
async function play(by) {
  const ctx = await b.newContext({ viewport: { width: WIDE, height: HIGH }, hasTouch: true, reducedMotion: motion });
  await ctx.addInitScript(heldClock);
  // what the first two trials left behind on his phone
  await ctx.addInitScript(() => { if (!localStorage.getItem('try-dark2:lw-save-v2')) localStorage.setItem('try-dark2:lw-save-v2', JSON.stringify({ v: 2, chapter: 2, puzzles: { 'c2-light': { state: 'active', data: { a: [204, -39.7], b: 257, c: [-22, -8.5, 20], free: 0, g: [-25, 0, 20], seen: ['vein'] } } }, bolt: { x: -50, z: 280, face: 0 } })); });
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
  /** The second line of the card as it can be read on this very screen ('' if none, or if the styles hide it). */
  const cardLine = () => page.evaluate(() => [...document.querySelectorAll('#goal p, #goalLead')].filter((e) => e.getClientRects().length).map((e) => e.textContent).join(''));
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
  ok(s.lamp === 0 && sum(s) === ' blades ' && s.legs.length === 1 && s.goal.t === '凍ったクレーター' && !(await cardLine()), 'he stands on the rim, the lamp out; the light lies on the dust below, beside a glint; the card names no thing to do');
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
  // a plain push to the side finds the great mirror
  const from = secs, side = Math.sign(apart(azOf(A, B), way(s)));
  await stick(side, 0);
  for (let i = 0; i < 80 && !s.on.includes('B'); i++) s = await step(1);
  await stick(0, 0);
  s = await step(24);
  ok(s.on.includes('B') && secs - from < 5, `a push to the side, and below the great mirror answers (${(secs - from - 1.2).toFixed(1)} s)`);
  ok(s.legs[1]?.self === 'B' && s.legs[1].on === 'wall' && s.airs[1] > 0.2, 'it throws the light on, against the rock: seen from up here');
  await shot('B-answers');
  await stick(-side, 0);
  let blade = false;
  for (let i = 0; i < 60; i++) { s = await step(1); blade ||= Object.keys(s.blades).length > 0; }
  await stick(0, 0);
  ok(sum(s) === ' blades ', 'turned away, and in the same picture everything below is dark');
  s = await aim(azOf(A, FLOWER));
  await stick(0, 1);
  for (let i = 0; i < 160; i++) { s = await step(1); blade ||= Object.keys(s.blades).length > 0; }
  await stick(0, 0);
  ok(!blade && !s.seen.blade && !s.on.length, 'towards the far ice, all the way up: from here no light gets there');
  // back to the great mirror: left and right, up and down
  s = await aim(azOf(A, B), 0.8);
  for (let i = 0; i < 300 && !s.on.includes('B'); i++) { const e = (1.6 - 38) / Math.hypot(A.u - B.u, A.v - B.v) - s.light.A.slope; await stick(0, e > 0 ? 1 : -1); s = await step(1); }
  await stick(0, 0);
  s = await step(30);
  ok(s.on.includes('B'), 'the light lies on it again');
  await press('act');
  s = await step(60);
  ok(!s.sub && !(await cardLine()), 'nobody says what it is good for');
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
  let turned = 0, warm = 0, others = 0;
  for (let i = 0; i < 500 && turned < 380; i++) { const w = way(s); s = await step(1); turned += apart(way(s), w); for (const x of s.on) seen.add(x); warm = Math.max(warm, s.warm); others += s.burns.filter((m, i) => i !== 3 && m).length; }
  await stick(0, 0);
  ok(turned >= 380 && ['M', 'C', 'G'].every((x) => seen.has(x)) && s.hand === 'B', `it goes all the way round (${[...seen].join(' ')} answer on the way), and never stops by itself`);
  ok(s.seen.blade && !others, 'far back over the ridge a black tip has answered, no other');
  ok(warm === 1 && s.free > 0.05 && s.free < 1, `and where the light passed over the heap of snow, some of it is gone (${s.free.toFixed(2)})`);
  s = await aim(168);
  ok('3' in s.blades && s.blades[3] < 0.5 && s.burns[3] > 0.5, `the tip burns while light lies on it: ${s.burns[3].toFixed(1)} m of it`);
  ok((await cardLine()) === 'あの氷を、根もとまで光らせたい', 'the card says what that ice wants, not how');
  const top = await page.evaluate(() => { const c = window.__lw.darkSet().camera, p = c.position.clone().set(-28, -34 + 12.2, 285.2 + 39.7).project(c); return { y: ((1 - p.y) / 2) * innerHeight, sky: document.querySelector('#goal').getBoundingClientRect().top + 46 }; });
  ok(top.y > top.sky && top.y < HIGH * 0.5, `and it stands free in the picture, below the strip of the sky (${top.y.toFixed(0)} of ${HIGH})`);
  await shot('the-tip-answers');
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
  const askAt = await page.evaluate(() => { const r = document.querySelector('#ask').getBoundingClientRect(), g = document.querySelector('#goal').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, card: g.bottom, w: innerWidth, high: innerHeight }; });
  ok(askAt.y > askAt.card && askAt.x > askAt.w * 0.6 && askAt.y < askAt.high, `「ミラに聞く」 stands by his thumb, not in the card (${askAt.x.toFixed(0)}, ${askAt.y.toFixed(0)})`);
  await shot('she-may-be-asked');
  await page.evaluate(() => document.querySelector('#ask').click());
  s = await until((s) => s.sub, 'her answer', 6);
  ok(s.sub.startsWith('雪の'), 'asked, she tells what she sees: ' + s.sub);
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
  // ---------- the old mirror in the snow
  await go(-14.5, -3);
  await go(OLD.u + 1.5, OLD.v + 0.9, 0.35);
  s = await face(azOf((await step()).him, OLD));
  await shot('the-snow');
  const deep = s.free;
  ok(s.deed.w === 'C' && s.eye === '持つ', 'at it: 回す and 持つ');
  await press('two');
  s = await step(10);
  ok(s.carried === null && !s.light.C.free && s.free > deep + 0.03, 'it rocks and stays, and a little of the snow has come off');
  await step(30);
  s = await step(60);
  ok(s.warm > 0 && s.free > deep + 0.1, `his lamp on it: slowly, slowly it goes (${s.free.toFixed(2)})`);
  const half = s.free;
  await open('?tier=phone&try=dark', '#continue');
  s = await until((s) => s.phase === 'play', 'the game goes on');
  ok(s.free > half - 0.21 && s.free < 1, `loaded anew with the snow half gone: it is still half gone (${s.free.toFixed(2)})`);
  if (by === 'keys') {
    s = await face(azOf((await step()).him, OLD));
    s = await until((s) => s.free === 1, 'his lamp alone frees it', 40);
    ok(s.light.C.free && !s.on.includes('C'), 'whoever just stays there with his lamp frees it too: no hidden way that ends');
    await go(-14.5, -3);
    await go(-6.5, 7.6, 0.4);
  } else {
    await go(-14.5, -3);
    await go(-6.5, 7.6, 0.4);
    await press('act');
    await step(20);
    s = await aim(azOf(B, OLD));
    ok(s.on.includes('C') || s.free === 1, 'the light of the great mirror on it');
    await shot('the-snow-goes');
    s = await until((s) => s.free === 1, 'the snow is gone', 6);
    ok(s.light.C.free, 'and it stands free');
    ok(s.on.includes('G'), 'and throws the light on to the old lamp, which shines to all sides');
    s = await aim(azOf(B, M));
    await press('act');
    await step(20);
  }
  ok((await step()).on.includes('M'), 'the light goes into the ice');
  // ---------- the old mirror, down the ice
  await go(-14.5, -3);
  await go(OLD.u + 0.9, OLD.v + 1.2, 0.35);
  s = await face(azOf((await step()).him, OLD));
  if (by === 'keys') { // lifted without being turned: first he steps behind it and his hand lies in the print
    await press('two');
    s = await until((s) => s.palm > 0.9, 'his hand on it', 4, 1);
    ok(s.carried === null && s.grab >= 0, 'he steps behind it, and his hand lies on it');
    await shot('his-hand');
    s = await until((s) => s.sub.includes('手の'), 'her line', 3, 1);
    ok(s.carried === null, 'she speaks while it lies there');
    s = await until((s) => s.carried, 'he takes it', 4);
  } else {
    await press('act');
    s = await step(60);
    ok(s.hand === 'C', 'it can be turned');
    await shot('his-hand');
    await press('act');
    await step(10);
    await press('two');
    s = await step(12);
  }
  ok(s.carried === 'c', 'he takes it');
  s = await until((s) => s.sub.includes('手の'), 'her line', 8);
  ok(s.sub === '……その手の、あと。' || '……その手の、あと。'.startsWith(s.sub), 'she says that, and no more');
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
  await go(-31, -3.8, 1);
  await go(-34.4, -5.2);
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
  s = await step(30);
  ok(s.palm > 0.8, `his right hand lies on its upright (${s.palm.toFixed(2)})`);
  const woke = new Set();
  let hold = 0;
  await stick(1, 0);
  for (let i = 0; i < 160; i++) { s = await step(1); hold += +(s.palm > 0.5) / 160; for (const k in s.blades) woke.add(k); if (Object.keys(s.blades).length > 1) throw new Error('two at a time'); }
  await stick(0, 0);
  ok(hold > 0.4, `and lies there most of the time while he turns it (${hold.toFixed(2)})`);
  ok(woke.size >= 2, `one blade after the other wakes: ${[...woke].join(' ')}`);
  s = await aim(azOf(s.light.C, FLOWER));
  ok('3' in s.blades && s.blades[3] > 0.7, 'the tall one, all of it');
  await shot('one-blade');
  await press('act');
  s = await until((s) => s.sub.includes('ひとつ'), 'her line', 8);
  ok((await cardLine()) === '七枚の氷、ぜんぶに光を', 'and the card says how many want light');
  await step(20);
  // ---------- inside the ring he looks round: ice and snow never stand between him and the eye
  const eyes = await page.evaluate(async () => {
    const out = [], was = window.__lw.visit().him;
    for (let az = 0; az < 360; az += 45) {
      window.__lw.darkAt(3, -35.5, az);
      for (let i = 0; i < 20; i++) { window.__film.blind = true; window.__film.step(50); for (let k = 0; k < 8; k++) await 0; }
      const c = window.__lw.darkSet().camera.position, u = c.x + 31, v = 285.2 - c.z, r = Math.hypot(u - 3, v + 35), a = Math.abs((Math.atan2(u - 3, v + 35) * 180) / Math.PI);
      if (r > 5.2 && a > 30) out.push(`${az}: ${r.toFixed(1)}`);
    }
    window.__lw.darkAt(was.u, was.v, 90);
    return out;
  });
  ok(!eyes.length, 'inside the ring the eye stays inside, whichever way he looks ' + eyes.join(' '));
  // ---------- up the cleft, for the globe
  await go(16, -25, 1);
  await go(31, -27, 1.5);
  await go(38, -16, 1.5);
  s = await go(33, -4, 1.2);
  ok(s.him.h > -1, 'up through the cleft');
  await shot('the-cleft');
  await go(20, 6, 1.2);
  await go(-10, 9, 1.2);
  await go(-22, 5, 1.2);
  await go(G.u + 1.5, G.v + 0.4, 0.4);
  await face(azOf((await step()).him, G));
  await shot('the-old-lamp');
  await press('two');
  s = await step(6);
  ok(s.carried === 'g', 'the globe on his back again');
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
  ok(store.every((k) => k.startsWith('try-dark')) && (await page.evaluate(() => localStorage.getItem('try-dark:lw-save-v2').includes('c2-mirrors') && localStorage.getItem('try-dark2:lw-save-v2').includes('-25,0,20'))), "neither the player's own game nor the saves of the first two trials are touched");
  if (by === 'keys') {
    // turned round close under the rock, with frames as uneven as on a phone: he once shook there, held between his wish and the wall
    for (const [u, v] of [[-22, -8.5], [-12, -8.4]]) {
      await page.evaluate(([u, v]) => { const d = window.__lw.dark({ hand: null }); Object.assign(d.light.C, { u, v, az: 20, free: true }); window.__lw.darkAt(u, v + 1.35, 180); }, [u, v]);
      await step(10);
      await press('act');
      await step(30);
      await stick(1, 0);
      const o = await page.evaluate(async () => {
        const T = [16, 8, 17, 34, 16, 11, 25, 8, 33, 16, 16, 9, 28, 17, 12, 34, 8, 22], set = window.__lw.darkSet();
        let root = set.scene.getObjectByName('Bolt_Head');
        while (root.parent !== set.scene) root = root.parent;
        let p = root.position.clone(), e = set.camera.position.clone(), was = null, back = 0, fast = 0, eye = 0;
        for (let i = 0; i < 480; i++) {
          const ms = T[(i * 7 + (i >> 3)) % T.length];
          window.__film.blind = true;
          window.__film.step(ms);
          for (let k = 0; k < 4; k++) await 0;
          const d = root.position.clone().sub(p), l = d.length();
          p = root.position.clone();
          eye = Math.max(eye, (set.camera.position.distanceTo(e) / ms) * 1000);
          e = set.camera.position.clone();
          fast = Math.max(fast, (l / ms) * 1000);
          if (l > 0.002) { if (was && was.dot(d) < 0) back++; was = d; }
        }
        return { back, fast, eye };
      });
      await stick(0, 0);
      await press('act');
      ok(o.back < 6 && o.fast < 2.8 && o.eye < 7.6, `turned under the rock at ${u}, ${v}: he goes round without shaking (${o.back} times back, ${o.fast.toFixed(1)} m/s, the eye ${o.eye.toFixed(1)} m/s)`);
    }
  }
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
