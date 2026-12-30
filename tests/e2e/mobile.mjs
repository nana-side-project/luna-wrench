// Phone checks: touch emulation (isMobile + hasTouch) in landscape 844x390 and portrait 390x844.
// - portrait shows the rotate notice (#rotate) and freezes the world; landscape hides it and the world runs on
// - touch UI (joystick, buttons) shown and the keyboard legend hidden; the joystick walks Bolt
// - the memory photo card keeps clear of the joystick (#joy) and the touch buttons
// - in the opening's whack prompt, 「オープニングを飛ばす」 (#skip) keeps clear of 「叩く」 (#tAct): a tap on 「叩く」 whacks
// - puzzle 3: a long press on 「長押しで　待つ」 (#tWait) moves the sun on; letting go stops it
// - the end card fits in a 390 px high screen
// Needs a server at LW_URL (default http://localhost:4173/). LW_SHOTS=dir saves e2e-mobile-*.png.
// LW_REF=path/to/prototype.html runs the checks the prototype supports (no saves, no frame counter) against it.
// Exits non-zero when any check fails or the page throws.
import fs from 'node:fs';
import path from 'node:path';
const PW = process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);
const URL = process.env.LW_URL || 'http://localhost:4173/';
const REF = process.env.LW_REF || '';
const SHOTS = process.env.LW_SHOTS || '';
const SLOW = 240000;
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const errors = [];
const fails = [];
const check = (ok, what) => {
  if (!ok) fails.push(what);
  log(ok ? '  check ok:' : '  CHECK FAILED:', what);
};
const LAND = { width: 844, height: 390 };
const PORT = { width: 390, height: 844 };

const browser = await chromium.launch({
  executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

async function phone(viewport) {
  const ctx = await browser.newContext({ viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(SLOW); // a tap waits for the next picture, and software may take long over one
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('[pageerror]', e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('[console.error]', m.text());
  });
  const cdp = await ctx.newCDPSession(page);
  const until = (fn, arg, what, timeout = SLOW) =>
    page.waitForFunction(fn, arg, { timeout, polling: 100 }).catch(() => {
      throw new Error('timed out waiting for: ' + what);
    });
  const shot = async (name) => {
    if (!SHOTS) return;
    try {
      await page.screenshot({ path: path.join(SHOTS, `e2e-mobile-${REF ? 'ref-' : ''}${name}.png`), timeout: 60000 });
    } catch (e) {
      log('  (screenshot failed)', e.message.split('\n')[0]);
    }
  };
  const box = (sel) =>
    page.evaluate((s) => {
      const e = document.querySelector(s);
      if (!e) return null;
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      const shown = !e.closest('[hidden]') && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, shown };
    }, sel);
  /** Press and hold a touch at the centre of an element (optionally dragging to dx,dy) for ms, then lift. */
  /** Press for `ms` milliseconds, or until the promise `ms()` returns is settled. */
  const touchHold = async (sel, ms, dx = 0, dy = 0) => {
    const b = await box(sel);
    const x = b.x + b.w / 2, y = b.y + b.h / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    if (dx || dy) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy, id: 1 }] });
    if (typeof ms === 'function') await ms();
    else await page.waitForTimeout(ms);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const load = async () => {
    if (REF) {
      await page.setContent(fs.readFileSync(REF, 'utf8'), { waitUntil: 'load', timeout: SLOW });
      await until(() => window.__lw && window.THREE, null, 'prototype running');
    } else {
      await page.goto(URL, { waitUntil: 'load', timeout: SLOW });
      // upright, the frame loop is paused from the start, so only wait for the hooks
      await until((v) => window.__lw && (v || window.__lw.frames > 1), viewport.height > viewport.width, 'game running');
    }
  };
  /** Frames rendered so far (the port counts them; for the prototype, Bolt's movement is the only evidence). */
  const frames = () => page.evaluate(() => (window.__lw.frames ?? -1));
  return { ctx, page, until, shot, box, touchHold, load, frames };
}

const overlap = (a, b) => a && b && a.shown && b.shown && a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
const fmtBox = (b) => (b ? `${b.shown ? '' : '(hidden) '}x${b.x.toFixed(0)}-${b.r.toFixed(0)} y${b.y.toFixed(0)}-${b.b.toFixed(0)}` : 'none');

try {
  // ---------- portrait from the start: the cold screen is covered by the rotate notice ----------
  {
    const P = await phone(PORT);
    await P.load();
    log('portrait cold screen');
    const coarse = await P.page.evaluate(() => matchMedia('(pointer: coarse)').matches && matchMedia('(orientation: portrait)').matches);
    check(coarse, 'emulated phone reports pointer: coarse and portrait');
    check((await P.box('#rotate')).shown, '#rotate shown in portrait on the cold screen');
    const top = await P.page.evaluate(() => {
      const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      return !!e && !!e.closest('#rotate');
    });
    check(top, '#rotate is on top of the cold screen');
    await P.shot('portrait-cold');
    await P.ctx.close();
  }

  // ---------- the longest reward, that of puzzle 2, on phones held sideways ----------
  if (!REF) {
    for (const size of [LAND, { width: 667, height: 375 }]) {
      const R = await phone(size);
      await R.page.addInitScript(() => localStorage.setItem('lw-save-v1', JSON.stringify({ p: 2, phase: 'reward', opened: true, matched: true, found: true, carry: false, done: false, hints: 0, times: [80, 60, 0, 0], heard: true, B: { x: 0, y: 0, z: 6 }, el: 0, tau: 0, rw: true })));
      await R.load();
      await R.page.evaluate(() => document.querySelector('#continue').click());
      await R.until(() => !document.querySelector('#reward').hidden && !document.querySelector('#rwNext').hidden, null, 'the reward of puzzle 2');
      const tag = await R.box('#rwTag'), next = await R.box('#rwNext'), lines = await R.page.$$eval('#rwLines p', (p) => p.length);
      check(lines === 3 && tag.y >= 6 && next.b <= size.height - 6, `the reward of puzzle 2 fits in ${size.width} x ${size.height}: ${lines} lines, tag ${fmtBox(tag)}, button ${fmtBox(next)}`);
      await R.shot(`reward-${size.width}`);
      await R.ctx.close();
      // puzzle 4 with the amounts on the screen: her three words keep clear of the stick
      const Q = await phone(size);
      await Q.page.addInitScript(() => localStorage.setItem('lw-save-v2', JSON.stringify({ v: 2, chapter: 1, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: { iron: { v: 1, given: 50, toolAt: 12, back: 40, dug: 90 } }, ch1: { p: 4, gather: false, lined: 1, phase: 'play', opened: true, matched: false, found: false, carry: false, done: false, hints: 0, times: [80, 60, 60, 0], heard: true, metRocket: true, t0: 0, B: { x: 0, y: 0, z: 9 }, el: 5, tau: 0.54, rw: false } })));
      await Q.load();
      await Q.page.evaluate(() => document.querySelector('#continue').click());
      await Q.until(() => !document.querySelector('#words').hidden && document.querySelector('#stage').classList.contains('iron-on'), null, 'the words of puzzle 4 and the amounts');
      const card = await Q.box('#words'), joy = await Q.box('#joy'), line = await Q.box('.iron-line'), high = await Q.page.$$eval('#words li', (l) => Math.max(...l.map((x) => x.getBoundingClientRect().height)));
      check(card.shown && joy.shown && !overlap(card, joy) && !overlap(card, line) && high < 30, `her words in ${size.width} x ${size.height}: ${fmtBox(card)}, a line ${high.toFixed(0)} px high; the stick ${fmtBox(joy)}, the amounts ${fmtBox(line)}`);
      await Q.shot(`words-${size.width}`);
      await Q.ctx.close();
    }
  }

  // ---------- landscape play ----------
  const L = await phone(LAND);
  const { page, until } = L;
  await L.load();
  if (!REF) await page.evaluate(() => localStorage.clear());
  log('landscape cold screen');
  check(!(await L.box('#rotate')).shown, '#rotate hidden in landscape');
  check(await page.evaluate(() => document.querySelector('#stage').classList.contains('touchui')), 'touch mode on (#stage.touchui)');
  await page.tap('#start');
  await until(() => !document.querySelector('#skip').hidden, null, 'skip button');
  // the eyes cue on a phone, answered by a tap on the screen
  await until(() => !document.querySelector('#cue').hidden, null, 'cue: open the eyes', 60000);
  const cue = await page.textContent('#cue');
  log('cue on a phone:', cue);
  check(cue.includes('画面をタップ'), 'phone cue asks for a tap');
  await page.touchscreen.tap(LAND.width / 2, LAND.height / 2);
  await until(() => document.querySelector('#lids').classList.contains('open'), null, 'eyes open after a tap', 60000);
  check(true, 'a tap on the screen opens the eyes');
  // walk to the rocket (teleports: software GL is slow) and reach the whack prompt 「「叩く」で、パネルを叩く」
  await until(() => window.__lw.op().canMove, null, 'Bolt can move in the opening');
  check((await L.box('#touch')).shown, 'touch controls shown for the walk to the rocket');
  const bw = await page.evaluate(() => window.__lw.bolt());
  const kw = 1 - 5 / Math.hypot(bw.x, bw.z);
  await page.evaluate(([x, z]) => window.__lw.teleport(x, z), [bw.x * kw, bw.z * kw]);
  await until(() => window.__lw.op().watchJump, null, 'walk hint gone');
  await page.evaluate(() => window.__lw.teleport(1.6, -6.1));
  await until(() => window.__lw.op().actLabel === '叩く' && !document.querySelector('#hint').hidden, null, 'whack prompt', 60000);
  const whackHint = await page.textContent('#hint');
  log('whack prompt on a phone:', whackHint);
  check(whackHint.includes('「叩く」で'), 'phone whack prompt names the 「叩く」 button');
  const skipBox = await L.box('#skip');
  const actBox = await L.box('#tAct');
  const top = await page.evaluate(() => {
    const a = document.querySelector('#tAct').getBoundingClientRect();
    const e = document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2);
    return { inAct: !!e && !!e.closest('#tAct'), id: e ? e.id || e.className || e.tagName : null };
  });
  log(`  opening #skip ${fmtBox(skipBox)} vs 「叩く」 #tAct ${fmtBox(actBox)}; element at the centre of 「叩く」: ${top.id}`);
  check(skipBox.shown, '「オープニングを飛ばす」 shown during the whack prompt');
  if (REF) {
    // the prototype puts #skip on top of 「叩く」 (fixed in the port: a deliberate change)
    log(`  ${top.inAct ? 'ok' : 'NOTE (prototype layout issue)'}: centre of 「叩く」 is inside #tAct: ${top.inAct}`);
  } else {
    check(top.inAct, 'the centre of 「叩く」 is the button itself, not 「オープニングを飛ばす」');
    check(!overlap(skipBox, actBox) && !overlap(skipBox, await L.box('#joy')), '「オープニングを飛ばす」 clear of 「叩く」 and the joystick');
    // follow the prompt with a real tap: the opening goes on (second whack), it is not skipped
    await page.tap('#tAct');
    await until(() => document.querySelector('#hint').textContent.includes('もう一回') || window.__lw.S().opened, null, 'after tapping 「叩く」', 60000);
    const st = await page.evaluate(() => ({ phase: window.__lw.S().phase, opened: window.__lw.S().opened, hint: document.querySelector('#hint').textContent }));
    check(st.phase === 'op' && !st.opened && st.hint.includes('もう一回'), `a tap on 「叩く」 whacks the panel and the opening goes on (${JSON.stringify(st)})`);
  }
  await L.shot('whack-prompt');
  await page.tap('#skip');
  await until(() => window.__lw.S().phase === 'play' && window.__lw.S().opened, null, 'play after skip');
  log('playing puzzle 1');
  await page.waitForTimeout(1500);
  const ui = {};
  for (const s of ['#touch', '#joy', '#tEye', '#tJump', '#tAct', '#tWait', '#keys', '#photo', '#rotate', '.tbtns', '#compass', '#mute']) ui[s] = await L.box(s);
  for (const [s, b] of Object.entries(ui)) log(`  ${s.padEnd(8)} ${fmtBox(b)}`);
  check(ui['#touch'].shown && ui['#joy'].shown && ui['#tAct'].shown && ui['#tJump'].shown && ui['#tEye'].shown, 'touch joystick and buttons shown');
  check(!ui['#keys'].shown, 'keyboard legend hidden in touch mode');
  check(!ui['#tWait'].shown, '「待つ」 button hidden outside puzzle 3');
  check(ui['#photo'].shown, 'photo card shown');
  check(!overlap(ui['#photo'], ui['#joy']), `photo card clear of the joystick (photo ${fmtBox(ui['#photo'])}, joy ${fmtBox(ui['#joy'])})`);
  check(!overlap(ui['#photo'], ui['.tbtns']), `photo card clear of the touch buttons (photo ${fmtBox(ui['#photo'])}, buttons ${fmtBox(ui['.tbtns'])})`);
  for (const s of ['#joy', '#tAct', '#tJump', '#tEye']) {
    const b = ui[s];
    check(b.x >= 0 && b.y >= 0 && b.r <= LAND.width && b.b <= LAND.height, `${s} inside the screen`);
  }
  await L.shot('landscape-play');

  // Mira's longest lines of chapter 1, with the band and the name tag, on two phone sizes; and how long they stay
  if (!REF) {
    const lines = ['寒い……足元も、きらきらしてる。でも、地球が見えるわ。ここじゃない。', '着陸の前に、上から見えたの。うさぎ岩の、長いほうの耳の影の先に、落ちていくのが。'];
    const around = ['#joy', '#tEye', '#tJump', '#tAct', '#photo', '#mute', '#goal', '#status'];
    const quiet = () => until(() => !document.querySelector('#sub').dataset.who, null, 'the line has gone', 60000);
    const say = async (text) => {
      await quiet();
      await page.waitForTimeout(300);
      await page.evaluate((t) => window.__lw.sayNow(t), text);
      // all of it is read at the moment the line is there: a short one may be over before a second question reaches the page
      const seen = await until(() => {
        const el = document.querySelector('#sub'), r = el.getBoundingClientRect();
        return el.textContent.length > 3 && el.dataset.who && { x: r.left - 4, y: r.top - 4, r: r.right + 4, b: r.bottom + 4, w: r.width, h: r.height, shown: true, tag: el.dataset.tag, low: el.classList.contains('low'), t: performance.now(), text: el.textContent, hint: getComputedStyle(document.querySelector('#hint')).visibility };
      }, null, 'a line', 60000);
      return seen.jsonValue();
    };
    await page.evaluate(() => window.__lw.teleport(20, -60)); // nothing to do here: no prompt but digging
    for (const vp of [{ width: 667, height: 375 }, LAND]) {
      await page.setViewportSize(vp);
      await until((w) => innerWidth === w, vp.width, 'the new size');
      for (const line of lines) {
        const b = await say(line), hit = [];
        for (const s of around) if (overlap(b, await L.box(s))) hit.push(s);
        check(b.tag === 'ロケット' && !hit.length, `${vp.width}x${vp.height}: 「${b.text.slice(0, 8)}…」 with its tag and band ${fmtBox(b)}${b.low ? ', low' : ''} covers nothing ${hit.join()}`);
        await L.shot(`line-${vp.width}`);
      }
      // as in the opening: the skip button is there, and the line stands above it
      const opening = (on) => page.evaluate((on) => (document.querySelector('#skip').hidden = !on), on);
      await opening(true);
      const b = await say('……ポンプ……ココ……ドコ？');
      check(!overlap(b, await L.box('#skip')) && !overlap(b, await L.box('#joy')) && !overlap(b, await L.box('#tAct')), `${vp.width}x${vp.height}: an opening line is clear of 「オープニングを飛ばす」 (${fmtBox(b)})`);
      await opening(false);
    }
    // a hint waits while a line stands, so that the line keeps its low place
    await quiet();
    const hint = () => page.evaluate(() => getComputedStyle(document.querySelector('#hint')).visibility);
    await page.evaluate(() => (document.querySelector('#hint').hidden = false));
    const under = await say('……チガウ……');
    check(under.low && under.hint === 'hidden', 'a line that begins under a hint stands low, and the hint waits');
    await quiet();
    check((await hint()) === 'visible', 'the hint is back when the line has gone');
    await page.evaluate(() => (document.querySelector('#hint').hidden = true));
    // the system's reduced motion in chapter 1: a line shows whole, and long enough to be read
    const b = await say('……チガウ……');
    await quiet();
    const ms = (await page.evaluate(() => performance.now())) - b.t;
    check(ms >= 1900, `reduced motion: a short line stays readable (${ms.toFixed(0)} ms >= 1900)`);
    await page.evaluate(() => window.__lw.teleport(0, 6));
  }

  // the joystick walks Bolt
  const b0 = await page.evaluate(() => window.__lw.bolt());
  await L.touchHold('#joy', 3000, 0, -40);
  const b1 = await page.evaluate(() => window.__lw.bolt());
  const moved = Math.hypot(b1.x - b0.x, b1.z - b0.z);
  log(`  joystick: Bolt moved ${moved.toFixed(2)} m`);
  check(moved > 0.5, 'joystick push walks Bolt');
  check(await page.evaluate(() => !document.querySelector('#joyK').style.transform), 'joystick knob recentres on release');

  // ---------- portrait mid-game: rotate notice, world frozen ----------
  await page.setViewportSize(PORT);
  await until(() => !document.querySelector('#rotate').hidden, null, '#rotate after turning upright', 30000);
  await page.waitForTimeout(500);
  const f0 = await L.frames(), p0 = await page.evaluate(() => window.__lw.bolt());
  await page.keyboard.down('w');
  await L.touchHold('#joy', 2500, 0, -40).catch(() => {}); // the joystick may be covered; try anyway
  await page.waitForTimeout(500);
  const f1 = await L.frames(), p1 = await page.evaluate(() => window.__lw.bolt());
  await page.keyboard.up('w');
  log(`  portrait: frames ${f0} -> ${f1}, Bolt moved ${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(3)} m`);
  check((await L.box('#rotate')).shown, '#rotate shown when turned to portrait');
  check(Math.hypot(p1.x - p0.x, p1.z - p0.z) < 1e-6, 'Bolt frozen in portrait (W held + joystick)');
  if (f0 >= 0) check(f1 === f0, 'no frames rendered while paused in portrait');
  await L.shot('portrait-paused');
  await page.setViewportSize(LAND);
  await until(() => document.querySelector('#rotate').hidden, null, '#rotate hidden back in landscape', 30000);
  if (f0 >= 0) {
    const f2 = await L.frames();
    await until((f) => window.__lw.frames > f + 2, f2, 'frames resume in landscape', 60000);
  }
  check(!(await L.box('#rotate')).shown, '#rotate hidden again in landscape');
  log('  back to landscape, the world runs');

  // ---------- puzzle 3: long-press 「待つ」 ----------
  await page.evaluate(() => window.__lw.startP3());
  await until(() => window.__lw.S().p === 3 && !document.querySelector('#tWait').hidden, null, 'puzzle 3 with the wait button');
  await page.waitForTimeout(1000);
  const w = { tWait: await L.box('#tWait'), tEye: await L.box('#tEye'), tAct: await L.box('#tAct'), tJump: await L.box('#tJump'), joy: await L.box('#joy'), photo: await L.box('#photo'), clock: await L.box('#clock') };
  for (const [s, b] of Object.entries(w)) log(`  ${s.padEnd(6)} ${fmtBox(b)}`);
  check(w.tWait.shown && w.tWait.b <= LAND.height && w.tWait.r <= LAND.width, '「待つ」 button shown inside the screen');
  check(!overlap(w.tWait, w.tAct) && !overlap(w.tWait, w.tJump) && !overlap(w.tWait, w.tEye), '「待つ」 button clear of the other buttons');
  check(!overlap(w.photo, w.joy), `memory #3 photo clear of the joystick (photo ${fmtBox(w.photo)})`);
  check(!overlap(w.clock, w.joy) && !overlap(w.clock, w.tWait), 'clock pill clear of the joystick and buttons');
  // put the sun well before the moment (a short press cannot reach it), hold, let go, and see it stop
  await page.evaluate(() => window.__lw.setSun(window.__lw.p3().tau3 - 0.45));
  const clock0 = await page.textContent('#clockT');
  const tau0 = await page.evaluate(() => window.__lw.p3().tau);
  // the finger stays down until the game has felt it: on a busy machine a fixed time is only a frame or two
  let mid;
  await L.touchHold('#tWait', async () => {
    await page.waitForFunction((t) => window.__lw.S().waiting && window.__lw.p3().waitK > 0.2 && window.__lw.p3().tau - t > 0.005, tau0, { timeout: 60000, polling: 100 }).catch(() => {});
    mid = await page.evaluate(() => ({ waiting: window.__lw.S().waiting, waitK: window.__lw.p3().waitK }));
    await L.shot('p3-wait');
  });
  await page.waitForTimeout(600);
  const r1 = await page.evaluate(() => ({ ...window.__lw.p3(), waiting: window.__lw.S().waiting, matched: window.__lw.S().matched }));
  await page.waitForTimeout(1500);
  const r2 = await page.evaluate(() => ({ ...window.__lw.p3(), waiting: window.__lw.S().waiting }));
  const clock1 = await page.textContent('#clockT');
  log(`  long press: tau ${tau0.toFixed(4)} -> ${r1.tau.toFixed(4)} (clock ${clock0} -> ${clock1}); 1.5 s later ${r2.tau.toFixed(4)}; mid-hold ${JSON.stringify(mid)}; after: waiting=${r1.waiting} snap=${r1.snap} matched=${r1.matched}`);
  check(mid.waiting === true, 'S.waiting while the button is held');
  check(r1.tau - tau0 > 0.005, 'long press on #tWait moves the sun on');
  check(r1.waiting === false, 'S.waiting false after the finger lifts');
  check(r1.snap || r1.matched || Math.abs(r2.tau - r1.tau) < 1e-4, 'the sun stops when the finger lifts (far from the moment)');
  // and a long press that runs into the moment, released there, matches the shadow
  for (let i = 0; i < 40; i++) {
    const d = await page.evaluate(() => {
      const p = window.__lw.p3();
      let d = p.tau3 - p.tau;
      d -= Math.round(d);
      return window.__lw.S().matched || p.snap ? 0 : d;
    });
    if (Math.abs(d) < 0.01) break;
    await L.touchHold('#tWait', d > 0.08 ? 900 : 300); // short presses, closer and closer, then let go
  }
  const matched = await page
    .waitForFunction(() => window.__lw.S().matched, null, { timeout: 60000, polling: 100 })
    .then(() => true)
    .catch(() => false);
  log(`  released near the moment: matched=${matched}, tau ${(await page.evaluate(() => window.__lw.p3().tau)).toFixed(4)}`);
  check(matched, 'releasing 「待つ」 near the moment matches the shadow');
  check(clock1 !== clock0, 'clock pill shows the new time');

  // ---------- the end card on a 390 px high screen ----------
  if (!REF) {
    await page.evaluate(() => {
      const S = JSON.parse(JSON.stringify(window.__lw.S()));
      Object.assign(S, { p: 4, phase: 'end', done: true, opened: true, found: true, carry: false, matched: true, times: [83, 141, 205, 312], hints: 3 });
      localStorage.setItem('lw-save-v1', JSON.stringify({ ...S, B: { x: 0, y: 0, z: 6 }, el: 0, tau: 0.3, rw: false }));
      // the game saves again when the page is left: keep this page from overwriting the end-card save
      Storage.prototype.setItem = () => {};
    });
    await page.reload({ waitUntil: 'load', timeout: SLOW });
    await until(() => window.__lw && window.__lw.frames > 1, null, 'game running after reload');
    await page.tap('#continue');
    await until(() => !document.querySelector('#end').hidden, null, 'end card');
    await page.waitForTimeout(800);
    const card = await L.box('#end .card');
    const btns = [await L.box('#againOp'), await L.box('#again')];
    const scroll = await page.evaluate(() => {
      const e = document.querySelector('#end');
      return { sh: e.scrollHeight, ch: e.clientHeight, doc: document.documentElement.scrollHeight };
    });
    log(`  end card ${fmtBox(card)} (h ${card.h.toFixed(0)}), buttons ${btns.map(fmtBox).join(' / ')}, overlay scroll ${JSON.stringify(scroll)}`);
    check(card.shown && card.y >= 0 && card.b <= LAND.height, `end card fits in ${LAND.height} px (top ${card.y.toFixed(0)}, bottom ${card.b.toFixed(0)})`);
    check(btns.every((b) => b.shown && b.b <= LAND.height), 'both end-card buttons on screen without scrolling');
    check(scroll.doc <= LAND.height, 'page itself does not scroll');
    const stats = await page.$$eval('#end .stats dd', (d) => d.map((x) => x.textContent));
    log('  end stats:', stats.join(' | '));
    await L.shot('end-landscape');
    // and upright the rotate notice covers the end card
    await page.setViewportSize(PORT);
    await until(() => !document.querySelector('#rotate').hidden, null, '#rotate over the end card', 30000);
    await L.shot('end-portrait');
  }

  if (errors.length) throw new Error('page error: ' + errors[0]);
  if (fails.length) throw new Error(fails.length + ' check(s) failed:\n  - ' + fails.join('\n  - '));
  log('PASS: phone checks');
  await browser.close();
  process.exit(0);
} catch (e) {
  log('FAIL:', e.message);
  await browser.close();
  process.exit(1);
}
