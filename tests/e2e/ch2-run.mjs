// Chapter 2 as one run (docs/design/ch2-run.md, section 5), played with two thumbs on a phone's screen, on a clock that is moved on by hand (clock.mjs).
//   whole    from 「つづきから」 of a finished chapter 1 to 「つづく」 without a break: the stations in their order, every line of the script 2-1 to 2-5 letter for letter
//            and no other, his iron and tools as they were, the crater built on the way in small steps, no long black
//   first, way, light   the same in three pieces, which can run side by side: rest to the crack; the south; the crater to the last card
//   reload, reload2, reload3   the page closed soon after the beginning, in the middle and near the end of the stations by the ship and at both seams of the crater
//   leave    whatever is only watched is left with the word, one after the other: the run goes on, and nothing is missing at the next station
//   less     somebody who has asked for less movement: the same way from his sleep to the crack
//   anew     「オープニングから遊ぶ」 in the middle of a station: a new game, and nothing of the evening in it
//   cost     twelve views: 300 000 triangles and 120 calls at most, and none of them white
//   LW_URL=http://localhost:4173/ node tests/e2e/ch2-run.mjs [part ...]
// LW_FILM=folder: a picture every LW_EVERY (3) seconds of play, LW_WHEN=82-95: only between these seconds. LW_SAVE=file: a save to begin `whole` and `first` with (the text of lw-save-v2).
import fs from 'node:fs';
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL_ = process.env.LW_URL || 'http://localhost:4173/', film = process.env.LW_FILM, EVERY = Number(process.env.LW_EVERY || 3), [FROM, TO] = (process.env.LW_WHEN || '0-1e9').split('-').map(Number), names = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const flat = (s) => s.replace(/\s/g, '');

/* ---------- the script, 2-1 to 2-5 ---------- */
const SAID = {
  rest: ['……あら。燃料が、3%しかないわ。', 'あなたの電池も、もう空っぽね。少し、休んで。', '眠ってるあいだに、あなたの記録、見せてもらってもいい？'],
  yui: ['……いた。', '……あ。目、あいた。', '見える？ わたしの手。', 'ボ、ル、ト。……はじめまして。わたしは、ユイ。', 'これはね、となりの船が——ザザ……', 'この村で生まれた子は、6人。……だから、あなたは、7番目の子。', 'この音ね、月から届くの。……だれか、いるのかな。', 'これは、わたしのお守り。困ったら、たたいてごらん。……だいたい、直るから。', '暗いところは、こわい？', 'これで、暗くても、ちゃんと帰ってこられる。', '……おやすみ、ボルト。', '次に目がさめたときも、ちゃんと、だれかいるからね。'],
  prints: ['おはよう、ボルト。……あ。あなたの見てるもの、わたしにも見える。', '……あの山へは、まだ行ってないわよね。'],
  crack: ['船の下のほうが、なんだか寒いの。……見てくれる？', '……ふさがった。これで、また、ためられるね。'],
  south: ['あなたの記録、どこも、こわれてなかったわ。', '……でも、場所の分からない写真が、1枚だけ。', '『となりの船』って、わたしのことね。……わたし、何をあげたのかしら。', '水があれば、燃料は作れるの。……氷があるのは、南。', '行ってみましょうか。……何を引きずったあとなのか、わたしも知りたい。', '届いた。', '……帰りだけ、歩幅が、こんなに小さい。', 'わたしは、暗いの平気よ。'],
  dark: ['……霜。何十億年も、ここで光を待ってたのかな。', '……あなた？', 'ふふ。そんな顔、してたのね。', '……その手の、あと。', '……ひとりで、ここまで。', '……ぜんぶ、ともった。', 'ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。'],
};
/* ---------- the saves ---------- */
const solved = (data) => ({ state: 'solved', flags: {}, hintStep: 0, hintClock: 0, time: 60, ...(data ? { data } : {}) });
const CH1 = { p: 4, phase: 'play', opened: true, matched: true, found: true, carry: false, done: true, hints: 0, times: [80, 90, 100, 110], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: true, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: 0, y: 0, z: 5 }, el: 400, tau: 0.54, rw: false, lined: 2 };
const HAD = { iron: { v: 1, back: 100, ship: 100, given: 2400, dug: 2600, scoops: 30, pours: 9, hits: 3, shorts: 0, old: 0, id: 'abc', toolAt: 12 }, tools: { v: 1, up: true, visits: 5, lv: { basket: 4, width: 2 } } };
const DONE = { v: 2, chapter: 1, tau: 0.54, fuel: 0, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: HAD, puzzles: {}, ch1: CH1 };
const RELAY = { mast: true, line: 5, tries: 0, kinds: [], best: 3, jumped: false, relay: { x: 17, z: 109, yaw: 0 } };
const BEHIND = { south: { 'c2-crack': solved({ closed: true }) } };
BEHIND.dark = { ...BEHIND.south, 'c2-relay': solved(RELAY), 'c2-trail': solved({ spot: 'rim', far: 200, small: true }) };
const at2 = (at, more = {}) => ({ ...DONE, chapter: 2, tau: at === 'rest' ? 0.54 : 0.73, fuel: 3, seen: [...DONE.seen, ...(at === 'rest' ? [] : ['c2-yui'])], bolt: at === 'dark' ? { x: -20.5, z: 238.5, face: 0 } : { x: 1.5, z: 12, face: 0 }, puzzles: BEHIND[at] ?? {}, ext: { ...HAD, ch2: { at, clean: true, hand: false, missed: false } }, ...more });
const finished = () => (process.env.LW_SAVE ? JSON.parse(fs.readFileSync(process.env.LW_SAVE, 'utf8')) : DONE);

/* ---------- a page, a clock, two thumbs ---------- */
async function part(name, play, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, reducedMotion: o.less ? 'reduce' : 'no-preference' }), errors = [], t0 = Date.now();
  await ctx.addInitScript(heldClock);
  let page, cdp, secs = 0, finger = null, now = null, pics = 0, next = 0, saying = '';
  const heard = [], stations = [], black = { t: 0, most: 0, at: '' };
  const k = {
    get s() { return now; }, get secs() { return secs; }, heard, stations, black, page: () => page,
    ok(yes, what) { if (!yes) throw new Error(`not so: ${what} ${JSON.stringify(now)}`); console.log(`  ${name.padEnd(6)} ${secs.toFixed(0).padStart(4)} s  ${what}`); },
    async open(save, q = '') {
      await page?.close();
      page = await ctx.newPage();
      page.setDefaultTimeout(240000);
      cdp = await ctx.newCDPSession(page);
      finger = null;
      page.on('pageerror', (e) => errors.push(e.stack || e.message));
      page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));
      if (save) {
        await page.route('**/empty-page', (r) => r.fulfill({ contentType: 'text/html', body: '' }));
        await page.goto(URL_ + 'empty-page');
        await page.evaluate((s) => localStorage.setItem('lw-save-v2', s), JSON.stringify(save));
      }
      await page.goto(URL_ + '?tier=phone' + q, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__lw?.frames > 1, null, { polling: 50 });
      await page.evaluate(() => { window.__film.hold(); window.__film.timers = true; window.__film.blind = true; document.querySelector('#continue').click(); });
      await k.step(1);
    },
    /** The page is closed and opened again. */
    async again() { await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await k.open(null); },
    /** n steps of 1/20 s, all worked out, none drawn. */
    async step(n = 1) {
      for (let left = n; left > 0; ) {
        const m = film ? Math.min(left, Math.max(1, Math.ceil((next - secs) * 20))) : left;
        left -= m;
        secs += m / 20;
        const r = await page.evaluate(async (n) => {
          const L = window.__lw, q = (s) => document.querySelector(s), subs = [], ats = [], dark = [];
          for (let i = 0; i < n; i++) {
            window.__film.blind = true;
            window.__film.step(50);
            for (let j = 0; j < 14; j++) await 0;
            if (i % 5 === 4) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
            const c = L.ch2();
            subs.push(q('#sub').textContent);
            if (c.on !== ats.at(-1)) ats.push(c.on);
            dark.push(c.veil > 0.99 && !q('.mv-word.on')?.textContent ? c.on + ' ' + (L.movie().id ?? '') : '');
          }
          return { s: { ...L.ch2(), S: L.S().phase, movie: L.movie().id, act: q('#tAct').textContent, eye: q('#tEye').textContent, goal: q('#goalT').textContent, word: q('.mv-word.on')?.textContent ?? '', watch: q('#stage').classList.contains('watch'), end: !q('#end').hidden || !!q('.card.calm:not([hidden])')?.getClientRects().length, near: !q('#ask').hidden }, subs, ats, dark };
        }, m);
        now = r.s;
        for (const x of r.subs) if (x !== saying) { if (saying && !x.startsWith(saying)) heard.push(saying); saying = x; }
        for (const a of r.ats) if (a && a !== stations.at(-1)) stations.push(a);
        for (const d of r.dark) { black.t = d ? black.t + 0.05 : 0; if (black.t > black.most) ((black.most = black.t), (black.at = d)); }
        if (film && secs >= next) { if (secs >= FROM && secs <= TO) await k.shot(); next = secs + EVERY; }
      }
      return now;
    },
    async shot(what = '') {
      if (!film) return;
      fs.mkdirSync(film, { recursive: true });
      await page.evaluate(() => { const g = document.querySelector('#gl'), c = document.createElement('canvas'); c.id = 'copy'; c.width = g.width; c.height = g.height; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; window.__film.blind = false; window.__film.step(50); c.getContext('2d').drawImage(g, 0, 0); c.style.filter = g.style.filter; g.after(c); window.__film.blind = true; });
      await page.screenshot({ path: `${film}/${name}-${String(++pics).padStart(3, '0')}-${String(Math.round(secs)).padStart(4, '0')}s-${now?.on ?? ''}${what && '-' + what}.jpg`, type: 'jpeg', quality: 82, timeout: 120000 });
      await page.evaluate(() => document.querySelector('#copy').remove());
    },
    async until(f, what, most = 30, n = 2) {
      for (let i = 0; i < (most * 20) / n; i++) {
        const s = await k.step(n);
        if (f(s)) return s;
        if (s.on === 'yui' && s.workshop !== 'ready') await new Promise((r) => setTimeout(r, 60)); // files come in real time
      }
      throw new Error(`waited too long: ${what} ${JSON.stringify(now)}`);
    },
    // ---- his thumbs
    middle: (id) => page.evaluate((id) => { const r = document.querySelector(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, id),
    async stick(x, y) {
      if (!x && !y) {
        if (finger) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        finger = null;
        return;
      }
      const m = await k.middle('#joy');
      if (!finger) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...m, id: 1 }] });
      finger = { x: m.x + x * 46, y: m.y - y * 46, id: 1 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [finger] });
    },
    async tap(id, at = null) { await k.stick(0, 0); const p = at ?? (await k.middle(id)); await page.touchscreen.tap(p.x, p.y); return k.step(2); },
    jump: () => page.evaluate(() => document.querySelector('#tJump').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))),
    look: (yaw) => page.evaluate((y) => window.__lw.cam({ yaw: y }), yaw),
    /** He goes there: the view turns to it, the stick is pushed ahead. False: `stop` ended it. */
    async go(x, z, near = 0.8, stop = null) {
      let best = 1e9, stuck = 0;
      await k.stick(0, 1);
      for (;;) {
        const d = Math.hypot(x - now.bolt[0], z - now.bolt[2]);
        if (d < near) break;
        if (stop?.(now)) { await k.stick(0, 0); return false; }
        if (d < best - 0.05) ((best = d), (stuck = 0));
        else if (++stuck === 12 || stuck === 36) await k.jump(); // something is in his way: he jumps, as anybody would
        else if (stuck > 70) { await k.stick(0, 0); throw new Error(`does not get to ${x}, ${z} ${JSON.stringify(now)}`); }
        await k.look(Math.atan2(now.bolt[0] - x, now.bolt[2] - z));
        await k.step(2);
      }
      await k.stick(0, 0);
      await k.step(2);
      return true;
    },
    async along(pts, stop) { for (const [x, z] of pts) if (!(await k.go(x, z, 1, stop))) return false; return true; },
    ways: (row) => page.evaluate((r) => window.__lw.southWay(r), row),
    /** Leaves what is only watched: a touch, then the word. */
    async leave() { await k.tap('', { x: 300, y: 200 }); await k.step(12); await k.tap('#leave'); await k.step(4); },
    /** What he has: iron, tools, plates. */
    has: () => page.evaluate(() => { const g = window.__lw.gather(); return JSON.stringify({ back: g.back, ship: g.ship, given: g.given, cap: g.cap }); }),
    script(...of) {
      const want = of.flatMap((x) => SAID[x]).map(flat), is = [...heard, ...(saying ? [saying] : [])].map(flat), all = is.join('').replace(/^……ボルト？よかった、つながった。/, ''); // what she says to whoever opens a save
      if (all !== want.join('')) { let i = 0; while (all.startsWith(want.slice(0, i + 1).join(''))) i++; throw new Error(`the script, line ${i}: «${want[i]}» but she said ${is.join(' | ')}`); }
      k.ok(true, `the script, ${want.length} lines, letter for letter, and no other`);
    },
  };
  let bad = null;
  try { await play(k); if (errors.length) throw new Error('errors on the page'); } catch (e) { bad = `${e.message} ${errors.join(' | ')}`; await k.shot('fail').catch(() => {}); }
  await ctx.close();
  console.log(`${bad ? 'FAIL' : 'ok'} ${name}: ${secs.toFixed(0)} s of play in ${((Date.now() - t0) / 1000).toFixed(0)} s${bad ? ': ' + bad : ''}`);
  if (bad) process.exitCode = 1;
}

/* ---------- the way, station by station ---------- */
const walks = (s) => s.phase === 'play' && !s.watch;
async function sleep(k) {
  await k.until((s) => s.on === 'rest', '`rest` begins', 5);
  await k.until((s) => s.on === 'yui', 'he sleeps', 30);
  await k.until((s) => s.movie === 'c2-yui', 'the movie comes', 12, 1);
  k.ok(true, 'he sleeps, and the movie of the workshop begins');
  await k.until((s) => s.on === 'prints', 'its end', 130, 10);
}
async function wake(k) {
  await k.until((s) => s.word.includes('タップ'), 'the words in the dark', 6);
  await k.step(16);
  await k.tap('', { x: 420, y: 200 });
  await k.until(walks, 'he stands', 9);
  k.ok(true, 'a touch opens his eyes');
  for (let i = 0; i < 60 && k.s.on === 'prints' && walks(k.s); i++) { await k.stick(0, 1); await k.look(0); await k.step(6); }
  await k.stick(0, 0);
  k.ok(!walks(k.s) || k.s.on === 'crack', `he looks back, at z ${k.s.bolt[2].toFixed(0)}`);
  await k.until((s) => s.on === 'crack' && walks(s), 'to the crack', 20);
}
async function mend(k) {
  await k.along([[5, 18], [8, 8]]);
  // a jump over something in his way may land him beyond it: he comes again
  for (let i = 0; i < 4 && k.s.act !== '直す'; i++) (await k.go(4.0 - i * 0.2, -0.2, 0.3, (s) => s.act === '直す'), await k.step(10));
  await k.until((s) => s.act === '直す', 'the word', 3);
  k.ok(k.s.puzzles['c2-crack'] === 'active', 'he finds the crack');
  await k.tap('#tAct');
  await k.until((s) => s.on === 'south', 'it is closed', 25);
  k.ok(k.s.puzzles['c2-crack'] === 'solved', 'the plate sits');
}
async function relay(k) {
  await k.until((s) => walks(s) && s.act === '立ててみる', 'the mast on his back', 10);
  await k.along([[-14, 60], [-12, 100]]);
  await k.go(6, 112, 1.5);
  await k.go(18, 109);
  k.ok(k.s.act === '立てる', 'on the hill the button says 立てる');
  await k.tap('#tAct');
  await k.until((s) => s.puzzles['c2-relay'] === 'solved' && walks(s), 'the relay stands', 50);
  k.ok(true, 'the relay stands');
}
async function trail(k) {
  const [plain, first, second] = await k.ways('out');
  await k.along([...plain.filter((p, i) => p[1] > 114 && i % 2 === 0), ...first.filter((p, i) => i % 2 === 0 && p[1] > 131 && p[1] < 189)]);
  await k.look(Math.atan2(k.s.bolt[0] - second[1][0], k.s.bolt[2] - second[1][1]));
  await k.stick(0, 1);
  await k.step(8);
  await k.jump();
  await k.step(50);
  await k.stick(0, 0);
  k.ok(k.s.bolt[2] > 200.5, 'over the trench');
  await k.go(-26, 217, 1);
  await k.go(-23.5, 231, 1);
  await k.step(70);
  await k.go(-20.5, 238.3, 0.4, (s) => s.watch);
  await k.until((s) => s.on === 'dark', 'the last look back', 25);
  k.ok(k.s.puzzles['c2-trail'] === 'solved', 'from the rim the crater is next');
}
/* the crater: which way the light has to go this script knows, as a player who has found it (dark-floor.mjs tries the wrong ways) */
const RAD = Math.PI / 180, A = { u: 12, v: 46 }, B = { u: -6, v: 6 }, M = { u: 4, v: -4 }, FLOWER = { u: 3, v: -35 }, OLD = { u: -19.5, v: -4.5 }, G = { u: -34, v: -2 };
const azOf = (a, b) => (Math.atan2(b.u - a.u, b.v - a.v) / RAD + 360) % 360, apart = (a, b) => ((a - b + 540) % 360) - 180;
async function crater(k) {
  const v = () => k.page().evaluate(() => window.__lw.visit());
  const go = (u, w, near = 0.7, stop = null) => k.go(-31 + u, 285.2 - w, near, stop);
  const until = async (f, what, most, n = 2) => { for (let i = 0; i < (most * 20) / n; i++) { await k.step(n); const s = await v(); if (f(s)) return s; } throw new Error(`waited too long: ${what} ${JSON.stringify(await v())}`); };
  const face = async (az) => { await k.look(-az * RAD); await k.stick(0, 1); await k.step(1); await k.stick(0, 0); await k.step(3); };
  const turn = async (to, off = 1.4) => {
    let was = 0;
    for (let i = 0; i < 1500; i++) {
      const s = await v(), d = apart(to, s.light[s.hand].az);
      if (Math.abs(d) < off) break;
      if (Math.sign(d) !== was) await k.stick((was = Math.sign(d)), 0);
      await k.step(1);
    }
    await k.stick(0, 0);
    await k.step(24);
    return v();
  };
  await k.until(walks, 'the first picture', 8);
  // the mirror on the rim, until the great one answers
  await go(A.u - 0.6, A.v + 1.4, 0.4);
  await k.tap('#tAct');
  await k.step(20);
  let s = await v();
  k.ok(s.hand === 'A', 'his hands on the mirror of the rim');
  await k.stick(Math.sign(apart(azOf(A, B), s.light.A.az)), 0);
  s = await until((s) => s.on.includes('B'), 'the great mirror answers', 6, 1);
  await k.stick(0, 0);
  await k.step(24);
  await k.tap('#tAct');
  await k.step(16);
  await go(8, 46.2, 0.5);
  await go(1.6, 27, 1.5, () => k.s.bolt[1] < -20);
  s = await until((s) => !s.down && s.him.h < 1, 'the floor', 14);
  k.ok(true, 'down through the dust');
  await k.step(60);
  // the great mirror: into the snow, then into the ice
  await go(-6.5, 7.6, 0.4);
  await k.tap('#tAct');
  await k.step(20);
  await turn(azOf(B, OLD));
  await until((s) => s.free === 1, 'the snow is gone', 15);
  s = await turn(azOf(B, M));
  k.ok(s.on.includes('M'), 'the light goes into the ice');
  await k.tap('#tAct');
  await k.step(16);
  // the old mirror: his face, his hand
  await go(-12, -1.2, 1);
  await go(OLD.u + 1.7, OLD.v + 1.3, 0.35, () => !walks(k.s));
  await until((s) => s.busy, 'his face', 6);
  await until((s) => !s.busy && s.phase === 'play', 'seen', 16);
  await face(azOf((await v()).him, OLD));
  await k.tap('#tEye');
  s = await until((s) => s.carried === 'c' && !s.busy, 'on his back', 18);
  k.ok(k.s.kept.hand, 'his hand fits, and the mirror is on his back');
  await k.step(80);
  // down the ice, and one blade after the other
  await go(-26, 0.5);
  await go(-31, -3.8, 1);
  await go(-34.4, -5.2);
  await go(-21.5, -27, 2);
  await go(-14, -27, 1.5);
  await go(-3, -24.4, 1.2);
  await go(3.4, -21.9, 0.4);
  await face(190);
  await k.tap('#tAct');
  await k.step(60);
  s = await v();
  k.ok(s.hand === 'C' && s.on.includes('C'), 'the small mirror stands in the light');
  s = await turn(azOf(s.light.C, FLOWER));
  k.ok(Object.keys(s.blades).length === 1, 'one blade is awake');
  await k.tap('#tAct');
  await k.step(30);
  // up by the cleft, for the old lamp
  await go(9, -23, 1);
  await go(16, -25, 1);
  await go(31, -27, 1.5);
  await go(38, -16, 1.5);
  await go(33, -4, 1.2);
  await k.along([[24, 4], [8, 4], [-14, 4], [-28, 2]].map(([u, w]) => [-31 + u, 285.2 - w]));
  await go(G.u + 1.5, G.v + 0.4, 0.4);
  await face(azOf((await v()).him, G));
  await k.tap('#tEye');
  await k.step(12);
  s = await v();
  k.ok(s.carried === 'g', 'the old lamp on his back');
  await go(-34.4, -4.6);
  await go(-21.5, -27, 2);
  await until((s) => !s.down, 'the bowl', 12);
  await go(-10, -24, 1.2);
  await go(-2, -26, 1);
  await go(FLOWER.u, FLOWER.v + 1, 0.4, () => !walks(k.s));
  s = await until((s) => s.all && s.busy, 'all of it, at once', 6);
  k.ok(Object.keys(s.blades).length === 7, 'light stands in all seven');
  await until((s) => s.wish === 1, 'it waits for his hand', 25);
  await k.step(8);
  await k.tap('#tAct');
}
async function card(k) {
  await k.until((s) => s.on === 'end' && s.S === 'end', 'the last card', 45);
  await k.step(40);
  const c = await k.page().evaluate(() => [...document.querySelectorAll('.card.calm')].filter((e) => e.getClientRects().length).map((e) => e.textContent).join());
  await k.shot('card');
  k.ok(c.includes('つづく') && k.s.puzzles['c2-light'] === 'solved', '「つづく」');
}
const beyond = (k) => k.ok(k.black.most < 5.5, `the longest black without a word: ${k.black.most.toFixed(1)} s (${k.black.at.trim()})`);

/** Closed and opened again: the same station goes on. */
const again = (k) => async (at, what, more = () => true) => { await k.again(); await k.until((s) => (s.on === at && s.veil < 1) || s.word, `${what}: goes on`, 14); k.ok(k.s.on === at && more(k.s), `closed ${what}: ${at} goes on`); };
const PARTS = {
  async whole(k) {
    await k.open(finished());
    const had = await k.has();
    await sleep(k); await wake(k); await mend(k); await relay(k);
    const c = k.s.crater;
    await trail(k);
    k.ok(k.s.crater.over, `the crater stands when he comes (${c.steps} steps of ${k.s.crater.steps} before the valley)`);
    await crater(k); await card(k);
    k.ok(k.stations.join() === 'rest,yui,prints,crack,south,dark,end', 'the stations in their order');
    await k.page().evaluate(() => [...document.querySelectorAll('.card.calm .btn')].find((b) => b.textContent === 'このまま歩く').click());
    await k.step(20);
    const p = k.s.bolt;
    await k.stick(0, 1);
    await k.step(20);
    await k.stick(0, 0);
    const lit = () => k.page().evaluate(() => window.__lw.visit().all);
    k.ok(!k.s.end && Math.hypot(k.s.bolt[0] - p[0], k.s.bolt[2] - p[2]) > 1 && (await lit()), 'and he walks on, through the light, and puts none of it out');
    k.ok((await k.has()) === had, `what he has is as it was: ${had}`);
    k.script('rest', 'yui', 'prints', 'crack', 'south', 'dark');
    beyond(k);
    await k.again();
    await k.step(40);
    k.ok(k.s.on === 'end' && walks(k.s) && !k.s.end && (await lit()), 'closed and opened after the end: he walks in the light');
  },
  async first(k) { await k.open(finished()); await sleep(k); await wake(k); await mend(k); await k.step(10); k.heard.splice(k.heard.length - (k.heard.at(-1).startsWith('あなたの記録') ? 1 : 0)); beyond(k); },
  async way(k) { await k.open(at2('south')); await relay(k); await trail(k); k.script('south'); beyond(k); },
  async light(k) { await k.open(at2('dark')); await crater(k); await card(k); k.script('dark'); },
  async reload(k) {
    const back = again(k);
    await k.open(DONE);
    for (const [t, w] of [[1, 'soon after the beginning'], [11, 'in the middle'], [8, 'before the end']]) { await k.step(t * 20); k.ok(k.s.on === 'rest', 'he goes to sleep'); await back('rest', `${w} of his sleep`); }
  },
  async reload2(k) {
    const back = again(k), film = async (t) => { await k.until((s) => s.movie === 'c2-yui', 'the movie', 14, 1); await k.step(t * 20); k.ok(k.s.on === 'yui', 'the movie plays'); };
    for (const t of [2, 45, 92]) { await k.open(at2('yui')); await film(t); await k.again(); await k.until((s) => s.movie === 'c2-yui', 'the movie again', 14, 1); k.ok(true, `closed ${t} s into the movie: it begins again`); }
    await k.open(at2('prints'));
    await k.step(20);
    await back('prints', 'in the dark before the tap', (s) => s.veil === 1 || !!s.word);
    await k.tap('', { x: 420, y: 200 });
    await k.until(walks, 'he stands', 9);
    await back('prints', 'after his eyes have opened', walks);
    await k.stick(0, 1);
    await k.step(16);
    await k.until((s) => !walks(s), 'he looks back', 20);
    await k.stick(0, 0);
    await k.step(20);
    await back('prints', 'while he looks back', walks);
  },
  async reload3(k) {
    const back = again(k);
    await k.open(at2('crack'));
    await k.step(20);
    await back('crack', 'at the beginning of the crack', walks);
    await k.along([[8, 6]]);
    await k.go(4.0, -0.2, 0.5, (s) => s.act === '直す');
    await k.tap('#tAct');
    await k.step(30);
    await back('crack', 'in the middle of the work', (s) => walks(s) && s.puzzles['c2-crack'] !== 'solved');
    await k.along([[8, 6]]);
    await k.go(4.0, -0.2, 0.5, (s) => s.act === '直す');
    await k.tap('#tAct');
    await k.until((s) => s.puzzles['c2-crack'] === 'solved', 'closed', 14);
    await k.again();
    await k.until((s) => s.on === 'south', 'the south', 6);
    k.ok(true, 'closed after the last blow: the south goes on, and the plate sits');
    await k.step(6);
    await back('south', 'while he takes the mast');
    await k.until(walks, 'he walks', 6);
    await back('south', 'on the way to the hill', walks);
    await k.open(at2('dark'));
    await k.step(10);
    await back('dark', 'in the first picture of the crater');
    k.ok(k.s.crater.over && k.s.stage, 'and it stands');
    await k.until(walks, 'the stick', 6);
  },
  async leave(k) {
    await k.open(DONE);
    await k.step(60);
    await k.leave();
    await k.until((s) => s.movie === 'c2-yui', 'the movie', 14, 1);
    k.ok(k.s.gold === 1, 'his sleep left: evening, and the movie');
    await k.step(60);
    await k.leave();
    await k.until((s) => s.on === 'prints' && s.word, 'the words in the dark', 8);
    k.ok(true, 'the movie left: the dark, and the words');
    await k.tap('', { x: 420, y: 200 });
    await k.until(walks, 'he stands', 9);
    await k.stick(0, 1);
    await k.until((s) => !walks(s), 'he looks back', 20);
    await k.stick(0, 0);
    await k.step(10);
    await k.leave();
    await k.until((s) => s.on === 'crack' && walks(s), 'the crack', 8);
    await k.along([[5, 18], [8, 8]]);
    await k.go(4.0, -0.2, 0.5, (s) => s.act === '直す');
    await k.tap('#tAct');
    await k.step(16);
    await k.leave();
    await k.until((s) => s.on === 'south', 'the south', 12);
    k.ok(k.s.puzzles['c2-crack'] === 'solved', 'the work left: the plate sits');
    await k.step(8);
    await k.leave();
    await k.until((s) => walks(s) && s.act === '立ててみる', 'the mast on his back', 6);
    k.ok(true, 'the mast left: it is on his back');
  },
  async less(k) { await k.open(DONE); await sleep(k); await wake(k); await mend(k); },
  async anew(k) {
    for (const [at, t] of [['rest', 10], ['yui', 9], ['prints', 1], ['crack', 2], ['south', 3], ['dark', 2]]) {
      await k.open(at2(at));
      await k.until((s) => s.on === at, at, 14);
      await k.step(t * 20);
      await k.page().evaluate(() => document.querySelector('#againOp').click());
      await k.step(30);
      const s = k.s;
      k.ok(s.chapter === 1 && !s.on && !s.stage && !s.rules && s.gold === 0 && s.veil < 0.01 && s.S !== 'play' && !s.word, `from ${at}: the opening, in the morning`);
      await k.page().evaluate(() => window.__lw.skipOpening?.() ?? document.querySelector('#skip').click());
      await k.until((s) => s.S === 'play', 'puzzle 1', 20);
      await k.stick(0, 1);
      const p = k.s.bolt;
      await k.step(30);
      await k.stick(0, 0);
      k.ok(Math.hypot(k.s.bolt[0] - p[0], k.s.bolt[2] - p[2]) > 1 && k.s.chapter === 1, 'and he can walk in it');
    }
  },
  async cost(k) {
    const look = async (what) => {
      await k.step(6);
      const r = await k.page().evaluate(() => {
        window.__film.blind = false; window.__film.step(16);
        const g = document.querySelector('#gl'), c = document.createElement('canvas'), x = c.getContext('2d'), cost = window.__lw.gfx();
        c.width = 84; c.height = 39; x.drawImage(g, 0, 0, 84, 39);
        window.__film.blind = true;
        const d = x.getImageData(0, 0, 84, 39).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) n += (d[i] + d[i + 1] + d[i + 2]) / 3;
        return { tris: cost.tris, calls: cost.calls, mean: n / (d.length / 4) };
      });
      await k.shot(what);
      k.ok(r.tris <= 300000 && r.calls <= 120 && r.mean < 190, `${what}: ${Math.round(r.tris / 1000)}k triangles, ${r.calls} calls, mean ${r.mean.toFixed(0)}`);
    };
    const put = async (x, z, yaw) => { await k.page().evaluate(([x, z, y]) => { window.__lw.teleport(x, z); window.__lw.cam({ yaw: y }); }, [x, z, yaw]); await k.step(40); };
    await k.open(DONE);
    await k.step(30); await look('the bell');
    await k.step(80); await look('the gauge');
    await k.step(220); await look('his sleep');
    await k.open(at2('crack'));
    await put(1, 27, 0); await look('towards the ship');
    await put(4.9, 0, Math.PI / 2); await look('the crack');
    await put(8, 9, 0.7); await look('the crack and the mast');
    await k.open(at2('south'));
    await k.until(walks, 'the mast', 8);
    await look('the mast on his back');
    await put(18, 109, Math.PI); await look('the hill to the south');
    await put(18, 109, 0); await look('the hill to the ship');
    await k.open({ ...at2('south'), puzzles: { ...BEHIND.south, 'c2-relay': solved(RELAY), 'c2-trail': { ...solved({ spot: 'mouth', far: 0, small: false }), state: 'active' } } });
    await k.until(walks, 'the valley', 8);
    await put(-14, 146, Math.PI + 0.3); await look('the fork');
    await put(-24, 230, Math.PI); await look('the rim');
    await k.open(at2('dark'));
    await k.step(10); await look('the crater');
  },
};
for (const n of names.length ? names : Object.keys(PARTS)) await part(n, PARTS[n], { less: n === 'less' });
await b.close();
