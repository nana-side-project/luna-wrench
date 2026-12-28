// Plays the whole opening at real speed (no reduced motion) and logs a timeline of its beats:
// the lit ship -> the dark ship falling -> cue -> E -> eyes open -> sit-up, a closer look, the view over the plain -> walk hint -> (ridge jump) -> near the rocket -> two whacks ->
// Earth turn -> title (~5.6 s) -> dip to black -> photo card during 「ポンプ」 -> play phase in third person.
// Needs a server at LW_URL (default http://localhost:4173/). Exits non-zero on failure or any page error.
// LW_REF=path/to/prototype.html runs the same script against the reference prototype instead (its timeline is the
// yardstick for the port). LW_RM=1 plays it with reduced motion (every wait 0.4 s; timing checks are skipped).
// LW_SHOTS=dir saves a screenshot at each beat (e2e-opening-*.png).
// Bolt's walk is done with the __lw.teleport hook: software GL runs at a few frames per second.
import fs from 'node:fs';
import path from 'node:path';
const PW = process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);
const URL = process.env.LW_URL || 'http://localhost:4173/';
const REF = process.env.LW_REF || '';
const RM = process.env.LW_RM === '1';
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
const browser = await chromium.launch({
  executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 1, reducedMotion: RM ? 'reduce' : 'no-preference' });
const page = await ctx.newPage();
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log('[pageerror]', e.message);
});
page.on('console', (m) => {
  if (m.type() === 'error') console.log('[console.error]', m.text());
});
const until = (fn, arg, what, timeout = SLOW) =>
  page.waitForFunction(fn, arg, { timeout, polling: 50 }).catch(() => {
    throw new Error('timed out waiting for: ' + what);
  });
const tp = (x, z) => page.evaluate(([x, z]) => window.__lw.teleport(x, z), [x, z]);
const shot = async (name) => {
  if (!SHOTS) return;
  try {
    await page.screenshot({ path: path.join(SHOTS, `e2e-opening-${REF ? 'ref-' : ''}${name}.png`), timeout: 60000 });
  } catch (e) {
    log('  (screenshot failed)', e.message.split('\n')[0]);
  }
};

/** In-page recorder: every DOM change of the opening's beats and the opening/camera state, stamped with performance.now(). */
const installRecorder = () =>
  page.evaluate(() => {
    const ev = (window.__tl = []);
    const add = (k, v) => ev.push({ t: performance.now(), k, v });
    const q = (s) => document.querySelector(s);
    const watch = (sel, fn, opts) => {
      const el = q(sel);
      if (!el) return add('missing', sel);
      let last = fn(el);
      add(sel, last);
      new MutationObserver(() => {
        const v = fn(el);
        if (v !== last) add(sel, (last = v));
      }).observe(el, opts);
    };
    const attr = { attributes: true, attributeFilter: ['hidden', 'class'] };
    const deep = { ...attr, childList: true, subtree: true, characterData: true };
    watch('#cue', (e) => (e.hidden ? 'hidden' : 'shown:' + e.textContent), deep);
    watch('#lids', (e) => e.className, attr);
    watch('#title', (e) => e.className, attr);
    watch('canvas', (e) => e.className, attr);
    watch('#hint', (e) => (e.hidden ? 'hidden' : 'shown:' + e.textContent), deep);
    watch('#photo', (e) => (e.hidden ? 'hidden' : 'shown'), attr);
    watch('#sub', (e) => e.textContent, { childList: true, subtree: true, characterData: true });
    // every step of the subtitle: whose it is, its name tag, the rocket's lit windows, and when the view went to the ship
    window.__said = [];
    new MutationObserver(() => {
      const el = q('#sub'), m = window.__lw.mira?.();
      window.__said.push({ t: performance.now(), text: el.textContent, who: el.dataset.who, tag: el.dataset.tag, lit: m?.litIdx.length });
    }).observe(q('#sub'), { childList: true, subtree: true, characterData: true });
    // while 「ポンプ」 is being said, is the photo card on screen?
    new MutationObserver(() => {
      if (q('#sub').textContent.includes('ポンプ') && !window.__pumpPhoto) {
        const p = q('#photo'), r = p.getBoundingClientRect();
        window.__pumpPhoto = { hidden: p.hidden, w: r.width, h: r.height, opacity: getComputedStyle(p).opacity, display: getComputedStyle(p).display };
      }
    }).observe(q('#sub'), { childList: true, subtree: true, characterData: true });
    // per-frame state: opening tweens, pull-out, phase, first/third person
    // frame pacing: software GL stalls show up as long frames, which delay every frame-checked wait
    let prev = '', lastF = performance.now();
    window.__frames = { n: 0, long: 0 };
    const poll = () => {
      const now = performance.now(), gap = now - lastF;
      lastF = now;
      window.__frames.n++;
      if (gap > 1000) {
        window.__frames.long++;
        add('frame', `long frame ${(gap / 1000).toFixed(2)} s`);
      }
      const lw = window.__lw, O = lw.op(), S = lw.S(), b = lw.bolt();
      if (O.canMove) window.__shotAt = 0; // the view over the plain, before he can move, is a shot too: Mira's is the first after the walk
      if (O.cineCam && !window.__shotAt) window.__shotAt = now;
      const s = JSON.stringify({ phase: S.phase, fp: b.fp, tween: !!O.tween, pull: !!O.pull, canMove: O.canMove, lock: O.lock, act: O.actLabel, cine: !!O.cineCam, shot: lw.spaceNow?.().shot ?? lw.landingNow?.().shot, near: b.fov < 45, night: lw.nightNow?.() != null });
      if (s !== prev) add('state', (prev = s));
      requestAnimationFrame(poll);
    };
    poll();
  });

let tStart = 0;
const dumpTimeline = async (title) => {
  const tl = await page.evaluate(() => window.__tl || []);
  console.log(`\n--- ${title} (s after 「はじめる」) ---`);
  for (const e of tl) if (e.t >= tStart) console.log(((e.t - tStart) / 1000).toFixed(2).padStart(7), e.k.padEnd(7), String(e.v).slice(0, 100));
  console.log('---');
  return tl;
};

try {
  if (REF) {
    await page.setContent(fs.readFileSync(REF, 'utf8'), { waitUntil: 'load', timeout: SLOW });
    await until(() => window.__lw && window.THREE, null, 'prototype running');
  } else {
    await page.goto(URL, { waitUntil: 'load', timeout: SLOW });
    await until(() => window.__lw && window.__lw.frames > 1, null, 'game running');
    await page.evaluate(() => localStorage.clear());
  }
  await installRecorder();
  await shot('0-cold');
  tStart = await page.evaluate(() => performance.now());
  // on a keyboard Enter is the large button (mobile.mjs taps it)
  await (REF ? page.click('#start') : page.keyboard.press('Enter'));
  log('started' + (RM ? ' (reduced motion)' : ''));
  await until(() => !document.querySelector('#cue').hidden, null, 'cue: open the eyes');
  log('cue:', await page.textContent('#cue'));
  check((await page.textContent('#cue')).includes('目を開ける'), 'cue says 目を開ける');
  await shot('1-cue');
  await page.keyboard.press('e');
  log('pressed E');
  if (!REF) {
    const shots = await page.evaluate(() => window.__tl.filter((e) => e.k === 'state').map((e) => JSON.parse(e.v).shot).filter((s, i, a) => s !== a[i - 1]));
    check(shots.filter(Boolean).join() === 'O1,O2,L0' && !shots.at(-1), `the ship is seen lit, then dark and tumbling, then coming down over the plain, and is gone before the crash (${shots.join()})`);
    // this test taps the moment the page is there, so the set is finished behind a black picture (SPACE_READY.late at most);
    // from the first picture it is 18.7 s by the clock to the first press, and up to a frame more for each of 30 letters and waits
    // (the count over the plain keeps the picture's clock, however slow the frames)
    const nights = await page.evaluate(() => window.__tl.filter((e) => e.k === 'state').map((e) => ({ t: e.t, on: JSON.parse(e.v).night }))), n0 = nights.findIndex((e) => e.on), n1 = nights.findIndex((e, i) => i > n0 && !e.on);
    check(n0 >= 0 && n1 > n0 && nights.slice(n1).every((e) => !e.on), `after the crash a night passes, once, and is gone before the first press (${n0 >= 0 && n1 > 0 ? ((nights[n1].t - nights[n0].t) / 1000).toFixed(1) : '?'} s)`);
    const t = await page.evaluate((t) => {
      const lit = window.__tl.find((e) => e.k === 'state' && JSON.parse(e.v).shot).t, cue = window.__tl.find((e) => e.k === '#cue' && e.v.startsWith('shown')).t;
      return { black: (lit - t) / 1000, cue: (cue - lit) / 1000, frame: (performance.now() - window.__tl[0].t) / window.__frames.n / 1000 };
    }, tStart), most = 20.2 + 30 * t.frame;
    log(`black for ${t.black.toFixed(1)} s, then ${t.cue.toFixed(1)} s to the first press (at most ${most.toFixed(1)} s at ${(1 / t.frame).toFixed(1)} fps)`);
    if (!RM) check(t.cue < most && t.black < 10, 'not too long before the first press');
  }
  await until(() => document.querySelector('#lids').classList.contains('open'), null, 'eyes open');
  log('eyes open');
  await until(() => window.__lw.op().pull || window.__lw.op().canMove, null, 'pull-out');
  log('pull-out');
  if (!RM) await shot('2-pullout');
  await until(() => window.__lw.op().canMove, null, 'Bolt can move');
  const hint = await page.textContent('#hint');
  log('can move; hint:', hint);
  check(!(await page.isHidden('#hint')) && hint.includes('ロケットまで歩こう'), 'walk hint shown');
  if (!REF) {
    const st = await page.evaluate(() => window.__tl.filter((e) => e.k === 'state').map((e) => ({ t: e.t, ...JSON.parse(e.v) })));
    if (!RM) check(st.some((s) => s.near && s.fp), 'he looks closer at the ship');
    const top = st.find((s) => s.cine), end = top && st.find((s) => s.t > top.t && !s.cine);
    check(!!top && !!end, `the view stands over the plain${top && end ? ` for ${((end.t - top.t) / 1000).toFixed(2)} s` : ''}`);
  }
  check((await page.evaluate(() => window.__lw.bolt().fp)) === false, 'third person after the pull-out');
  await shot('3-walkhint');
  // walk off 5 m toward the rocket, then the ridge (jump hint), then near the rocket
  const b = await page.evaluate(() => window.__lw.bolt());
  const k = 1 - 5 / Math.hypot(b.x, b.z);
  await tp(b.x * k, b.z * k);
  await until(() => window.__lw.op().watchJump, null, 'walk hint gone, jump watch armed');
  log('walked 5 m; walk hint hidden:', await page.isHidden('#hint'));
  await tp(9.5, -27.5);
  await until(() => !document.querySelector('#hint').hidden && document.querySelector('#hint').textContent.includes('跳ぶ'), null, 'jump hint');
  log('jump hint:', await page.textContent('#hint'));
  await page.keyboard.down(' ');
  await until(() => window.__lw.op().jumped, null, 'jumped');
  await page.keyboard.up(' ');
  log('jumped at the ridge');
  await tp(1.6, -6.1); // where the walk from the crash site (11.6, -43.5) reaches the rocket (6.5 m)
  await until(() => window.__lw.op().actLabel === '叩く', null, 'whack prompt');
  log('near the rocket; hint:', await page.textContent('#hint'));
  await shot('4-whack');
  await page.keyboard.press('e');
  await until(() => document.querySelector('#hint').textContent.includes('もう一回'), null, 'second whack prompt');
  await page.keyboard.press('e');
  log('two whacks');
  await until(() => window.__tl.some((e) => e.k === '#title' && /\bshow\b/.test(e.v)), null, 'title shown'); // from the recorder: with reduced motion it is up for less than a second
  log('title shown');
  if (!RM) {
    await page.waitForTimeout(1500);
    await shot('5-title');
  }
  await until(() => window.__tl.some((e) => e.k === 'canvas' && /\bdip\b/.test(e.v)), null, 'dip to black');
  log('dip');
  await until(() => window.__pumpPhoto || window.__lw.S().phase === 'play', null, '「ポンプ」 line');
  if (!RM) await shot('6-pump');
  await until(() => window.__lw.S().opened && window.__lw.S().phase === 'play', null, 'opening finished');
  log('play; goal:', await page.textContent('#goalT'));
  await page.waitForTimeout(1000);
  await shot('7-play');

  const tl = await dumpTimeline('timeline');
  const after = (t, pred) => tl.find((e) => e.t > t && pred(e));
  const titleOn = after(tStart, (e) => e.k === '#title' && /\bshow\b/.test(e.v));
  const titleOff = titleOn && after(titleOn.t, (e) => e.k === '#title' && !/\bshow\b/.test(e.v));
  const titleS = titleOn && titleOff ? (titleOff.t - titleOn.t) / 1000 : NaN;
  log(`title on screen ${titleS.toFixed(2)} s (expected about 5.6 s)`);
  if (!RM) check(titleS > 5.2 && titleS < 7.0, `title lasts about 5.6 s (got ${titleS.toFixed(2)})`);
  const dipOn = after(tStart, (e) => e.k === 'canvas' && /\bdip\b/.test(e.v));
  const dipOff = dipOn && after(dipOn.t, (e) => e.k === 'canvas' && !/\bdip\b/.test(e.v));
  check(!!dipOn && !!dipOff && !!titleOff && dipOn.t > titleOff.t, 'dip to black after the title');
  if (dipOn && dipOff) log(`dip ${((dipOff.t - dipOn.t) / 1000).toFixed(2)} s (expected about 1.15 s)`);
  const pp = await page.evaluate(() => window.__pumpPhoto);
  log('photo card during 「ポンプ」:', JSON.stringify(pp));
  check(pp && !pp.hidden && pp.w > 0 && pp.h > 0 && pp.display !== 'none', 'photo card visible during 「ポンプ」');
  if (!REF) {
    // who speaks: the ship's alarm has no name; Mira's first word lights a window with each syllable
    const said = (await page.evaluate(() => window.__said)).filter((e) => e.text), at = (t) => said.find((e) => e.text.includes(t));
    const LINES = ['ケイコク……ケイコク……', 'ショウトツ マデ……ザザッ……3、2……', '……ボ……ル……ト？', '……ウシロ……ミテ……', '……カエ……リタイ', '……ポンプ……ココ……ドコ？'];
    check(LINES.every((l) => said.some((e) => e.text === l)), 'every line of the opening is typed in full, and #sub holds nothing but the line');
    check(said[0].who === 'ship' && !said.some((e) => e.who === 'ship' && e.tag), `the alarm is the ship's voice, without a name tag (${JSON.stringify(said[0])})`);
    check(at('ト？').tag === 'ロケット' && at('……ト').lit === 3 && (RM || (at('ボ').lit === 1 && at('ル').lit === 2)), `ボ, ル, ト light three windows under the tag 「ロケット」 (${at('ボ').lit}, ${at('ル')?.lit}, ${at('ト').lit})`);
    const wait = (at('ボ').t - (await page.evaluate(() => window.__shotAt))) / 1000;
    // 2.6 s by the clock at most (tests/unit/mira-lights.test.ts), two typed dots, and up to two frames for each of five waits
    const frame = (await page.evaluate(() => (performance.now() - window.__tl[0].t) / window.__frames.n)) / 1000, most = 3.1 + 10 * frame;
    log(`from power-on to 「ボ」 ${wait.toFixed(2)} s (at most ${most.toFixed(2)} s at ${(1 / frame).toFixed(1)} fps)`);
    if (!RM) check(wait < most, 'the first word does not keep the player waiting');
    const w = await page.evaluate(() => ({ cine: window.__lw.op().cineCam, ...window.__lw.mira() }));
    check(!w.cine && w.override === null && w.litIdx.join() === '0,4,8' && w.metRocket, `afterwards three windows round the ship (${JSON.stringify(w)})`);
  }
  const s = await page.evaluate(() => ({ phase: window.__lw.S().phase, fp: window.__lw.bolt().fp, p: window.__lw.S().p }));
  check(s.phase === 'play' && s.fp === false && s.p === 1, `play phase, third person, puzzle 1 (${JSON.stringify(s)})`);
  check(!(await page.isHidden('#photo')), 'photo card stays after the opening');
  const total = ((after(tStart, (e) => e.k === 'state' && e.v.includes('"phase":"play"'))?.t ?? NaN) - tStart) / 1000;
  log(`opening total ${total.toFixed(1)} s (including the test's teleports and key presses)`);
  const fr = await page.evaluate(() => window.__frames);
  log(`frames: ${fr.n} in the opening (${(fr.n / total).toFixed(1)} fps), ${fr.long} longer than 1 s`);
  if (errors.length) throw new Error('page error: ' + errors[0]);
  if (fails.length) throw new Error(fails.length + ' check(s) failed: ' + fails.join('; '));
  log('PASS: opening played through' + (RM ? ' (reduced motion)' : ' at real speed'));
  await browser.close();
  process.exit(0);
} catch (e) {
  log('FAIL:', e.message);
  await shot('fail');
  try {
    await dumpTimeline('partial timeline');
  } catch {
    /* ignore */
  }
  await browser.close();
  process.exit(1);
}
