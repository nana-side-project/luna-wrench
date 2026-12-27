// Chapter 2 framework UI (WP-B1), driven through window.__lw hooks with a stand-in chapter (__lw.devChapter()):
// - chapter 1: no 「？ ミラに聞く」; Esc and a tap on the BOLT-7 status open the pause menu, which pauses the game
//   (S.t0 moves on by the pause) and lists exactly ヒントの早さ / 音 / 画面を回す速さ / 動きを減らす / きろく
// - the hint speed set in the menu is used and saved (lw-save-v2)
// - the cold screen with a save: 「つづきから」 big, 「はじめから」 small with one confirmation
// - the stand-in chapter: the ask button (H key and tap) climbs the ladder, the checklist rows, the widget slot and its
//   owner (nearest anchor, tapped row), the goal panel following the owner, a solved row struck through
// - phones (touch, 844x390 and 667x375): the ask button is at least 44 px high; the menu, the ask button, the widget,
//   the checklist, the photo and the 「写真」/「やること」 tab never overlap the joystick's or the buttons' boxes; on these
//   short screens only one of the photo and the checklist shows and the tab swaps them; the widget slot (a 200 px
//   widget, as wide as chapter 2's) never covers the status box, the goal panel, the ask button or the left cards;
//   checklist rows are 44 px tap targets or as tall as fits above the joystick
// - the hint clock runs in play, stands still while the menu is open and in a cinematic's shots, and runs in a
//   cinematic's playable shot, where the ask button and the widget show (R-5)
// - 動きを減らす (menu) keeps subtitles readable: a line stays its typing time + linger (chapter 1 and 2)
// - with no hint ladder active the ask button hides, unless the chapter gives a fallback answer (Chapter.hint)
// - by the rocket the action button reads 「ミラの声」 and asks Mira (7.1)
// - a cinematic closed mid-way may be skipped after 3 s on its second viewing (7.3)
// - a save made in the air resumes at the nearest remembered safe spot (10 test 12)
// Needs a server at LW_URL (default http://localhost:4173/). LW_SHOTS=dir saves e2e-ch2ui-*.png.
import path from 'node:path';
const PW = process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);
const URL = process.env.LW_URL || 'http://localhost:4173/';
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

async function open(viewport, touch) {
  const ctx = await browser.newContext({ viewport, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(SLOW); // a click waits for the next picture, and software may take long over one
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('[pageerror]', e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('[console.error]', m.text());
  });
  const until = (fn, arg, what, timeout = SLOW) =>
    page.waitForFunction(fn, arg, { timeout, polling: 100 }).catch(() => {
      throw new Error('timed out waiting for: ' + what);
    });
  const shot = async (name) => {
    if (!SHOTS) return;
    try {
      await page.screenshot({ path: path.join(SHOTS, `e2e-ch2ui-${name}.png`), timeout: 60000 });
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
  const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
  const start = async () => {
    await page.goto(URL, { waitUntil: 'load', timeout: SLOW });
    await until(() => window.__lw && window.__lw.frames > 1, null, 'game running');
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load', timeout: SLOW });
    await until(() => window.__lw && window.__lw.frames > 1, null, 'game running after clearing storage');
    await press('#start');
    await until(() => !document.querySelector('#skip').hidden, null, 'skip button');
    await press('#skip');
    await until(() => window.__lw.S().phase === 'play' && window.__lw.S().opened, null, 'play after skip');
  };
  return { ctx, page, until, shot, box, press, start };
}

const overlap = (a, b) => a && b && a.shown && b.shown && a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
/** Log every text #sub shows with its time (with reduced motion a line appears whole), to measure how long it stays. */
const watchSubTimes = (page) =>
  page.evaluate(() => {
    window.__subT = [];
    new MutationObserver(() => window.__subT.push([performance.now(), document.querySelector('#sub').textContent])).observe(document.querySelector('#sub'), {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
/** ms the first full showing of a line containing `part` stayed on screen (null while it still shows). */
const shownFor = (page, part) =>
  page.evaluate((p) => {
    const L = window.__subT;
    const i = L.findIndex(([, t]) => t.includes(p));
    if (i < 0) return null;
    const j = L.findIndex(([, t], k) => k > i && !t.includes(p));
    return j < 0 ? null : L[j][0] - L[i][0];
  }, part);
const fmtBox = (b) => (b ? `${b.shown ? '' : '(hidden) '}x${b.x.toFixed(0)}-${b.r.toFixed(0)} y${b.y.toFixed(0)}-${b.b.toFixed(0)}` : 'none');
const menuShown = () => !document.querySelector('.ch2-menu')?.hidden;
const menuHidden = () => !!document.querySelector('.ch2-menu')?.hidden;

try {
  /* ---------- desktop (keyboard and mouse) ---------- */
  {
    log('desktop 1024x640');
    const P = await open({ width: 1024, height: 640 }, false);
    const { page, until, press, box } = P;
    await P.start();

    // chapter 1: no ask button
    check(!(await box('#ask')).shown, 'chapter 1: 「？ ミラに聞く」 hidden');

    // Esc opens the pause menu and pauses the game
    const t0a = await page.evaluate(() => window.__lw.S().t0);
    await page.keyboard.press('Escape');
    await until(menuShown, null, 'menu after Esc');
    const labels = await page.$$eval('.ch2-mrow:not([hidden]) > span', (s) => s.map((x) => x.textContent)); // the view has a row only where 「投げる」 took its button
    log('  menu items:', labels.join(' / '));
    check(JSON.stringify(labels) === JSON.stringify(['ヒントの早さ', '音', '画面を回す速さ', '動きを減らす', 'きろく']), 'menu items are exactly ヒントの早さ / 音 / 画面を回す速さ / 動きを減らす / きろく');
    const segs = await page.$$eval('.ch2-seg[data-k="hint"] button', (b) => b.map((x) => x.textContent));
    check(JSON.stringify(segs) === JSON.stringify(['すぐ', 'ふつう', 'なし']), 'ヒントの早さ offers すぐ / ふつう / なし');
    check(await page.evaluate(() => window.__lw.menu()), '__lw.menu() reports the menu open');
    await page.waitForTimeout(1500);
    // set the hint speed to すぐ
    await press('.ch2-seg[data-k="hint"] button[data-v="soon"]');
    await until(() => window.__lw.hintSpeed() === 'soon', null, 'hint speed soon');
    // records view: 「ロケットと話した回数」, never the word ヒント
    await press('.ch2-mbtn[data-act="rec"]');
    const rec = await page.textContent('.ch2-menu-rec');
    log('  records:', rec.replace(/\s+/g, ' ').trim());
    check(rec.includes('ロケットと話した回数') && !rec.includes('ヒント'), 'きろく shows 「ロケットと話した回数」 (she has not said her name yet) and never the word ヒント');
    await press('.ch2-mbtn[data-act="back"]');
    await page.keyboard.press('Escape');
    await until(menuHidden, null, 'menu closed by Esc');
    const t0b = await page.evaluate(() => window.__lw.S().t0);
    log(`  S.t0 moved on by ${(t0b - t0a).toFixed(0)} ms over the pause`);
    check(t0b - t0a >= 1400, 'the pause held the chapter-1 clock (S.t0 moved on by the paused time)');
    const saved = await page.evaluate(() => window.__lw.saveDoc());
    check(saved && saved.v === 2 && saved.settings.hintSpeed === 'soon', 'the hint speed is saved in lw-save-v2');
    check(saved && saved.ch1 && saved.ch1.opened === true && saved.chapter === 1, 'chapter 1 is saved as its v1 snapshot inside v2');

    // a tap on the status opens it too
    await press('#status');
    await until(menuShown, null, 'menu after clicking the status');
    await press('.ch2-menu-close');
    await until(menuHidden, null, 'menu closed by つづける');

    // the cold screen with a save
    await page.reload({ waitUntil: 'load', timeout: SLOW });
    await until(() => window.__lw && window.__lw.frames > 1, null, 'game after reload');
    const cont = await box('#continue'), anew = await box('#restart');
    log(`  つづきから ${fmtBox(cont)} (h ${cont.h.toFixed(0)}), はじめから ${fmtBox(anew)} (h ${anew.h.toFixed(0)})`);
    check(cont.shown && anew.shown && cont.h > anew.h && cont.w > anew.w, 'cold screen: 「つづきから」 big, 「はじめから」 small');
    await press('#restart');
    await until(() => !document.querySelector('#confirmNew').hidden, null, 'confirmation');
    check((await page.textContent('#confirmQ')) === 'いまの続きは消えます。はじめから遊びますか？', 'はじめから asks once: 「いまの続きは消えます。はじめから遊びますか？」');
    await press('#confirmNo');
    check(await page.evaluate(() => document.querySelector('#confirmNew').hidden && !!document.querySelector('#continue')), 'やめる keeps the save');
    await press('#continue');
    await until(() => window.__lw.S().phase === 'play', null, 'play after continue');
    check((await page.evaluate(() => window.__lw.hintSpeed())) === 'soon', 'the hint speed came back from the save');

    // 動きを減らす from the menu, chapter 1: Mira's line shows whole and stays readable (typing time + linger)
    await page.keyboard.press('Escape');
    await until(menuShown, null, 'menu for 動きを減らす');
    await press('.ch2-seg[data-k="rm"] button[data-v="on"]');
    await until(() => window.__lw.hints().reducedMotion === true, null, '動きを減らす on');
    await page.keyboard.press('Escape');
    await until(menuHidden, null, 'menu closed');
    await watchSubTimes(page);
    await page.evaluate(() => window.__lw.teleport(0, 4.6));
    await until(() => !document.querySelector('#prompt').hidden && document.querySelector('#promptT').textContent.includes('ロケットの声'), null, 'chapter 1 talk prompt at the rocket');
    await page.keyboard.press('e');
    await until(() => window.__subT.some(([, t]) => t.length > 0), null, 'a chapter-1 line', 60000);
    const firstLine = await page.evaluate(() => window.__subT.find(([, t]) => t.length > 0)[1]);
    await until((p) => window.__subT.some(([, t], k, L) => k > L.findIndex(([, x]) => x === p) && t !== p), firstLine, 'the chapter-1 line clears', 60000);
    const ch1Ms = await shownFor(page, firstLine);
    log(`  chapter 1 with 動きを減らす: 「${firstLine}」 stayed ${ch1Ms.toFixed(0)} ms`);
    check(ch1Ms >= 1900, `chapter 1, 動きを減らす on: a subtitle stays readable (${ch1Ms.toFixed(0)} ms >= 1900)`);
    await page.keyboard.press('Escape');
    await until(menuShown, null, 'menu for 動きを減らす off');
    await press('.ch2-seg[data-k="rm"] button[data-v="off"]');
    await until(() => window.__lw.hints().reducedMotion === false, null, '動きを減らす off');
    await page.keyboard.press('Escape');
    await until(menuHidden, null, 'menu closed');

    // the stand-in chapter
    await page.evaluate(() => window.__lw.devChapter());
    await until(() => !document.querySelector('#ask').hidden, null, 'ask button in the dev chapter', 60000);
    check(true, 'chapter 2 on: 「？ ミラに聞く」 shows');
    const rows = await page.$$eval('.ch2-check-row', (r) => r.map((x) => x.querySelector('b').textContent));
    check(rows.length === 3, `checklist rows: ${rows.join(', ')}`);
    await until(() => window.__lw.widgetOwner() === 'dev-a' && !document.querySelector('.ch2-widget').hidden, null, 'widget owner dev-a', 60000);
    check((await page.textContent('#goalT')) === 'Dev goal A', 'the goal panel follows the widget owner');
    check((await page.textContent('.ch2-widget-body')).includes('widget A'), 'the owner\'s widget shows in the slot');
    // the widget slot keeps clear of the status box, the goal panel and the ask button
    {
      const w = await box('.ch2-widget');
      const hitsOf = [];
      for (const sel of ['#status', '#goal', '#ask', '#photo', '.ch2-check', '.ch2-tab']) if (overlap(w, await box(sel))) hitsOf.push(sel);
      check(!hitsOf.length, `desktop: widget slot ${fmtBox(w)} clear of the status, goal, ask button and left cards ${hitsOf.join(' ')}`);
    }
    // the hint clock: runs in play, stands still while the menu is open
    await until(() => !window.__lw.hints().speaking, null, 'Mira quiet', 60000);
    const c0 = await page.evaluate(() => window.__lw.hints().clock);
    await page.waitForTimeout(3000);
    const c1 = await page.evaluate(() => window.__lw.hints().clock);
    check(c1 > c0, `the hint clock runs in play (${c0.toFixed(2)} -> ${c1.toFixed(2)} s)`);
    await page.keyboard.press('Escape');
    await until(menuShown, null, 'menu (hint clock)');
    const c2 = await page.evaluate(() => window.__lw.hints().clock);
    await page.waitForTimeout(2000);
    const c3 = await page.evaluate(() => window.__lw.hints().clock);
    await page.keyboard.press('Escape');
    await until(menuHidden, null, 'menu closed (hint clock)');
    check(c3 === c2, `the hint clock stands still while the menu is open (${c2.toFixed(2)} -> ${c3.toFixed(2)} s)`);
    // subtitles (with reduced motion a line shows only briefly): log every text #sub shows
    await page.evaluate(() => {
      window.__subLog = [];
      new MutationObserver(() => {
        const t = document.querySelector('#sub').textContent;
        if (t) window.__subLog.push(t);
      }).observe(document.querySelector('#sub'), { childList: true, characterData: true, subtree: true });
    });
    // both presses in one page tick: on a slow machine two real presses can land more than 1.5 s apart
    await page.evaluate(() => {
      for (let i = 0; i < 2; i++) {
        for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { key: 'h', code: 'KeyH', bubbles: true }));
      }
    }); // the second is within 1.5 s: ignored
    await until(() => window.__lw.hints().step >= 1, null, 'step 1 after H');
    check((await page.evaluate(() => window.__lw.hints().step)) === 1, 'a second ask within 1.5 s is ignored');
    await until(() => window.__subLog.some((t) => t.includes('A: step one')), null, 'step 1 said by Mira', 60000);
    await page.waitForTimeout(1700);
    await press('#ask');
    await until(() => window.__lw.hints().step === 2, null, 'step 2 after tapping the ask button');
    // a checklist row: that puzzle owns the widget and is asked about
    await page.waitForTimeout(1700);
    await press('.ch2-check-row[data-k="dev-b"]');
    await until(() => window.__lw.widgetOwner() === 'dev-b', null, 'tapped row owns the widget', 60000);
    check((await page.textContent('#goalT')) === 'Dev goal B', 'the goal panel follows the tapped row');
    // solve A: its row is struck through, C opens
    await page.evaluate(() => window.__lw.devSolve('dev-a'));
    await until(() => document.querySelector('.ch2-check-row[data-k="dev-a"]').classList.contains('done'), null, 'row A done');
    const dec = await page.evaluate(() => getComputedStyle(document.querySelector('.ch2-check-row[data-k="dev-a"] b')).textDecorationLine);
    check(dec.includes('line-through'), 'a solved row is struck through with a cyan dot');
    check((await page.evaluate(() => window.__lw.chapterState().active)).join() === 'dev-b,dev-c', 'solving A opened C (requires)');
    await page.keyboard.press('Escape');
    await until(menuShown, null, 'menu in the dev chapter');
    await press('.ch2-mbtn[data-act="rec"]');
    const rec2 = await page.textContent('.ch2-menu-rec');
    log('  records:', rec2.replace(/\s+/g, ' ').trim());
    check(/ミラと話した回数\s*[3-9]\d*回/.test(rec2) || /ミラと話した回数\s*\d\d+回/.test(rec2), 'きろく counts the asks (3 or more)');
    await page.keyboard.press('Escape');
    await until(menuHidden, null, 'menu closed');
    const doc = await page.evaluate(() => window.__lw.saveDoc());
    check(doc.chapter === 99 && doc.abilities.ask && doc.puzzles['dev-a'].state === 'solved' && doc.puzzles['dev-b'].hintStep >= 1, 'the dev chapter is saved (chapter, abilities, puzzle states, hint steps)');
    // continuing a later chapter: the greeting (first line fixed, then the recap), states and hint steps restored
    await page.evaluate(() => {
      window.__subLog.length = 0;
      window.__lw.devSolve('dev-c');
    });
    await page.evaluate(() => window.__lw.continueSave());
    await until(() => window.__subLog.some((t) => t.includes('Dev recap')), null, 'resume greeting', 60000);
    const greet = await page.evaluate(() => window.__subLog.filter((t, i, a) => a.indexOf(t) === i));
    log('  greeting:', greet.join(' / '));
    check(greet.some((t) => t === '……ボルト？　よかった、つながった。') && greet.findIndex((t) => t.startsWith('……ボルト？')) < greet.findIndex((t) => t.includes('Dev recap')), 'resume greeting: 「……ボルト？　よかった、つながった。」 then the recap');
    check(!greet.some((t) => t.includes('おかえり')), 'the greeting never says 「おかえり」');
    const after = await page.evaluate(() => ({ st: window.__lw.chapterState(), h: window.__lw.hints(), rows: [...document.querySelectorAll('.ch2-check-row.done')].map((r) => r.dataset.k) }));
    check(after.st.current === 99 && after.st.states['dev-a'] === 'solved' && after.st.states['dev-c'] === 'solved' && after.rows.join() === 'dev-a,dev-c', 'puzzle states and the checklist came back');
    // a cinematic: 「長押しで飛ばす」 appears after 3 s on a first viewing; holding Enter for 1 s skips it
    await page.evaluate(() => window.__lw.devSeq());
    check((await page.evaluate(() => window.__lw.devSeqState().phase)) === 'cine', 'a running sequence is a cinematic (phase cine)');
    check(!(await box('.ch2-skip')).shown, 'no skip button in the first 3 s of a first viewing');
    await until(() => document.querySelector('#ask').hidden, null, 'ask button hidden in the cinematic', 30000);
    check(true, '「？ ミラに聞く」 hides during a cinematic');
    await until(() => !document.querySelector('.ch2-skip').hidden, null, 'skip button after 3 s', 60000);
    const skipBox = await box('.ch2-skip'), goalBox = await box('#goal');
    check(skipBox.shown && skipBox.h >= 44 && (!goalBox.shown || skipBox.y >= goalBox.b), `skip button ${fmtBox(skipBox)} under the goal panel ${fmtBox(goalBox)}`);
    await page.keyboard.down('Enter');
    await until(() => window.__lw.devSeqState().result === 'skipped', null, 'skipped by holding Enter', 60000).finally(() => page.keyboard.up('Enter'));
    const sq = await page.evaluate(() => window.__lw.devSeqState());
    check(sq.seen && sq.id === null && sq.phase === 'play', 'after the skip: seen, no sequence running, back to play');

    // a cinematic with a playable shot (R-5): shots hold the hint clock and hide the ask button; the playable shot
    // runs the clock and shows the ask button and the widget
    await page.evaluate(() => window.__lw.devSeqPlay());
    await until(() => window.__lw.devSeqState().phase === 'cine' && document.querySelector('#ask').hidden, null, 'playable cinematic: first shot', 30000);
    await until(() => !window.__lw.hints().speaking, null, 'Mira quiet (cinematic)', 60000);
    const k0 = await page.evaluate(() => window.__lw.hints());
    await page.waitForTimeout(2500);
    const k1 = await page.evaluate(() => window.__lw.hints());
    check(k1.clock === k0.clock && !k1.askShown, `a cinematic's shot: hint clock still (${k0.clock.toFixed(2)} -> ${k1.clock.toFixed(2)}), ask button hidden`);
    await page.evaluate(() => window.__lw.devPlay({ go: true }));
    await until(() => window.__lw.devPlay().playing && !document.querySelector('#ask').hidden, null, 'the playable shot shows the ask button', 30000);
    check((await page.textContent('#goalT')) === 'Dev playable shot', 'the playable shot\'s goal shows in the goal panel');
    check(!(await page.evaluate(() => document.querySelector('.ch2-widget').hidden)), 'the widget shows in the playable shot');
    await until(() => !window.__lw.hints().speaking, null, 'Mira quiet (playable shot)', 60000);
    const k2 = await page.evaluate(() => window.__lw.hints().clock);
    await page.waitForTimeout(3000);
    const k3 = await page.evaluate(() => window.__lw.hints().clock);
    check(k3 > k2, `the playable shot runs the hint clock (${k2.toFixed(2)} -> ${k3.toFixed(2)} s)`);
    const tq0 = await page.evaluate(() => window.__lw.hints().talks);
    await page.waitForTimeout(1600);
    await page.keyboard.press('h');
    await until((t) => window.__lw.hints().talks > t, tq0, 'H asks in the playable shot');
    check(true, 'H asks Mira in the playable shot');
    await page.evaluate(() => window.__lw.devPlay({ done: true }));
    await until(() => !window.__lw.devPlay().playing && document.querySelector('#ask').hidden, null, 'after the playable shot the ask button hides again', 30000);
    check(true, 'after the playable shot: back to a cinematic shot, ask button hidden');
    await page.evaluate(() => window.__lw.skip());
    await until(() => window.__lw.devSeqState().id === null, null, 'playable cinematic ended', 30000);

    // a cinematic that may not be skipped on a first viewing, closed mid-way, may be skipped after 3 s next time
    await page.evaluate(() => window.__lw.devSeqReplay());
    await page.waitForTimeout(4000);
    check(!(await page.evaluate(() => window.__lw.devSeqState().canSkip)) && !(await box('.ch2-skip')).shown, 'first viewing (no skipFirst): no skip after 3 s');
    const sdoc = await page.evaluate(() => window.__lw.saveDoc());
    check(sdoc.ext && Array.isArray(sdoc.ext.seqStarted) && sdoc.ext.seqStarted.includes('dev-replay') && !sdoc.seen.includes('dev-replay'), 'the save knows the cinematic was started but not seen');
    await page.reload({ waitUntil: 'load', timeout: SLOW });
    await until(() => window.__lw && window.__lw.frames > 1, null, 'game after closing mid-way');
    await page.evaluate(() => window.__lw.devChapter(false));
    await press('#continue');
    await until(() => window.__lw.chapterState().current === 99 && window.__lw.S().phase === 'play', null, 'resumed the stand-in chapter', 60000);
    await page.evaluate(() => {
      window.__subLog = [];
      new MutationObserver(() => {
        const t = document.querySelector('#sub').textContent;
        if (t) window.__subLog.push(t);
      }).observe(document.querySelector('#sub'), { childList: true, characterData: true, subtree: true });
    });
    await page.evaluate(() => window.__lw.devSeqReplay());
    check(!(await page.evaluate(() => window.__lw.devSeqState().canSkip)), 'second viewing: not skippable in its first 3 s');
    await until(() => window.__lw.devSeqState().canSkip && !document.querySelector('.ch2-skip').hidden, null, 'second viewing: skippable after 3 s', 60000);
    check(true, 'a cinematic closed mid-way may be skipped after 3 s on its second viewing');
    await page.keyboard.down('Enter');
    await until(() => window.__lw.devSeqState().id === null, null, 'replay skipped by holding Enter', 60000).finally(() => page.keyboard.up('Enter'));

    // chapter 2: a line stays its typing time + linger with reduced motion
    await watchSubTimes(page);
    await until(() => !window.__lw.hints().speaking, null, 'Mira quiet (linger)', 60000);
    await page.waitForTimeout(1600);
    await page.keyboard.press('h');
    await until(() => window.__subT.some(([, t]) => t.includes('B:')), null, 'a chapter-2 hint line', 60000);
    const bLine = await page.evaluate(() => window.__subT.find(([, t]) => t.includes('B:'))[1]);
    await until((p) => window.__subT.some(([, t], k, L) => k > L.findIndex(([, x]) => x === p) && t !== p), bLine, 'the chapter-2 line clears', 60000);
    const ch2Ms = await shownFor(page, bLine);
    log(`  chapter 2, reduced motion: 「${bLine}」 stayed ${ch2Ms.toFixed(0)} ms`);
    check(ch2Ms >= 1500, `chapter 2, reduced motion: a subtitle stays readable (${ch2Ms.toFixed(0)} ms >= 1500)`);

    // by the rocket the action button reads 「ミラの声」 and asks Mira
    await page.evaluate(() => window.__lw.teleport(0, 4.6));
    await until(() => !document.querySelector('#prompt').hidden && document.querySelector('#promptT').textContent.includes('ミラの声を聞く'), null, 'ミラの声 prompt by the rocket', 30000);
    check((await page.textContent('#tAct')) === 'ミラの声', 'by the rocket the action button reads 「ミラの声」');
    const tk0 = await page.evaluate(() => window.__lw.hints().talks);
    await page.waitForTimeout(1600);
    await page.keyboard.press('e');
    await until((t) => window.__lw.hints().talks > t, tk0, 'E by the rocket asks Mira', 30000);
    check(true, 'E (the action button) by the rocket asks Mira');
    await page.evaluate(() => window.__lw.teleport(30, 30));

    // nothing left with a hint ladder: the ask button hides, unless the chapter gives a fallback answer
    await page.evaluate(() => window.__lw.devSolve('dev-b'));
    await until(() => document.querySelector('#ask').hidden, null, 'ask button hides with nothing to ask about', 30000);
    check((await page.evaluate(() => window.__lw.hints().target)) === null, 'no active puzzle with a ladder: the ask button hides');
    await page.evaluate(() => window.__lw.devChapterHint(true));
    await until(() => !document.querySelector('#ask').hidden, null, 'ask button with a chapter fallback', 30000);
    await page.evaluate(() => (window.__subLog.length = 0));
    await page.waitForTimeout(1600);
    await press('#ask');
    await until(() => window.__subLog.some((t) => t.includes('Dev chapter answer')), null, 'the chapter fallback answers', 60000);
    check(true, 'between puzzles 「？ ミラに聞く」 gives the chapter\'s answer');
    await page.evaluate(() => window.__lw.devChapterHint(false));

    // 10 test 12: a save made in the air resumes at the nearest remembered safe spot (the 'bolt' section and the
    // resume path, not only restoreSpot())
    await until(() => window.__lw.safeSpots().length > 0, null, 'a safe spot remembered', 120000);
    const air = await page.evaluate(() => {
      const sp = window.__lw.safeSpots(), last = sp[sp.length - 1];
      window.__lw.teleport(last.x + 25, last.z);
      window.__lw.hop(); // in the air: not a place to resume
      const at = window.__lw.bolt(), doc = window.__lw.saveDoc();
      let best = null, bd = Infinity;
      for (const p of sp) {
        const d = Math.hypot(p.x - at.x, p.z - at.z);
        if (d < bd) [best, bd] = [p, d];
      }
      window.__lw.continueSave();
      return { at, saved: doc.bolt, best, now: window.__lw.bolt() };
    });
    log(`  in the air at x${air.at.x.toFixed(1)} z${air.at.z.toFixed(1)}: saved x${air.saved.x.toFixed(1)} z${air.saved.z.toFixed(1)}, resumed x${air.now.x.toFixed(1)} z${air.now.z.toFixed(1)}`);
    check(Math.hypot(air.saved.x - air.best.x, air.saved.z - air.best.z) < 0.01, 'a save made in the air keeps the nearest remembered safe spot');
    check(Math.hypot(air.now.x - air.best.x, air.now.z - air.best.z) < 0.01, 'continuing puts Bolt on that safe spot');
    await P.shot('desktop-dev');
    await P.ctx.close();
  }

  /* ---------- phones (touch) ---------- */
  for (const vp of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
    log(`phone ${vp.width}x${vp.height}`);
    const P = await open(vp, true);
    const { page, until, press, box } = P;
    await P.start();
    const joy = await box('#joy'), btns = await box('.tbtns');
    log(`  joystick ${fmtBox(joy)}, buttons ${fmtBox(btns)}`);
    check(joy.shown && btns.shown, 'joystick and buttons shown');
    const clear = async (sel, what) => {
      const b = await box(sel);
      const ok = !overlap(b, joy) && !overlap(b, btns);
      check(ok, `${what} ${fmtBox(b)} clear of the joystick and buttons`);
      return b;
    };
    // chapter 1: the status tap opens the menu
    check(!(await box('#ask')).shown, 'chapter 1: no ask button');
    await press('#status');
    await until(menuShown, null, 'menu after tapping the status');
    await clear('.ch2-menu-panel', 'menu panel');
    await P.shot(`${vp.width}-menu`);
    await press('.ch2-menu-close');
    await until(menuHidden, null, 'menu closed');

    await page.evaluate(() => window.__lw.devChapter());
    await until(() => !document.querySelector('#ask').hidden, null, 'ask button', 60000);
    await until(() => window.__lw.widgetOwner() === 'dev-a' && !document.querySelector('.ch2-widget').hidden, null, 'widget shown', 60000);
    const ask = await clear('#ask', 'ask button');
    check(ask.h >= 44, `ask button is ${ask.h.toFixed(0)} px high (>= 44)`);
    const wb = await clear('.ch2-widget', 'widget slot');
    {
      const hitsOf = [];
      for (const sel of ['#status', '#goal', '#ask', '#photo', '.ch2-check', '.ch2-tab']) if (overlap(wb, await box(sel))) hitsOf.push(sel);
      check(wb.w >= 200 && !hitsOf.length, `widget slot ${fmtBox(wb)} (${wb.w.toFixed(0)} px wide) clear of the status, goal, ask button and left cards ${hitsOf.join(' ')}`);
    }
    const rowsH = await page.$$eval('.ch2-check-row', (r) => r.map((x) => x.getBoundingClientRect().height));
    log(`  checklist rows ${rowsH.map((h) => h.toFixed(0)).join(', ')} px`);
    check(rowsH.length === 3 && rowsH.every((h) => h >= 36), `checklist rows are tall tap targets (${rowsH.map((h) => h.toFixed(0)).join(', ')} px; 44 or as tall as fits)`);
    // short screen: one of photo / checklist, plus the tab
    const st = await page.evaluate(() => ({
      list: !document.querySelector('.ch2-check').hidden,
      photo: !document.querySelector('#photo').hidden,
      tab: document.querySelector('.ch2-tab').hidden ? null : document.querySelector('.ch2-tab').textContent,
    }));
    log('  left cards:', JSON.stringify(st));
    check(st.list && !st.photo && st.tab === '写真', 'owner A: the checklist shows, the photo is the 「写真」 tab');
    await clear('.ch2-check', 'checklist');
    check(!(await page.evaluate(() => document.querySelector('.ch2-check').classList.contains('ch2-folded'))), 'three rows fit above the joystick (not folded)');
    const tab = await clear('.ch2-tab', 'tab');
    check(tab.h >= 44, `tab is ${tab.h.toFixed(0)} px high (>= 44)`);
    await P.shot(`${vp.width}-list`);
    await press('.ch2-tab');
    await until(() => !document.querySelector('#photo').hidden && document.querySelector('.ch2-check').hidden, null, 'photo after the tab');
    check((await page.textContent('.ch2-tab')) === 'やること', 'the tab now reads 「やること」');
    await clear('#photo', 'photo card');
    await clear('.ch2-tab', 'tab (photo shown)');
    await P.shot(`${vp.width}-photo`);
    await press('.ch2-tab');
    await until(() => document.querySelector('#photo').hidden && !document.querySelector('.ch2-check').hidden, null, 'list again');
    // the menu in chapter 2
    await press('#status');
    await until(menuShown, null, 'menu in the dev chapter');
    await clear('.ch2-menu-panel', 'menu panel (chapter 2)');
    await press('.ch2-seg[data-k="hint"] button[data-v="off"]');
    await until(() => window.__lw.hintSpeed() === 'off', null, 'hint speed off');
    await press('.ch2-menu-close');
    await until(menuHidden, null, 'menu closed');
    await press('#ask');
    await until(() => window.__lw.hints().step === 1, null, 'asking works with hints off');
    // by the rocket the action button reads 「ミラの声」
    await page.evaluate(() => window.__lw.teleport(0, 4.6));
    await until(() => document.querySelector('#tAct').textContent === 'ミラの声', null, 'ミラの声 on the action button', 30000);
    check(true, 'phone: by the rocket the action button reads 「ミラの声」');
    await P.ctx.close();
  }
} catch (e) {
  fails.push(String(e.message || e));
  log('ERROR', e.message || e);
}
await browser.close();
if (errors.length) fails.push('page error: ' + errors[0]);
if (fails.length) {
  console.log(`FAIL: ${fails.length} check(s) failed:\n  - ` + fails.join('\n  - '));
  process.exit(1);
}
console.log('PASS: chapter 2 framework UI');
