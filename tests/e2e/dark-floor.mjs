// The dark crater as a part of the run (docs/design/dark-crater.md), in nine parts of about a minute each: rim, floor, order, signs, scenes, script, bowl, end, leave. Each has a
// page of its own at `?from=dark` and begins where it needs to; between them he goes the whole way, with two thumbs on the glass.
//   LW_URL=http://localhost:4173/ node tests/e2e/dark-floor.mjs [--part rim,floor] [folder for pictures]
// LW_VIEW=667x375: the size of the screen; LW_REDUCED=1: he has asked for less movement (the parts scenes, end and leave).
// The page's clock is moved on by hand (clock.mjs), so a slow machine plays at the pace of a real one, and the times told are the
// player's. Where the crater has its places is read from the page; which way the light has to go this script knows, as a player who has found it.
import fs from 'node:fs';
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const args = process.argv.slice(2), at = args.indexOf('--part'), only = at < 0 ? null : args.splice(at, 2)[1].split(',');
const URL = process.env.LW_URL || 'http://localhost:4173/', shots = args[0], RAD = Math.PI / 180, PAGE = '?tier=phone&from=dark', KEEP = 'from-dark:lw-save-v2';
if (shots) fs.mkdirSync(shots, { recursive: true });
const A = { u: 12, v: 46 }, B = { u: -6, v: 6 }, M = { u: 4, v: -4 }, FLOWER = { u: 3, v: -35 }, OLD = { u: -19.5, v: -4.5 }, G = { u: -34, v: -2 };
const azOf = (a, b) => (Math.atan2(b.u - a.u, b.v - a.v) / RAD + 360) % 360, apart = (a, b) => ((a - b + 540) % 360) - 180;
const [WIDE, HIGH] = (process.env.LW_VIEW || '844x390').split('x').map(Number), motion = process.env.LW_REDUCED ? 'reduce' : 'no-preference';
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
/** Everything she says in the crater, in this order, letter for letter (story-script.md 2-5). */
const SCRIPT = ['……霜。何十億年も、ここで光を待ってたのかな。', '……あなた？', 'ふふ。そんな顔、してたのね。', '……その手の、あと。', '……ひとりで、ここまで。', '……ぜんぶ、ともった。', 'ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。'];
// how far he had come: as the save has it
const START = { a: [198, -37.6], b: 257, c: [-19.5, -4.5, 280], free: 0, g: [-34, -2, 20], carried: null, seen: [], over: false };
const TO_B = [204.228, -39.686], DOWN = { ...START, a: TO_B, seen: ['how', 'down', 'say:frost', 'B lit'] };
const FREE = { ...DOWN, b: azOf(B, M), free: 1, seen: [...DOWN.seen, 'blade', 'vein', 'thaw', 'free'] };
const FIT = { ...FREE, seen: [...FREE.seen, 'face', 'say:face', 'fit', 'took:C', 'say:alone'] };
/** All seven stand in the light: the small mirror before the vein, the globe in the ring. */
const ALL = { ...FIT, c: [2, -23.55, 174.3], g: [3, -35, 20] };

async function part(name, body, o = {}) {
  const t0 = Date.now(), errors = [], ctx = await b.newContext({ viewport: { width: WIDE, height: HIGH }, hasTouch: true, reducedMotion: o.motion ?? motion });
  await ctx.addInitScript(heldClock);
  if (o.store) await ctx.addInitScript((store) => { for (const k in store) if (localStorage.getItem(k) === null) localStorage.setItem(k, store[k]); }, o.store);
  let page, cdp, secs = 0, pics = 0, now = '', heard = [], saying = '', finger = null;
  const ok = (yes, what) => { if (!yes) throw new Error('not so: ' + what + ' ' + now); console.log(`  ${name.padEnd(6)} ${secs.toFixed(0).padStart(4)} s  ${what}`); };
  const open = async (button, q = PAGE) => {
    await page?.close();
    page = await ctx.newPage();
    cdp = await ctx.newCDPSession(page);
    finger = null;
    page.on('pageerror', (e) => errors.push(e.stack || e.message));
    await page.goto(URL + q, { timeout: 120000 });
    await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 240000, polling: 100 });
    await page.evaluate(() => { window.__film.hold(); window.__film.timers = true; });
    if (button) await page.evaluate((s) => document.querySelector(s).click(), button);
  };
  /** n steps of 1/20 s; every one is worked out, none is drawn. What she says is written down. */
  const step = async (n = 1) => {
    secs += n / 20;
    const [s, subs] = await page.evaluate(async (n) => {
      const subs = [];
      for (let i = 0; i < n; i++) {
        window.__film.blind = true;
        window.__film.step(50);
        for (let k = 0; k < 8; k++) await 0;
        subs.push(document.querySelector('#sub').textContent);
      }
      return [{ ...window.__lw.visit(), sub: subs.at(-1), ask: !document.querySelector('#ask').hidden, hint: document.querySelector('#hint').hidden ? '' : document.querySelector('#hint').textContent, act: document.querySelector('#tAct').textContent, eye: document.querySelector('#tEye').textContent }, subs];
    }, n);
    for (const x of subs) if (x !== saying) { if (saying && !x.startsWith(saying)) heard.push(saying); saying = x; }
    now = JSON.stringify({ him: s.him, hand: s.hand, carried: s.carried, deed: s.deed, light: s.light, on: s.on, phase: s.phase, busy: s.busy, sub: s.sub });
    return s;
  };
  const until = async (f, what, most = 60, n = 4) => { for (let i = 0; i < (most * 20) / n; i++) { const s = await step(n); if (f(s)) return s; } await step(); throw new Error(`timed out: ${what} ${now}`); };
  /** The picture as he sees it; mean light of its brightest 8 % too: there is no white in here. */
  const shot = async (what) => {
    const top = await page.evaluate(async () => {
      window.__film.blind = false;
      window.__film.step(50);
      for (let k = 0; k < 8; k++) await 0;
      const g = document.querySelector('#gl'), c = document.createElement('canvas'), x = c.getContext('2d');
      c.id = 'copy'; c.width = g.width; c.height = g.height; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
      x.drawImage(g, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, l = [];
      for (let i = 0; i < d.length; i += 16) l.push((d[i] + d[i + 1] + d[i + 2]) / 3);
      l.sort((a, b) => b - a);
      g.after(c);
      const n = Math.floor(l.length * 0.08);
      return l.slice(0, n).reduce((a, b) => a + b, 0) / n;
    });
    if (shots) await page.screenshot({ path: `${shots}/${name}-${String(++pics).padStart(2, '0')}-${what}.png`, timeout: 120000 });
    await page.evaluate(() => document.querySelector('#copy').remove());
    const { tris, calls } = await page.evaluate(() => { window.__film.blind = false; const g = window.__lw.gfx(); window.__film.blind = true; return g; });
    ok(top < 250 && tris <= 260000 && calls <= 95, `picture ${what}: nothing white (${top.toFixed(0)}), ${Math.round(tris / 1000)}k triangles, ${calls} calls`);
  };
  // ---- his hands: a stick (x to the right, y ahead) and two buttons
  const middle = async (id) => page.evaluate((id) => { const r = document.querySelector(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, id);
  const stick = async (x, y) => {
    if (!x && !y) {
      if (finger) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      finger = null;
      return;
    }
    const m = await middle('#joy');
    if (!finger) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [(finger = { ...m, id: 1 })] });
    finger = { x: m.x + x * 46, y: m.y - y * 46, id: 1 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [finger] });
  };
  /** which: the great button, or the one beside it */
  const press = async (which = 'act') => {
    const id = which === 'act' ? '#tAct' : '#tEye', p = await middle(id);
    await page.evaluate((id) => { window.__tapped = new Promise((r) => document.querySelector(id).addEventListener('pointerup', () => r(1), { once: true })); }, id);
    await page.touchscreen.tap(p.x, p.y);
    await Promise.race([page.evaluate(() => window.__tapped), new Promise((r) => setTimeout(r, 1500))]);
    return step(2);
  };
  const look = (az) => page.evaluate((az) => window.__lw.cam({ yaw: -az * Math.PI / 180 }), az);
  /** He goes there: the view turns to it, the stick is pushed ahead. stop: what ends the walk before. */
  const go = async (u, v, near = 0.7, stop = null) => {
    await stick(0, 1);
    let s;
    for (let i = 0; ; i++) {
      s = await step(2);
      if (Math.hypot(u - s.him.u, v - s.him.v) < near || stop?.(s)) break;
      if (i > 500) throw new Error(`does not get to ${u}, ${v}: ${now}`);
      await look(azOf(s.him, { u, v }));
    }
    await stick(0, 0);
    return step(3);
  };
  const face = async (az) => { await look(az); await stick(0, 1); await step(1); await stick(0, 0); return step(3); };
  const way = (s) => (s.hand === 'G' ? s.cage : s.light[s.hand].az);
  /** The stick held until the light goes that way; let go near it, the glass comes to rest by itself. */
  const aim = async (to, off = 1.4) => {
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
  };
  /** As if the page had been opened with this in the save: without loading the page. */
  const from = async (data, u, v, az = 180) => { heard = []; saying = ''; await page.evaluate(([d, u, v, az]) => window.__lw.darkFrom(d, u, v, az), [data, u, v, az]); return step(4); };
  /** The page is closed and opened again. */
  const again = async () => { await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await open('#continue'); return until((s) => s.phase !== 'title' && s.chapter === 2, 'the game goes on', 20); };
  const cardLine = () => page.evaluate(() => [...document.querySelectorAll('#goal p, #goalLead')].filter((e) => e.getClientRects().length).map((e) => e.textContent).join(''));
  const kit = { ok, open, step, until, shot, stick, press, go, face, aim, from, again, cardLine, look, page: () => page, secs: () => secs, heard: () => heard };
  try {
    await body(kit);
    if (errors.length) throw new Error('errors on the page');
    console.log(`dark crater, ${name}: ok (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  } catch (e) {
    console.log(`FAIL ${name}`, e.message, errors.join(' | '));
    await shot('fail').catch(() => {});
    process.exitCode = 1;
  }
  await ctx.close();
}
const START_BUTTON = '#start';

const PARTS = {
  // ---------- the rim, and down from it
  async rim({ ok, open, step, until, shot, stick, press, go, aim, from, again, cardLine, page }) {
    await open(START_BUTTON);
    let s = await step(1);
    await shot('first-picture');
    s = await until((s) => s.phase === 'play', 'the first picture', 4, 1);
    ok(s.lamp === 0 && !s.on.length && s.legs.length === 1 && !(await cardLine()) && !s.sub, 'the lamp out; the light lies on the dust below; the card names no thing to do, nobody speaks');
    s = await step(2); // the next picture has the stick
    const p0 = s.him;
    await stick(-1, 0);
    s = await step(12);
    await stick(0, 0);
    ok(Math.hypot(s.him.u - p0.u, s.him.v - p0.v) > 0.5, 'after the first picture the stick is his at once');
    s = await go(6, 48.5, 0.5);
    await page().evaluate(() => window.__lw.cam({ yaw: 0 }));
    await stick(0, 1);
    s = await until((s) => s.edge < 0, 'the far edge', 12, 2);
    await stick(0, 0);
    ok(s.him.v < 50 && !s.sub, 'pushed on against the far edge he stands and looks back, without a word');
    await step(16);
    await shot('looks-back');
    const home = () => page().evaluate(() => window.__lw.home());
    let h = await home();
    ok(h.there && h.north === 1, 'behind him lies the plain he has come over');
    await step(24);
    s = await go(A.u - 0.6, A.v + 1.4, 0.4);
    ok(s.deed?.w === 'A' && s.deed.do === 'turn', 'the mirror up here can be turned');
    await press();
    s = await step(20);
    const side = Math.sign(apart(azOf(A, B), s.light.A.az));
    await stick(side, 0);
    for (let i = 0; i < 80 && !s.on.includes('B'); i++) s = await step(1);
    await stick(0, 0);
    s = await step(24);
    ok(s.on.includes('B'), 'a push to the side, and below the great mirror answers');
    ok(s.legs[1]?.self === 'B' && s.legs[1].on === 'wall' && s.airs[1] > 0.2, 'it throws the light on: seen from up here');
    await shot('B-answers');
    await press();
    await step(20);
    // ---------- down; the page is closed in the fall
    await go(8, 46.2, 0.5);
    s = await go(1.6, 27, 1.5, (s) => s.down === 'chute' && s.him.h < 20);
    ok(s.down === 'chute' && s.lamp > 0.3, 'down through the dust, the lamp on');
    await shot('the-fall');
    h = await home();
    ok(h.there && h.north === 0, 'and from down here it is out of sight');
    s = await again();
    ok(s.phase === 'play' && s.on.includes('B') && s.him.h < 40, 'closed in the fall: he goes on, and the light stands as he left it');
    // ---------- 1 s after he is down the great mirror stands in the picture, whatever the phone, lit or dark
    for (const [w, h] of [[844, 390], [667, 375]]) for (const lit of [true, false]) {
      await page().setViewportSize({ width: w, height: h });
      await from({ ...START, a: lit ? TO_B : START.a, seen: ['how'] }, 8, 46.2, 195);
      await go(1.6, 27, 1.5, (s) => !!s.down);
      s = await until((s) => s.down === 'chute', 'down', 3, 1);
      s = await until((s) => !s.down, 'the floor', 12, 1);
      s = await step(20);
      const at = await page().evaluate(() => { const c = window.__lw.darkSet().camera, on = (x, y, z) => { const p = c.position.clone().set(x, y, z).project(c); return [(p.x + 1) / 2, (1 - p.y) / 2]; }, bar = document.querySelector('#compass, #strip, .compass')?.getBoundingClientRect(); return { mid: on(-37, -32.4, 279.2), top: on(-37, -31.3, 279.2), bar: bar ? bar.bottom / innerHeight : 0 }; });
      const [x, y] = at.mid;
      ok(x > 0.25 && x < 0.75 && y > 0.18 && y < 0.55 && at.top[1] > at.bar, `${w}x${h}, ${lit ? 'lit' : 'dark'}: 1 s after he is down the great mirror stands at ${(100 * x).toFixed(0)} %, ${(100 * y).toFixed(0)} % of the picture, clear of the strip`);
      ok(s.shown, 'and he with it');
      await shot(`landed-${w}-${lit ? 'lit' : 'dark'}`);
    }
  },

  // ---------- the lower mirror, the snow
  async floor({ ok, open, step, until, shot, stick, press, go, aim, from, again, cardLine, page, secs }) {
    await open(START_BUTTON);
    await until((s) => s.phase === 'play', 'the first picture', 4);
    let s = await from(DOWN, 1, 22, 200);
    await go(-6.5, 7.6, 0.4);
    await press();
    s = await step(20);
    ok(s.hand === 'B', 'at the lower mirror');
    await stick(1, 0);
    const seen = new Set();
    let turned = 0, warm = 0, others = 0;
    for (let i = 0; i < 500 && turned < 380; i++) { const w = s.light.B.az; s = await step(1); turned += Math.abs(apart(s.light.B.az, w)); for (const x of s.on) seen.add(x); warm = Math.max(warm, s.warm); others += s.burns.filter((m, i) => i !== 3 && m).length; }
    await stick(0, 0);
    ok(turned >= 380 && ['M', 'C', 'G'].every((x) => seen.has(x)) && s.hand === 'B', `it goes all the way round (${[...seen].join(' ')} answer on the way), and never stops by itself`);
    ok(s.seen.blade && !others, 'far back over the ridge a black tip has answered, no other');
    ok(warm === 1 && s.free > 0.05 && s.free < 1, `and where the light passed over the heap of snow, some of it is gone (${s.free.toFixed(2)})`);
    s = await aim(168);
    ok('3' in s.blades && s.blades[3] < 0.5 && s.burns[3] > 0.5, `the tip burns while light lies on it: ${s.burns[3].toFixed(1)} m of it`);
    ok((await cardLine()) === 'あの氷を、根もとまで光らせたい', 'the card says what that ice wants, not how');
    const top = await page().evaluate(() => { const c = window.__lw.darkSet().camera, p = c.position.clone().set(-28, -34 + 12.2, 285.2 + 39.7).project(c); return { y: ((1 - p.y) / 2) * innerHeight, sky: document.querySelector('#goal').getBoundingClientRect().top + 46 }; });
    ok(top.y > top.sky && top.y < HIGH * 0.5, `and it stands free in the picture (${top.y.toFixed(0)} of ${HIGH})`);
    await shot('the-tip-answers');
    s = await aim(azOf(B, M));
    ok(s.on.includes('M') && s.legs.at(-1).self === 'T', 'the light goes into the ice at the knob, and out of it below in the bowl');
    await shot('the-vein');
    await press();
    s = await step(60);
    ok(!s.sub, 'nobody says what it is good for');
    // ---------- lost
    s = await until((s) => s.signs === 1, 'a sign of the world', 27);
    ok(!s.ask && !s.sub, 'after a while something glints, without a word');
    s = await until((s) => s.signs === 2, 'she may be asked, 45 s after the last new sight', 22);
    ok(!s.sub, 'then she may be asked; she says nothing by herself');
    // ---------- 暗さ
    await page().keyboard.press('Escape');
    await step(2);
    const rows = await page().evaluate(() => [...document.querySelectorAll('[data-extra]')].filter((r) => !r.hidden).map((r) => r.textContent.trim()));
    ok(rows.some((r) => r.startsWith('暗さ')), 'the pause menu has 暗さ: ' + rows.join(' / '));
    await page().evaluate(() => document.querySelector('[data-extra="dark"] [data-v="2"]').click());
    ok((await page().evaluate(() => window.__lw.visit().bright)) === 2, 'あかるめ holds at once');
    await page().evaluate(() => document.querySelector('[data-extra="dark"] [data-v="1"]').click());
    await page().keyboard.press('Escape');
    await until((s) => s.phase === 'play', 'the menu closes', 4);
    // ---------- the snow: his lamp alone, slowly; the page closed when it is half gone; then the light
    s = await from({ ...DOWN, b: azOf(B, M), seen: [...DOWN.seen, 'face', 'say:face'] }, OLD.u + 1.7, OLD.v + 0.9, 240);
    const free0 = s.free;
    ok(s.deed?.w === 'C' && s.eye === '引く', 'in the snow it says 引く');
    await press('two');
    s = await step(10);
    ok(s.carried === null && s.free > free0 + 0.03 && !s.busy, 'it rocks and stays, and a little of the snow has come off');
    s = await step(200);
    ok(s.warm > 0 && s.free > free0 + 0.2, `his lamp on it: slowly, slowly it goes (${s.free.toFixed(2)})`);
    const half = s.free;
    s = await again();
    ok(s.free > half - 0.21 && s.free < 1, `closed with the snow half gone: it is still half gone (${s.free.toFixed(2)})`);
    s = await from({ ...DOWN, b: azOf(B, OLD) + 12, seen: [...DOWN.seen, 'face', 'say:face'] }, -6.5, 7.6, 200);
    await press();
    await step(20);
    s = await aim(azOf(B, OLD));
    ok(s.on.includes('C') || s.free === 1, 'the light of the great mirror on it');
    s = await until((s) => s.free === 1, 'the snow is gone', 6);
    ok(s.light.C.free && s.on.includes('G'), 'it stands free, and throws the light on to the old lamp');
    await shot('free');
  },

  // ---------- out of order: he leaps before he has turned the mirror on the rim (dark-crater.md 5, "Out of order")
  async order({ ok, open, step, until, shot, stick, press, go, aim, from, page, secs }) {
    await open(START_BUTTON);
    await until((s) => s.phase === 'play', 'the first picture', 4);
    let s = await from(START, 7.8, 45.6, 198);
    await go(1.6, 27, 1.5, (s) => !!s.down);
    await until((s) => !s.down && s.him.h < 1, 'the floor', 14);
    await until((s) => s.seen['say:frost'] && !s.sub, 'the frost', 20);
    const see = (u, v, h) => page().evaluate((p) => window.__lw.darkSee(...p), [u, v, h]), eyeAt = () => page().evaluate(() => { const c = window.__lw.darkSet().camera, d = c.getWorldDirection(c.position.clone()); return { p: c.position.toArray(), d: d.toArray() }; });
    // the glass as it was found, and turned to other sides; twice he goes straight to it
    for (const [az, dir] of [[186, 0], [225, 1], [30, -1]]) {
      s = await from({ ...START, b: az, seen: ['down', 'say:frost', 'floor'] }, B.u - 0.9 * Math.sin((az * RAD)), B.v - 1.5 * Math.cos(az * RAD), az);
      await step(6);
      await press();
      s = await step(12);
      ok(s.hand === 'B' && !s.on.includes('B') && s.hint.endsWith('鏡が回る'), `a hand on the dark glass at ${az}: 「${s.hint}」, not that light moves`);
      if (dir) { await stick(dir * 0.5, 0); s = await step(3); await stick(0, 0); s = await step(4); ok(!s.hint, 'pushed, the words go'); }
      s = await step(20);
      await press();
      s = await step(12);
      const A2 = await see(A.u, A.v, 38), head = await see(s.him.u, s.him.v, 1.8);
      ok(A2.in && A2.x > 0.2 && A2.x < 0.75 && A2.y > 0.17 && A2.y < 0.36 && head.x > 0.05 && head.x < 0.95 && head.y > 0.2 && head.y < 0.95, `let go: the mirror up there stands in the picture (${A2.x.toFixed(2)}, ${A2.y.toFixed(2)}), and he too (${head.x.toFixed(2)}, ${head.y.toFixed(2)})`);
      ok(s.glint && s.glint.t > 0 && s.act === '…', 'it glints; no button stands there meanwhile');
      if (az === 186) await shot('looks-up');
      let last = await eyeAt(), most = 0;
      for (let i = 0; i < 66; i++) { s = await step(1); const e = await eyeAt(), k = Math.acos(Math.min(1, e.d.reduce((n, x, j) => n + x * last.d[j], 0))) / RAD / 0.05; most = Math.max(most, k); last = e; }
      ok(most < 120 && s.act !== '…', `and back behind him, never faster than ${most.toFixed(0)} degrees a second`);
      if (az === 186) await shot('and-back');
    }
    // once only; and the stick is his after 0.6 s of it
    s = await from({ ...START, seen: ['down', 'say:frost', 'floor'] }, -6.5, 7.8, 186);
    await step(6); await press(); await step(20); await press(); await step(14);
    const p0 = (await step()).him;
    await stick(0, 1); s = await step(4); await stick(0, 0);
    ok(Math.hypot(s.him.u - p0.u, s.him.v - p0.v) > 0.05, 'a push on the stick ends the look, and he goes');
    await from({ ...START, seen: ['down', 'say:frost', 'floor'] }, -6.5, 7.8, 186);
    await step(6); await press(); await step(20); await press(); await step(80); await press(); await step(20);
    const before = (await eyeAt()).p;
    await press(); s = await step(4);
    ok(Math.hypot(...(await eyeAt()).p.map((x, i) => x - before[i])) < 2 && !s.glint, 'the second time he lets go of it nothing more is shown');
    // ---------- he asks her, with the button
    s = await until((s) => s.ask && !s.sub, 'she may be asked', 70);
    const said = [];
    for (let i = 0; i < 4; i++) {
      await step(50);
      await page().evaluate(() => document.querySelector('#ask').click());
      s = await until((s) => s.sub, 'her answer', 4, 1);
      if (i === 0 || i === 2) { const a = await see(A.u, A.v, 38); ok(a.in && a.y > 0.17 && a.y < 0.36, 'and with it he sees the mirror on the rim'); }
      if (i === 3) { await step(28); const w = await see(35, 18, 9); ok(w.in && w.x > 0.1 && w.x < 0.9, `the view goes to the way up, a grain of light runs up it (${w.x.toFixed(2)}, ${w.y.toFixed(2)})`); await shot('the-way-up'); }
      let text = ''; for (let k = 0; k < 40; k++) { s = await step(4); if (s.sub.length > text.length) text = s.sub; if (!s.sub) break; }
      said.push(text);
    }
    ok(said.join('|') === '……この鏡、お日さまの光が来てないね。|鏡って、光が来ると、きらっとするの。|縁の鏡の光を、下の大きな鏡へ。|上まで、歩いて登れる坂がある。', 'four answers, and all are so where he stands: ' + said.join(' | '));
    // ---------- up again, and all as it always was
    const t0 = secs();
    await go(37, 9, 1.5); await go(33, 26, 1.5); await go(14, 46.4, 1.5);
    ok(secs() - t0 < 24, `up on the rim again in ${(secs() - t0).toFixed(0)} s`);
    await go(A.u - 0.6, A.v + 1.4, 0.4);
    await press();
    s = await step(12);
    ok(s.hand === 'A' && s.hint.includes('光が動く'), 'on the rim it says that light moves, for the first time');
  },

  // ---------- what she says and what glints, whatever is missing
  async signs({ ok, open, step, until, press, from, page, stick }) {
    await open(START_BUTTON);
    await until((s) => s.phase === 'play', 'the first picture', 4);
    const F0 = { ...FIT, b: 90, seen: ['how', 'down', 'say:frost', 'B lit', 'floor', 'lookUp'] }, on = azOf(B, M), ask = () => page().evaluate(() => window.__lw.darkAnswer());
    const VEIN = [...F0.seen, 'blade', 'vein', 'thaw', 'free', 'face', 'say:face', 'fit', 'took:C', 'say:alone'], IN = { b: on, g: [3, -35, 20] };
    for (const [what, d, at, text] of [
      ['B lit, turned to nothing', { ...F0, free: 0 }, [-6.5, 7.8], 'この床の氷、ずっと奥まで続いてる。'],
      ['the same, asked in the bowl', { ...F0, free: 0 }, [14, -27.5], '上の床の氷、こっちまで続いてる。'],
      ['C carried off, B not on the clear ice', { ...F0, seen: VEIN, c: [20, 8, 30] }, [18, 5], 'この床の氷、ずっと奥まで続いてる。'],
      ['the globe in the ring, no light on it', { ...F0, ...IN, seen: [...VEIN, 'bend'], c: [20, 8, 30] }, [9, -27], '丸いランプ、まだ眠ってるね。'],
      ['the upper mirror turned away late', { ...F0, a: [150, -30], seen: VEIN, c: [20, 8, 30] }, [18, 5], 'お日さまの光、ここまで来てないね。'],
      ['on the rim, the light has gone on', { ...F0, seen: ['how', 'B lit'] }, [10.5, 46.7], 'あの光、下ではどう見えるのかな。'],
    ]) {
      await from(d, ...at, 180);
      await step(6);
      const got = await ask();
      ok(got === text, `${what}: ${got}`);
    }
    // ---------- the small mirror put down in the dark
    await from({ ...F0, a: START.a, seen: VEIN.filter((x) => x !== 'how'), carried: 'c', c: [-14, 1, 30] }, -14, 1, 60);
    let s = await step(6);
    if (!s.carried) { await press('two'); s = await step(14); }
    await press(); s = await step(12);
    ok(s.hand === 'C' && s.hint.endsWith('鏡が回る'), `put down in the dark: 「${s.hint}」`);
    await press(); s = await step(14);
    const b2 = await page().evaluate(() => window.__lw.darkSee(-6, 6, 1.6));
    await step(20);
    ok(s.seen.lookOver && b2, 'let go there, the view turns to the great mirror');
    // ---------- the first sign: seen when it shines, or only heard
    for (const [what, at, place] of [['at the old camp', [-31, -1], [-6, 6, 1.6]], ['in the bowl', [10, -26], [31, -28, -11]]]) {
      await from({ ...START, seen: ['down', 'say:frost', 'floor', 'bowl', 'camp', 'pocket', 'knob', 'lookUp'] }, ...at, 270);
      s = await until((s) => s.signs === 1, 'the sign', 40, 2);
      const waits = !!s.sign;
      if (waits) { await page().evaluate(([a, b]) => window.__lw.cam({ yaw: -a * Math.PI / 180 }), [azOf({ u: at[0], v: at[1] }, { u: place[0], v: place[1] })]); s = await until((s) => s.glint || !s.sign, 'it shines', 9, 1); }
      const p = await page().evaluate((p) => window.__lw.darkSee(...p), place);
      ok(!s.glint || (p.in && p.x > 0.03 && p.x < 0.97 && p.y > 0.1 && p.y < 0.93), `${what}: the first sign ${s.glint ? 'glints inside the picture' : 'is only heard'}${waits ? ', after it has waited for him to look there' : ''}`);
    }
    // ---------- in the right order nothing of this comes: B has light when he comes to it
    await from({ ...FIT, b: 90, seen: ['down', 'say:frost', 'B lit', 'floor'] }, -6 - Math.sin(90 * RAD) * 1.4, 6, 90);
    await step(6); await press(); s = await step(12);
    ok(s.hand === 'B' && s.hint.endsWith('光が動く'), `a hand on the lit glass: 「${s.hint}」`);
    await press(); s = await step(14);
    ok(!s.seen.lookUp && !s.glint, 'let go of the lit glass: nothing takes his view');
    // ---------- while he turns a glass the clock of who is lost stands still; with his hand on it and idle it runs
    await from({ ...FIT, b: 90 }, -6 - Math.sin(90 * RAD) * 1.4, 6, 90);
    await step(6); await press(); await step(12);
    for (let i = 0; i < 15; i++) { await stick(i % 2 ? 0.3 : -0.3, 0); s = await step(40); }
    await stick(0, 0);
    ok(s.hand === 'B' && s.signs === 0 && !s.ask, 'thirty seconds at a glass, turning it: no sign, no button');
    s = await until((s) => s.ask, 'she may be asked', 46, 2);
    await press(); await step(14);
    // ---------- sand: the button stands out where a beam is near, and a throw is seen everywhere
    const calm = () => page().evaluate(() => document.querySelector('#stage').classList.contains('dark-calm'));
    await from({ ...FIT, b: on }, 20, 10, 60); await step(20);
    ok(await calm(), 'no beam before him: the button is small and quiet');
    await press(); s = await step(8);
    ok((await page().evaluate(() => window.__lw.darkDust())) > 40, 'the sand he throws stands before him all the same');
    await from({ ...FIT, b: on }, -6, 0, 60); await step(20);
    ok(!(await calm()), 'before a beam it is the great one');
  },

  // ---------- the two scenes at the old mirror, and every line of the script in its order
  async scenes({ ok, open, step, until, shot, press, face, from, again, page, heard }) {
    await open(START_BUTTON);
    let s = await until((s) => s.phase === 'play', 'the first picture', 4);
    const sides = [[1.35, 0.9], [-1.2, 1.1], [1.1, -1.2], [-1.3, -0.8]];
    let i = 0;
    for (const free of [0, 1]) for (const [du, dv] of free ? sides : sides.slice(0, 2)) {
      const first = i++ % 2 ? 'act' : 'two', u = OLD.u + du, v = OLD.v + dv;
      if (!(await page().evaluate(([u, v, az]) => window.__lw.darkAt(u, v, az).stand, [u, v, azOf({ u, v }, OLD)]))) { console.log(`         (no room at ${du}, ${dv})`); continue; }
      await from({ ...FREE, free, seen: free ? FREE.seen : DOWN.seen }, u, v, azOf({ u, v }, OLD));
      let faces = 0, hands = 0, was = '', order = [];
      const watch = async (n) => { for (let k = 0; k < n; k++) { s = await step(2); const at = s.seq ?? ''; if (at !== was) { if (at === 'c2-dark-face') faces++, order.push('face'); if (at === 'c2-dark-hand') hands++, order.push('hand'); was = at; } if (s.phase === 'play' && !s.busy && k > 6) break; } };
      await watch(150);
      if (free) { // his hand: by 持つ, first or after he has turned it
        await step(8); // the buttons are back in the next pictures
        if (first === 'act') { await press(); s = await step(20); ok(s.hand === 'C' && !s.carried, '回す first: it only turns'); await press(); await step(20); }
        s = await step(2);
        if (s.deed?.w !== 'C') await face(azOf(s.him, OLD));
        await press('two');
        await watch(260);
        s = await step(6);
        ok(faces === 1 && hands === 1 && order.join() === 'face,hand' && s.carried === 'c', `free, from ${du}, ${dv}: first his face, then his hand, once each, and it is on his back`);
      } else {
        await press(first);
        await watch(40);
        ok(faces === 1 && !hands && !s.carried, `in the snow, from ${du}, ${dv}: his face, once, and nothing more`);
      }
    }
    // ---------- closed in the first scene; in the second, before and after it is on his back
    const near = [OLD.u + 0.9, OLD.v + 1.2, 217];
    await from(FREE, ...near);
    s = await until((s) => s.busy && s.sub, 'his face', 6);
    await shot('his-face');
    s = await again();
    s = await until((s) => s.busy, 'his face again', 6);
    ok(true, 'closed while he looks at himself: he sees himself anew');
    await until((s) => s.phase === 'play' && !s.busy, 'seen', 14);
    await face(azOf((await step()).him, OLD));
    await press('two');
    s = await until((s) => s.busy, 'his hand', 3, 1);
    await step(10);
    await shot('the-print');
    s = await until((s) => s.palm > 0.95, 'his hand lies in it', 4, 1);
    await shot('and-his-hand');
    s = await again();
    ok(s.carried === null && !s.seen.fit, 'closed before the glass is on his back: it still stands, and nothing is lost');
    await face(azOf((await step()).him, OLD));
    s = await until((s) => s.deed?.w === 'C', 'at it', 3);
    await press('two');
    s = await until((s) => s.lift > 0.35, 'he lifts it', 10, 1);
    await shot('lifted');
    s = await until((s) => s.carried === 'c', 'on his back', 6, 1);
    s = await again();
    ok(!s.carried && s.seen.fit && s.light.C.free, 'closed after it: it stands beside him, the scene is not seen twice');
    s = await until((s) => s.sub.startsWith('……ひ'), 'her line', 6);
  },

  // ---------- one run from the rim to the end, and all she says in it
  async script({ ok, open, step, until, shot, press, face, from, page, heard }) {
    await open(START_BUTTON);
    await until((s) => s.phase === 'play', 'the first picture', 4);
    const near = [OLD.u + 0.9, OLD.v + 1.2, 217];
    await from(START, 7.8, 45.6, 198);
    await page().evaluate((a) => { const l = window.__lw.dark({}).light; l.A = { az: a[0], slope: Math.tan((a[1] * Math.PI) / 180) }; window.__lw.darkAt(7.45, 44.6, 198, 35); }, TO_B);
    await until((s) => !s.down && s.him.h < 1, 'the floor', 14);
    await until((s) => s.seen['say:frost'] && !s.sub, 'the frost', 20);
    await page().evaluate((az) => { window.__lw.dark({}).light.B.az = az; }, azOf(B, M));
    await step(60);
    await page().evaluate(([u, v, az]) => void window.__lw.darkAt(u, v, az), near);
    await until((s) => s.busy, 'his face', 5);
    await until((s) => !s.busy && s.phase === 'play', 'seen', 14);
    await page().evaluate(() => { const d = window.__lw.dark({ free: 1 }); d.light.C.free = true; });
    await step(4);
    await face(azOf((await step()).him, OLD));
    await press('two');
    await until((s) => s.carried === 'c' && !s.busy, 'on his back', 16);
    await step(100);
    await page().evaluate((o) => { const d = window.__lw.dark({ carried: null }); Object.assign(d.light.C, { u: o.c[0], v: o.c[1], az: o.c[2] }); Object.assign(d.light.G, { u: o.g[0], v: o.g[1], h: -12 + 1.3 }); d.light.B.az = 135; window.__lw.darkAt(6, -31, 230); }, ALL);
    await until((s) => s.wish === 1, 'the last scene waits for him', 30);
    await step(8);
    await shot('waits-for-his-hand');
    await press();
    await until((s) => s.phase === 'play' && s.over, 'the end', 40);
    await step(20);
    const all = heard().join('');
    ok(all === SCRIPT.join(''), 'all she has said, from the rim to the end, is the script, letter for letter: ' + heard().join(' | '));
  },

  // ---------- the bowl, with the small mirror; up again, and the globe
  async bowl({ ok, open, step, until, shot, stick, press, go, face, aim, from, again, cardLine, page }) {
    await open(START_BUTTON);
    let s = await until((s) => s.phase === 'play', 'the first picture', 4);
    s = await from(FIT, OLD.u + 0.9, OLD.v + 1.2, 217);
    await press('two');
    s = await step(12);
    ok(s.carried === 'c' && !s.busy, 'the second time he just takes it');
    s = await again();
    ok(!s.carried && s.light.C.free, 'closed with it on his back: it stands beside him');
    await face(azOf((await step()).him, s.light.C));
    await press('two');
    s = await step(12);
    ok(s.carried === 'c', 'on his back again');
    await go(-26, 0.5);
    await go(-31, -3.8, 1);
    await go(-34.4, -5.2);
    await go(-21.5, -27, 2, (s) => s.down === 'slide');
    s = await step(10);
    ok(s.down === 'slide', 'down the smooth ice on his boots');
    await go(-14, -27, 1.5);
    await go(-3, -24.4, 1.2);
    await shot('the-bowl');
    await go(3.4, -21.9, 0.4);
    await face(190);
    await press();
    s = await step(60);
    ok(s.hand === 'C' && s.on.includes('C') && s.palm > 0.8, 'put down by the light, it slides into it, and is in his hand');
    const woke = new Set();
    await stick(1, 0);
    for (let i = 0; i < 160; i++) { s = await step(1); for (const k in s.blades) woke.add(k); if (Object.keys(s.blades).length > 1) throw new Error('two at a time'); }
    await stick(0, 0);
    ok(woke.size >= 2, `one blade after the other wakes: ${[...woke].join(' ')}`);
    s = await aim(azOf(s.light.C, FLOWER));
    ok('3' in s.blades && s.blades[3] > 0.7, 'the tall one, all of it');
    await shot('one-blade');
    await press();
    s = await step(40);
    ok((await cardLine()) === '七枚の氷、ぜんぶに光を' && !s.sub, 'the card says how many want light; she says nothing');
    const mirror = s.light.C;
    // ---------- inside the ring he looks round: ice and snow never stand between him and the eye
    const eyes = await page().evaluate(async () => {
      const out = [];
      for (let az = 0; az < 360; az += 45) {
        window.__lw.darkAt(3, -35.5, az);
        for (let i = 0; i < 20; i++) { window.__film.blind = true; window.__film.step(50); for (let k = 0; k < 8; k++) await 0; }
        const c = window.__lw.darkSet().camera.position, u = c.x + 31, v = 285.2 - c.z, r = Math.hypot(u - 3, v + 35), a = Math.abs((Math.atan2(u - 3, v + 35) * 180) / Math.PI);
        if (r > 5.2 && a > 30) out.push(`${az}: ${r.toFixed(1)}`);
      }
      return out;
    });
    ok(!eyes.length, 'inside the ring the eye stays inside, whichever way he looks ' + eyes.join(' '));
    await page().evaluate(() => void window.__lw.darkAt(9, -23, 100));
    await go(16, -25, 1);
    await go(31, -27, 1.5);
    await go(38, -16, 1.5);
    s = await go(33, -4, 1.2);
    ok(s.him.h > -1, 'up through the cleft');
    await page().evaluate(() => void window.__lw.darkAt(-30, 1, 240));
    await go(G.u + 1.5, G.v + 0.4, 0.4);
    await face(azOf((await step()).him, G));
    await press('two');
    s = await step(12);
    ok(s.carried === 'g', 'the globe on his back');
    s = await again();
    ok(!s.carried && Math.hypot(s.light.G.u - G.u, s.light.G.v - G.v) < 5 && Math.hypot(s.light.C.u - mirror.u, s.light.C.v - mirror.v) < 0.1, 'closed with it on his back: it stands beside him, the mirror below is where he left it');
    await face(azOf((await step()).him, s.light.G));
    await press('two');
    await step(12);
    await go(-34.4, -4.6);
    await go(-21.5, -27, 2, (s) => s.down === 'slide');
    await until((s) => !s.down, 'the bowl', 12);
    await go(-10, -24, 1.2);
    await go(-2, -26, 1);
    s = await go(FLOWER.u, FLOWER.v + 1, 0.4, (s) => s.busy || s.phase !== 'play');
    s = await until((s) => s.phase === 'cine' && s.busy, 'all of it, at once', 5, 1);
    ok(Object.keys(s.blades).length === 7 && s.all, 'light stands in all seven');
    await shot('all-at-once');
    // ---------- turned round close under the rock, with frames as uneven as on a phone: he once shook there
    for (const [u, v] of [[-22, -8.5], [-12, -8.4]]) {
      await from({ ...FIT, c: [u, v, 20] }, u, v + 1.35, 180);
      await step(10);
      await press();
      await step(30);
      await stick(1, 0);
      const o = await page().evaluate(async () => {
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
      ok(o.back < 6 && o.fast < 2.8 && o.eye < 7.6, `turned under the rock at ${u}, ${v}: he goes round without shaking (${o.back} times back, ${o.fast.toFixed(1)} m/s, the eye ${o.eye.toFixed(1)} m/s)`);
    }
  },

  // ---------- the last scene
  async end({ ok, open, step, until, shot, press, from, again, page }) {
    await open(START_BUTTON);
    let s = await until((s) => s.phase === 'play', 'the first picture', 4);
    const wait = async () => { s = await until((s) => s.wish === 1, 'it waits for his hand', 25, 2); s = await step(6); };
    await from(ALL, 6, -31, 230);
    await wait();
    const wall = await page().evaluate(() => { const c = window.__lw.darkSet().camera, d = c.getWorldDirection(c.position.clone()), h = window.__lw.visit().him; return { north: -d.z, before: 285.2 - c.position.z < h.v }; });
    ok(wall.north > 0.5 && wall.before, 'he is seen from behind the lamp, the wall with his shadow before him');
    ok(s.act === '手を上げる' && s.lamp < 0.1 && s.all && s.shown, 'his lamp out, his shadow on the wall, and one button');
    await new Promise((r) => setTimeout(r, 1400)); // styles fade in real time
    const shown = await page().evaluate(() => ['#joy', '#tEye', '#tJump', '#goal', '#compass'].filter((q) => {
      let k = 1;
      const e = document.querySelector(q);
      for (let x = e; x instanceof Element; x = x.parentElement) k *= +getComputedStyle(x).opacity;
      return e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && k > 0.05;
    }));
    ok(!shown.length, 'nothing else stands in the picture ' + shown.join(' '));
    await press();
    s = await until((s) => s.hail > 0.95, 'he lifts it', 3, 1);
    ok(true, 'pressed at once: his hand goes up');
    await shot('his-shadow');
    // ---------- never: he does it by himself; the page closed while it waits
    await from(ALL, 6, -31, 230);
    await wait();
    s = await step(100);
    ok(s.wish === 1 && s.hail === 0, 'it waits');
    s = await again();
    ok(!s.over, 'closed while it waited: it is all there again');
    await wait();
    s = await until((s) => s.hail > 0.95, 'by himself', 12, 2);
    ok(true, 'never pressed: after a while he does it by himself');
    s = await until((s) => s.phase === 'play' && s.over, 'the stick is his again', 40);
    ok(s.all && s.state === 'solved' && s.hail === 0 && !s.busy, 'the light stays');
    await step(40);
    await shot('after');
    s = await again();
    s = await step(40);
    ok(s.over && s.all && !s.busy, 'closed under the card: light still stands in the ice, and no scene begins');
    // ---------- left at three moments
    for (const [what, secs] of [['at its beginning', 0.7], ['while his hand is asked for', 0], ['at her last line', -1]]) {
      await from(ALL, 6, -31, 230);
      s = await until((s) => s.phase === 'cine' && s.busy, 'the last scene', 4, 1);
      if (secs > 0) await step(secs * 20);
      if (secs <= 0) await wait();
      if (secs < 0) { await press(); await until((s) => s.sub.startsWith('ここに'), 'her last line', 14, 2); }
      await page().evaluate(() => window.__lw.visitDo('skip'));
      s = await until((s) => s.phase === 'play' && s.over && !s.busy, 'left', 4, 1);
      ok(s.all && s.hail === 0 && !s.carried && (await page().evaluate(() => !document.querySelector('#stage').classList.contains('dark-hail'))), `left ${what}: the same light, the same place`);
    }
  },

  // ---------- away from it, at any moment
  async leave({ ok, open, step, until, shot, press, face, from, again, page }) {
    // a game with a full basket goes there, carries the globe behind it, and has all its iron afterwards
    await open('#continue');
    let s = await until((s) => s.phase === 'play' && s.chapter === 2 && s.him.h > 30, 'the first picture', 8);
    const kept = () => page().evaluate(() => window.__lw.gather());
    const iron0 = await kept();
    s = await from(FIT, G.u + 1.5, G.v + 0.4, 240);
    await face(azOf(s.him, G));
    await press('two');
    s = await step(20);
    ok(s.carried === 'g', 'the globe on his back, and the basket with it');
    await shot('globe-and-basket');
    s = await again();
    const iron1 = await kept(), lost = Object.keys(iron0).filter((k) => typeof iron0[k] === 'number' && ['ship', 'back', 'given', 'old'].includes(k) && iron0[k] !== iron1[k]);
    ok(iron1.back === 100 && iron1.ship === 100 && !lost.length, `100 iron in his basket and 100 in the ship, before and after ${lost.join(' ')}`);
    const out = async (what) => {
      await page().evaluate(() => { window.__lw.visitDo('leave'); window.__lw.visitDo('leave'); });
      await step(6);
      const left = await page().evaluate(() => window.__lw.darkLeft());
      ok(!left.in && !left.stage && !left.work && !left.down && !left.palm && !left.hail && !left.lamp && !left.gaze && !left.lock && !left.hand && Math.abs(left.fov - 50) < 20, `away ${what}: nothing is left over ${JSON.stringify(left)}`);
      return left.fov;
    };
    const fov = await out('from the rim');
    await from(START, A.u - 0.5, A.v + 1.3, 200);
    await press();
    s = await step(20);
    ok(s.hand === 'A', 'his hand on the upper mirror');
    ok((await out('while he turns it')) === fov, 'the lens too');
    s = await from(FIT, OLD.u + 0.9, OLD.v + 1.2, 217);
    await press('two');
    s = await step(12);
    ok(s.carried === 'c', 'the small one on his back');
    await out('while he carries it');
    await from(START, 7.8, 45.6, 198);
    await page().evaluate(() => void window.__lw.darkAt(7.45, 44.6, 198, 35));
    s = await until((s) => s.down, 'down', 4, 1);
    await out('in the fall');
    s = await from(FREE, OLD.u + 0.9, OLD.v + 1.2, 217);
    s = await until((s) => s.busy, 'his face', 5);
    await step(16);
    await out('while he looks at himself');
    s = await from({ ...FREE, seen: [...FREE.seen, 'face', 'say:face'] }, OLD.u + 0.9, OLD.v + 1.2, 217);
    await press('two');
    s = await until((s) => s.lift > 0.3, 'he lifts it', 10, 1);
    ok((await out('while he lifts it')) === fov, 'the lens too');
    await from(ALL, 6, -31, 230);
    await until((s) => s.wish === 1, 'the last scene', 25);
    ok((await out('while the last scene waits for his hand')) === fov, 'the lens too');
    s = await step(100);
    ok(!s.busy && s.phase !== 'cine', 'and nothing of it comes later');
    // and back at once into the first picture
    await from(ALL, 6, -31, 230);
    await step(60);
    await from(START, 10.5, 46.7, 186);
    s = await until((s) => s.phase === 'play' && !s.busy, 'the rim again', 6);
    ok(s.him.v > 45, 'left and come again at once: he stands on the rim');
  },
};
/** A game that has done chapter 1, with the greatest basket and iron in it and in the ship. */
const done = { state: 'solved', flags: {}, hintStep: 0, hintClock: 0, time: 0 };
const HAD = { iron: { v: 1, back: 100, ship: 100, given: 2400, dug: 2600, scoops: 30, pours: 9, hits: 3, shorts: 0, old: 0, id: 'abc', toolAt: 12 }, tools: { v: 1, up: true, visits: 5, lv: { basket: 4, width: 2 } } };
const OLD_SAVE = { v: 2, chapter: 2, ch1: { p: 4, phase: 'play', opened: true, matched: false, found: false, carry: false, done: true, hints: 0, times: [80, 90, 70, 60], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: true, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: 4, y: 0, z: 9 }, el: 400, tau: 0.6, rw: false }, seen: ['ch1-A', 'ch1-B', 'ch1-C'], puzzles: { 'c2-crack': done, 'c2-relay': done, 'c2-trail': done }, bolt: { x: -20.5, z: 238.5, face: 3 }, ext: { ...HAD, ch2: { at: 'dark', clean: true, hand: false, missed: false } } };
const STORE = { leave: { [KEEP]: JSON.stringify(OLD_SAVE) } };
for (const name of only ?? Object.keys(PARTS)) await part(name, PARTS[name], { store: STORE[name] });
await b.close();
