// The sound controls: the speaker button and slider at the top right on a PC, the volume rows of the pause menu on a
// PC and on phones, and the subtitle's place on phones.
// - PC: a click on the button or a drag on the slider never takes the focus from the game, turns the camera or stops
//   a held key; moving the slider while muted unmutes; M; Tab reaches both, arrow keys then move the slider only
// - pause menu: three sliders with 40 px high touch areas; everything fits without scrolling at 844x390 and 667x375
// - phones: a 44 px button that covers nothing; the longest subtitles take at most two rows between the memory card,
//   the joystick and the buttons, above the prompt; words do not move while a line types
// - positions and mute survive a reload
// Needs a server at LW_URL (default http://localhost:4173/). LW_SHOTS=dir saves e2e-volume-*.png.
import path from 'node:path';
const PW = process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);
const URL = process.env.LW_URL || 'http://localhost:4173/';
const SHOTS = process.env.LW_SHOTS || '';
const ONLY = process.env.LW_ONLY || ''; // 'pc' or 'phone'
const t0 = Date.now();
const fails = [];
const check = (ok, what) => {
  if (!ok) fails.push(what);
  console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s] ${ok ? 'ok' : 'FAILED'}: ${what}`);
};
const browser = await chromium.launch({
  executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
async function open(viewport, touch) {
  const ctx = await browser.newContext({ viewport, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const until = (fn, arg) => page.waitForFunction(fn, arg, { polling: 50 });
  const start = async () => {
    await page.goto(URL);
    await until(() => window.__lw && window.__lw.frames > 1);
    check(!(await page.locator('#vol').isVisible()), 'no sound control on the start screen');
    await page.evaluate(() => {
      window.__sub = [];
      const s = document.querySelector('#sub');
      new MutationObserver(() => window.__sub.push([s.textContent, s.dataset.rest || ''])).observe(s, { childList: true, characterData: true, subtree: true, attributes: true });
    });
    await page.evaluate(() => document.querySelector('#start').click());
    await until(() => !document.querySelector('#skip').hidden);
    // the player watches (ui/watch.ts): the sound button comes with his first touch or key
    await until(() => document.querySelector('#stage').matches('.scene'));
    await until(() => !document.querySelector('#mute').checkVisibility({ visibilityProperty: true })); // it fades
    check(true, 'nothing stands in the picture of the opening');
    await page.keyboard.press('e');
    await until(() => document.querySelector('#mute').checkVisibility({ visibilityProperty: true }));
    check(true, 'a key brings the sound button in the opening');
    await page.evaluate(() => document.querySelector('#skip').click());
    await until(() => window.__lw.S().phase === 'play' && window.__lw.S().opened);
  };
  const box = (sel) =>
    page.evaluate((s) => {
      const e = document.querySelector(s), r = e.getBoundingClientRect();
      return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, shown: e.checkVisibility() && r.width > 0 };
    }, sel);
  const shot = (n) => (SHOTS ? page.screenshot({ path: path.join(SHOTS, `e2e-volume-${n}.png`) }) : null);
  const st = () =>
    page.evaluate(() => ({
      vol: JSON.parse(localStorage.getItem('lw-volume') || 'null'),
      muted: localStorage.getItem('lw-muted') === '1',
      level: document.querySelector('#mute').dataset.level,
      label: document.querySelector('#mute').getAttribute('aria-label'),
      focus: document.activeElement?.id || document.activeElement?.tagName,
      hud: Number(document.querySelector('#vol input').value),
    }));
  return { ctx, page, until, start, box, shot, st };
}
const overlap = (a, b) => a.shown && b.shown && a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
const mid = (b) => [b.x + b.w / 2, b.y + b.h / 2];

async function pc() {
  const P = await open({ width: 1024, height: 600 }, false);
  const { page, box, st } = P;
  await P.start();
  const goal = await box('#goal'), vol = await box('#vol'), title = await box('.goal .lbl');
  check(vol.x > title.x + 80 && vol.r <= goal.r && vol.y >= goal.y, `the control sits on the goal panel's first line (x${vol.x | 0}-${vol.r | 0} y${vol.y | 0}-${vol.b | 0})`);
  check((await page.textContent('#keys')).includes('M'), 'M is listed with the other keys');
  await page.mouse.click(400, 400);
  const yaw = () => page.evaluate(() => window.__lw.bolt().yaw);
  const yaw0 = await yaw();
  // the button
  await page.mouse.click(...mid(await box('#mute')));
  let s = await st();
  check(s.muted && s.level === 'x' && s.label === '音を出す' && s.focus === 'gl', `a click mutes and the game keeps the focus (${JSON.stringify(s)})`);
  // a drag on the slider while muted and while W is held
  const sl = await box('#vol .lw-slider');
  await page.keyboard.down('w');
  await page.mouse.move(sl.x + 60, sl.y + 13);
  await page.mouse.down();
  await page.mouse.move(sl.x + 40, sl.y + 60, { steps: 2 }); // off the slider: still held
  await page.mouse.move(sl.x + 6 + (sl.w - 12) * 0.3, sl.y + 300, { steps: 2 });
  await page.mouse.up();
  s = await st();
  check(!s.muted && s.vol.master === 0.3 && s.hud === 30 && s.level === '1' && s.focus === 'gl', `a drag unmutes and sets 30 (${JSON.stringify(s)})`);
  const b0 = await page.evaluate(() => window.__lw.bolt());
  await page.waitForTimeout(1500);
  const b1 = await page.evaluate(() => window.__lw.bolt());
  await page.keyboard.up('w');
  check(Math.hypot(b1.x - b0.x, b1.z - b0.z) > 0.2, 'the held W still walks Bolt after the drag');
  check(Math.abs((await yaw()) - yaw0) < 1.5, 'the camera was not dragged');
  // down to 0 is silence; the button brings the last volume back
  await page.mouse.click(sl.x + 2, sl.y + 13);
  s = await st();
  check(s.vol.master === 0 && s.level === 'x' && !s.muted, 'at 0 the icon shows silence');
  await page.keyboard.press('m');
  s = await st();
  check(s.vol.master > 0 && s.level !== 'x' && !s.muted, `M from 0 brings the last volume back (${s.vol.master})`);
  await page.keyboard.press('m');
  check((await st()).muted, 'M mutes');
  await page.keyboard.press('m');
  check(!(await st()).muted, 'M again unmutes');
  // game keys with the game focused
  const v0 = (await st()).hud;
  await page.keyboard.press('ArrowLeft');
  check((await st()).hud === v0, 'arrow keys leave the volume alone while the game has the focus');
  // Tab
  await page.evaluate(() => document.querySelector('#mute').focus());
  await page.keyboard.press('Space');
  check((await st()).muted, 'Space works on the button reached with Tab');
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  s = await st();
  check(s.hud === v0 + 5 && s.focus === 'INPUT', `Tab, then an arrow key moves the slider (${v0} -> ${s.hud})`);
  const ring = await page.evaluate(() => getComputedStyle(document.querySelector('#vol .lw-track')).outlineStyle);
  check(ring === 'solid', 'the focused slider has a visible ring');
  await P.shot('pc');
  await page.keyboard.press('Escape');
  s = await st();
  check(s.focus === 'gl' && !(await page.evaluate(() => window.__lw.menu())), 'Esc on the slider goes back to the game');
  // the menu
  await page.evaluate(() => window.__lw.menu(true));
  let inside = true;
  for (const [key, n] of [['Tab', 18], ['Shift+Tab', 18]])
    for (let i = 0; i < n; i++) {
      await page.keyboard.press(key);
      inside &&= await page.evaluate(() => !!document.activeElement.closest('.ch2-menu'));
    }
  check(inside, 'Tab goes round inside the open menu');
  await page.focus('#vol input');
  await page.keyboard.press('Escape');
  check(!(await page.evaluate(() => window.__lw.menu())), 'Esc closes the menu even from the slider behind it');
  await page.evaluate(() => window.__lw.menu(true));
  const names = await page.$$eval('.ch2-menu input[type=range]', (a) => a.map((x) => x.getAttribute('aria-label')));
  check(names.join() === '全体の音量,音楽,効果音', 'the menu has 全体の音量 / 音楽 / 効果音');
  const ms = await box('.ch2-menu .lw-slider[data-ch="music"]');
  await page.mouse.move(ms.x + ms.w - 12, ms.y + 20);
  await page.mouse.down();
  await page.mouse.move(5, 5, { steps: 3 }); // ends over the dark area around the panel
  await page.mouse.up();
  s = await st();
  check(s.vol.music === 0 && (await page.evaluate(() => window.__lw.menu())), 'a drag that ends outside the panel sets the value and keeps the menu open');
  await P.shot('pc-menu');
  await page.click('.ch2-seg[data-k="sound"] button[data-v="off"]');
  s = await st();
  check(s.muted && s.level === 'x', 'the menu\'s OFF mutes and the button follows');
  await page.reload();
  await P.until(() => window.__lw && window.__lw.frames > 1);
  s = await st();
  check(s.muted && s.level === 'x' && s.vol.music === 0 && s.hud === v0 + 5, 'mute and volumes survive a reload');
  await P.ctx.close();
}

const LONG = ['寒い……足元も、きらきらしてる。でも、地球が見えるわ。ここじゃない。', 'ナビコアを探しましょう。あれがあれば、帰還軌道を計算できるの。', 'すごく寒くて、足元がきらきらしてた。それから……地球が、見えなかった。', 'うさぎ岩の、長いほうの耳の影の先に、落ちていくのが。']; // the last: a line of three rows is cut in two (ui/text.ts)
async function phone() {
  const P = await open({ width: 844, height: 390 }, true);
  const { page, box } = P;
  await P.start();
  await page.evaluate(() => window.__lw.startP2()); // Mira speaks: 「……アンテナ……ヨンデル……」
  await P.until(() => window.__sub.some(([t, r]) => t && r));
  await P.until(() => window.__sub.some(([t, r], i, a) => t && !r && i && a[i - 1][1]));
  check(true, 'a typed line keeps room for its rest, then has none left');
  await P.until(() => !document.querySelector('#sub').textContent);
  for (const vp of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
    const tag = `${vp.width}x${vp.height}`;
    await page.setViewportSize(vp);
    await P.until((w) => innerWidth === w, vp.width);
    const mute = await box('#mute');
    check(mute.shown && mute.w >= 44 && mute.h >= 44, `${tag}: the sound button is ${mute.w}x${mute.h}`);
    check(!(await box('#vol .lw-slider')).shown, `${tag}: no slider on the HUD`);
    for (const s of ['#status', '#photo', '#joy', '.tbtns']) if (overlap(mute, await box(s))) check(false, `${tag}: the sound button covers ${s}`);
    await page.evaluate(() => {
      document.querySelector('#tWait').hidden = false;
    });
    const others = [];
    for (const s of ['#joy', '.tbtns', '#photo']) others.push([s, await box(s)]);
    for (const line of LONG) {
      const m = await page.evaluate((text) => {
        const el = document.querySelector('#sub'), out = [], px = parseFloat;
        el.dataset.who = 'mira';
        el.dataset.range = 'far';
        el.dataset.tag = 'ミラ　ロケットのAI';
        el.classList.add('low'); // as every line on a phone
        for (const n of [1, 9, text.length]) {
          el.textContent = text.slice(0, n);
          el.dataset.rest = text.slice(n);
          const g = document.createRange();
          g.setStart(el.firstChild, 0);
          g.setEnd(el.firstChild, 1);
          const first = g.getBoundingClientRect();
          const all = el.getBoundingClientRect(), cs = getComputedStyle(el), fs = px(cs.fontSize), name = px(getComputedStyle(el, '::before').height) + 2; // the band, the name tag and the text
          out.push({ fx: first.left, fy: first.top, x: all.left, y: all.top, r: all.right, b: all.bottom, fs, shown: true, rows: Math.round((el.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom) - name) / (fs * 1.5)) });
        }
        return out;
      }, line);
      const full = m[2], hit = others.filter(([, b]) => overlap(full, b)).map(([s]) => s);
      check(full.rows <= 2 && !hit.length, `${tag}: 「${line.slice(0, 8)}…」 ${line.length} characters, ${full.rows} rows of ${full.fs.toFixed(1)} px, x${full.x | 0}-${full.r | 0} y${full.y | 0}-${full.b | 0}, covers nothing ${hit.join()}`);
      if (Math.abs(m[0].fx - full.fx) > 1 || Math.abs(m[0].fy - full.fy) > 1) check(false, `${tag}: the first character moves while the line types`);
      if (line === LONG[0]) await P.shot(`phone-${vp.width}-sub`);
    }
    // in a memory her words stand in the black bar below, which has room for one row
    const bar = await page.evaluate((text) => {
      const el = document.querySelector('#sub'), st = document.querySelector('#stage').classList;
      st.add('barred');
      el.textContent = text;
      el.dataset.rest = '';
      const g = document.createRange();
      g.selectNodeContents(el);
      const r = g.getBoundingClientRect(), out = { rows: Math.round(r.height / parseFloat(getComputedStyle(el).lineHeight)), b: r.bottom, x: r.left, r: r.right };
      st.remove('barred');
      return out;
    }, 'だいじょうぶ。……ちゃんと、着陸してみせるから。');
    check(bar.rows === 1 && bar.b <= vp.height && bar.x >= 0 && bar.r <= vp.width, `${tag}: the longest line of a memory stands in its bar in one row, ${JSON.stringify(bar)}`);
    await page.evaluate(() => {
      const el = document.querySelector('#sub');
      el.textContent = '';
      for (const k of ['who', 'range', 'tag', 'rest']) delete el.dataset[k];
      window.__lw.menu(true);
    });
    const panel = await box('.ch2-menu-panel'), joy = await box('#joy'), btns = await box('.tbtns');
    const sc = await page.evaluate(() => {
      const p = document.querySelector('.ch2-menu-panel');
      return [p.scrollHeight, p.clientHeight];
    });
    check(sc[0] <= sc[1] && panel.y >= 0 && panel.b <= vp.height, `${tag}: the menu fits without scrolling (${sc} of ${vp.height})`);
    check(!overlap(panel, joy) && !overlap(panel, btns), `${tag}: the menu keeps clear of the joystick and the buttons`);
    for (const ch of ['master', 'music', 'sfx']) {
      const b = await box(`.ch2-menu .lw-slider[data-ch="${ch}"]`);
      if (b.h < 40 || b.w < 120) check(false, `${tag}: the ${ch} slider is only ${b.w}x${b.h}`);
    }
    const b = await box('.ch2-menu .lw-slider[data-ch="sfx"]');
    await page.touchscreen.tap(b.x + b.w / 2, b.y + b.h / 2);
    const v = (await P.st()).vol?.sfx;
    check(v === 0.5, `${tag}: a tap in the middle of 効果音 sets ${v}`);
    await P.shot(`phone-${vp.width}-menu`);
    await page.touchscreen.tap(...mid(await box('.ch2-menu-close')));
    check(!(await page.evaluate(() => window.__lw.menu())), `${tag}: つづける closes the menu`);
    await page.evaluate(() => window.__lw.menu(true)); // put 効果音 somewhere else for the next size
    await page.touchscreen.tap(b.x + b.w - 12, b.y + b.h / 2);
    await page.evaluate(() => window.__lw.menu(false));
  }
  // upright (a touch PC or tablet window without the rotate notice): still inside the screen
  await page.setViewportSize({ width: 390, height: 844 });
  await P.until(() => !document.querySelector('#rotate').hidden);
  const up = await page.evaluate(() => {
    const m = document.querySelector('.ch2-menu');
    m.hidden = false;
    const p = m.querySelector('.ch2-menu-panel'), r = p.getBoundingClientRect();
    const out = { x: r.left, r: r.right, y: r.top, b: r.bottom, fits: p.scrollHeight <= p.clientHeight && p.scrollWidth <= p.clientWidth };
    m.hidden = true;
    return out;
  });
  check(up.fits && up.x >= 0 && up.r <= 390 && up.y >= 0 && up.b <= 844, `390x844: the menu fits upright (${JSON.stringify(up)})`);
  await P.ctx.close();
}

const run = async (f) => {
  try {
    await f();
  } catch (e) {
    check(false, `${f.name}: ${e.message || e}`);
  }
};
if (ONLY !== 'phone') await run(pc);
if (ONLY !== 'pc') await run(phone);
await browser.close();
console.log(fails.length ? `FAILED (${fails.length}):\n- ` + fails.join('\n- ') : 'all volume checks passed');
process.exit(fails.length ? 1 : 0);
