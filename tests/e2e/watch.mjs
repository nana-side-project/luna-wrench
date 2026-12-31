// The player only watches (ui/watch.ts): in the movies, the repairs, the plates Bolt drives home, the workbench, the test fire and what the opening
// shows from outside, nothing stands on the screen but the picture and the words that are said; the word that leaves comes with a
// touch, and only a tap on it (or Enter) leaves; and a thumb that still lies on the screen when he has control again does nothing.
// On a held clock (clock.mjs), a phone's screen and touches. LW_URL as in run-all; LW_ONLY: comma list of parts. LW_SHOTS=dir saves pictures.
// LW_SIZE=667x375: another screen; LW_PC=1: a PC with keys (the parts opening, movies, repairs, bench, keyboard, rests, tab); LW_REDUCED=1: with less movement.
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL_ = process.env.LW_URL || 'http://localhost:4173/', ONLY = process.env.LW_ONLY?.split(','), SHOTS = process.env.LW_SHOTS;
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const say = JSON.stringify, PC = !!process.env.LW_PC, [W, H] = (process.env.LW_SIZE || (PC ? '1280x720' : '844x390')).split('x').map(Number);
const fail = (why) => { throw new Error(why); }, must = (ok, what) => { if (!ok) fail(what); console.log('  ok:', what); };
const ch1 = (o) => ({ phase: 'play', opened: true, matched: false, found: false, carry: false, done: false, hints: 0, times: [80, 0, 0, 0], metRocket: true, t0: 0, B: { x: 0, y: 0, z: 5 }, el: 10, tau: 0, rw: false, ...o });
const save = (o, ext = {}, seen = []) => ({ v: 2, chapter: 1, seen, ext, ch1: ch1(o) });
/** The first iron, one hand-in before the tear is closed: three plates that he drives home. */
const TEAR = save({ p: 2, gather: true, lined: 0, B: { x: 3, y: 0, z: -4 } }, { tools: { v: 1, up: true, visits: 1, lv: { width: 1 } }, iron: { v: 1, given: 12, toolAt: 12, back: 36, dug: 48 }, plates: { v: 1, bits: 1, good: 0 } }, ['ch1-A']);
const carried = (p) => save({ p, matched: true, found: true, carry: true, tau: [0, 0, 0.2, 0.54][p - 1] }, {}, ['ch1-A', 'ch1-B', 'ch1-C']);

async function open(doc, touch = !PC) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: touch, reducedMotion: process.env.LW_REDUCED ? 'reduce' : 'no-preference' }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(heldClock);
  await page.addInitScript((d) => d && localStorage.setItem('lw-save-v2', JSON.stringify(d)), doc);
  const cdp = await ctx.newCDPSession(page);
  await page.goto(URL_ + '?tier=test', { timeout: 240000 });
  const until = (f, a, what) => page.waitForFunction(f, a, { timeout: 180000, polling: 50 }).catch(() => fail('timed out: ' + what));
  await until(() => window.__lw?.frames > 1, null, 'the game');
  const g = {
    page, until,
    lw: (f, a) => page.evaluate(f, a),
    hold: () => page.evaluate(() => (window.__film.hold(), (window.__film.timers = window.__film.blind = true), 0)),
    /** One picture, s later; what of the game stands on the screen. */
    step: (s = 0.1, n = 1) => page.evaluate(async ([ms, n]) => {
      for (let i = 0; i < n; i++) (window.__film.step(ms), await new Promise((r) => (window.__ch ??= new MessageChannel(), (window.__ch.port1.onmessage = r), window.__ch.port2.postMessage(0))));
      // whatever has something of its own to show, faded to nothing or not there at all left out
      const TOLD = '#gl,.vig,#sub,#lids,#flash,#title,#ghost,.knock,.mv-veil,.mv-bars,.mv-word,.mv-ring,.rv';
      const dim = (e) => { let o = 1; for (; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
      const on = [...document.querySelectorAll('#stage *')].filter((e) => !e.closest(TOLD) && !e.closest('svg:not(:scope)') && e.checkVisibility({ visibilityProperty: true }) && (e.matches('button,.box,canvas') || (e.matches('svg') && [...e.children].some((c) => c.checkVisibility())) || [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) && e.getBoundingClientRect().width > 0 && dim(e) > 0.02)
        .map((e) => e.id || (typeof e.className === 'string' && e.className) || `${e.tagName.toLowerCase()} in ${e.parentElement.id || e.parentElement.getAttribute('class')} ${e.outerHTML.slice(0, 90)}`);
      const L = window.__lw, S = L.S();
      return { on, phase: S.phase, p: S.p, movie: L.movie().id, mend: !!L.mending(), line: L.line().mode, fire: L.ignite().on, class: document.querySelector('#stage').className, word: !document.querySelector('#leave').hidden };
    }, [s * 1000, n]),
    touch: (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y, id = 1]) => ({ x, y, id })) }),
    async tap(x, y) { await g.touch('touchStart', [x, y]); await g.touch('touchEnd'); },
    key: (k, type = 'keydown', repeat = false) => page.evaluate(([key, type, repeat]) => ((document.activeElement ?? window).dispatchEvent(new KeyboardEvent(type, { key, repeat, bubbles: true, cancelable: true })), 0), [k, type, repeat]),
    /** His button: the round one, or E. */
    act: async () => (touch ? page.tap('#tAct') : (await g.key('e'), await g.key('e', 'keyup'))),
    word: () => page.evaluate(() => { const e = document.querySelector('#leave'), r = e.getBoundingClientRect(); return e.hidden ? null : { at: [r.x + r.width / 2, r.y + r.height / 2], w: r.width, h: r.height, text: e.innerText }; }),
    async shot(name) {
      if (!SHOTS) return;
      await page.evaluate(() => (window.__film.blind = false, window.__film.step(16), window.__film.blind = true, 0));
      await page.screenshot({ path: `${SHOTS}/watch-${name}.png` });
    },
    /** What comes or goes softly does so on the page's own clock, and here a picture takes long. */
    faded: async () => { for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 250)); if (await page.evaluate(() => !document.getAnimations().some((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations < 9))) return; } },
    /** Pictures until f; each of them must be free of everything (once what goes has faded). */
    async free(f, what, dt = 0.2, most = 900) {
      let n = 0;
      await g.step(0.05); // a scene that has begun in the last picture is known in this one
      await g.faded();
      for (let i = 0; i < most; i++) {
        let s = await g.step(dt);
        if (n < 3 && s.on.length && !f(s)) (await g.faded(), (s = await g.step(0.02))); // the scene has begun in this very picture: what goes is still fading
        if (f(s)) return must(n > 5, `${what}: ${n} pictures, and nothing stands in them`);
        n++;
        if (s.on.length) (await g.shot('fail'), fail(`${what}, picture ${n}: ${say(s)}`));
      }
      return fail('it never ended: ' + what);
    },
    async go(f, what, dt = 0.1, most = 600) { for (let i = 0; i < most; i++) { const s = await g.step(dt); if (f(s)) return s; } return fail('it never came: ' + what); },
    async start() {
      await page.evaluate(() => (document.querySelector(document.querySelector('#continue') ? '#continue' : '#start').click(), 0));
      if (doc) await until(() => window.__lw.S().phase !== 'cold', null, 'the save');
    },
    async close() { if (errors.length) fail('page errors: ' + errors.join('; ')); await ctx.close(); },
  };
  return g;
}
/** A touch brings the word; mashing where thumbs lie does not leave; it goes again; and a tap on it leaves. */
async function leaving(g, still, name) {
  must(!(await g.word()), 'nothing says how to leave');
  for (let i = 0; i < 12; i++) (await g.tap(...[[W - 94, H - 50], [90, H - 90], [W / 2, H / 2], [W - 144, H - 140]][i % 4]), await g.step(0.1));
  const w = await g.word();
  must(w && w.w >= 44 && w.h >= 44 && w.text.trim() === 'とばす' && still(await g.step(0.05)), `twelve taps where thumbs lie bring 「${w?.text.trim()}」 (${Math.round(w?.w)}x${Math.round(w?.h)}), and leave nothing`);
  await g.shot('word-' + name);
  await g.step(0.25, 18);
  must(!(await g.word()) && still(await g.step(0.05)), 'after a while it is gone again');
  await g.tap(W / 2, H / 2);
  await g.step(0.05, 2);
  const at = (await g.word()).at;
  await g.tap(...at);
  must(still(await g.step(0.05)), 'a tap the moment it comes is not one for it');
  await g.step(0.1, 5);
  // his other thumb may well rest where the stick is
  const thumb = [90, H - 90, 5];
  await g.touch('touchStart', thumb);
  await g.touch('touchStart', thumb, [...at, 6]);
  await g.touch('touchEnd', [...at, 6]); // this one goes, the thumb stays
  await g.step(0.05, 2);
  await g.touch('touchEnd');
}
const reward = async (g) => { await g.until(() => !document.querySelector('#reward').hidden && !document.querySelector('#rwNext').hidden && window.__lw.movie().pack === 'ready', null, 'the reward'); await g.hold(); await g.lw(() => (document.querySelector('#rwNext').click(), 0)); };

/** Watched to its end: her orders come in blocks on one beat; then all windows but one go, the fire comes, they return, and nobody speaks meanwhile. */
async function fireWhole() {
  const g = await open(carried(4));
  await g.start();
  await g.hold();
  await g.step(0.1, 5);
  await g.page.tap('#tAct');
  await g.go((s) => !s.mend && s.phase === 'cine', 'the fire');
  const log = [];
  for (let t = 0; t < 60; t += 0.05) {
    const s = await g.step(0.05);
    if (s.phase !== 'cine') break;
    log.push(await g.lw((t) => ({ t, sub: document.querySelector('#sub').textContent, lit: window.__lw.mira().litIdx.length, on: window.__lw.ignite().on, lamp: window.__lw.lampLight() }), t));
  }
  const subs = log.filter((e, i) => e.sub && e.sub !== log[i - 1]?.sub), said = subs.slice(0, 9).map((e) => e.sub), at = (f) => log.find(f)?.t ?? fail('it never came: ' + f);
  if (!process.env.LW_REDUCED) {
    must(said.join('|') === 'イグナイター、|イグナイター、接続|イグナイター、接続確認。|……点火|……点火シーケンス、|……点火シーケンス、開始。|3……|2……|1……', 'her orders come block by block, and the count: ' + said.join('|'));
    const beat = [1, 2, 4, 5].map((i) => subs[i].t - subs[i - 1].t);
    must(beat.every((b) => Math.abs(b - 0.75) < 0.11), 'one beat between two blocks: ' + beat.map((b) => b.toFixed(2)));
  }
  const dark = at((e) => e.lit === 1), fire = at((e) => e.on), all = at((e) => e.t > fire && e.lit === 12), spoke = at((e) => e.t > dark && e.sub);
  must(log[0].lit === 12 && fire - dark > 2.4 && fire - dark < 2.9, `twelve windows, then one, ${(fire - dark).toFixed(2)} s before the fire`);
  must(all < spoke && log.every((e) => e.t <= dark || e.t >= spoke || !e.sub), `nobody speaks until they are wanted back (${(spoke - dark).toFixed(2)} s)`);
  must(Math.min(...log.map((e) => e.lamp)) < 0.01 * log[0].lamp && Math.abs(log.at(-1).lamp / log[0].lamp - 1) < 0.01, 'the work lamp goes and comes back with them');
  await g.close();
}

/** He watches with the player: also in the dark before the fire, when the eye has come nearer, on a phone and on a tablet, all of him is in the picture. */
async function fireSeen() {
  const g = await open(carried(4));
  await g.start();
  await g.hold();
  for (const [width, height] of [[W, H], [667, 375], [1024, 768]]) {
    await g.page.setViewportSize({ width, height });
    await g.step(0.1, 5);
    await g.lw(() => (window.__lw.testFire(), 0));
    let most = -9;
    for (let i = 0; !(await g.lw(() => window.__lw.ignite().on)); i++) {
      if (i > 300) fail('it never came: the fire');
      await g.step(0.1);
      if (i > 25) most = Math.max(most, ...(await g.lw(() => window.__lw.boltSeen())));
    }
    must(most < 1, `${width}x${height}: Bolt stays in the picture until the fire comes (${most.toFixed(2)} of 1)`);
    await g.tap(width / 2, height / 2);
    await g.step(0.1, 6);
    await g.tap(...(await g.word()).at);
    await g.step(0.1, 3);
  }
  await g.close();
}

/** Left at its first word, in the countdown, in the dark before it, in the flame, and while he hops: nothing of it comes later. */
async function fireLeft(at) {
  const g = await open(carried(4));
  await g.start();
  await g.hold();
  await g.step(0.1, 5);
  await g.page.tap('#tAct');
  await g.go((s) => s.mend, 'the repair');
  await g.go((s) => !s.mend && s.phase === 'cine', 'the fire');
  await g.step(0.1, 5);
  if (at === 'word') await leaving(g, (s) => s.phase === 'cine', 'fire');
  else {
    const there = { dark: () => window.__lw.mira().litIdx.length === 1, count: () => /^2/.test(document.querySelector('#sub').textContent), flame: () => window.__lw.ignite().on, hop: () => /動いた/.test(document.querySelector('#sub').textContent) }[at];
    for (let i = 0; !(await g.lw(there)); i++) (i > 600 && fail('it never came: ' + at), await g.step(0.1));
    await g.tap(W / 2, H / 2);
    await g.step(0.1, 6);
    await g.tap(...(await g.word()).at);
    await g.step(0.05, 2);
  }
  must((await g.step()).phase === 'reward', `and a tap on it leaves the fire (${at})`);
  const s = await g.lw(() => ({ dust: window.__lw.shipPose().dust, on: window.__lw.ignite().on, cine: !!window.__lw.op().cineCam, sub: document.querySelector('#sub').textContent }));
  const w = await g.lw(() => [window.__lw.mira().litIdx.length, window.__lw.lampLight(), window.__lw.ignite().heat]);
  must(w[0] === 12 && w[1] > 0 && !w[2], 'her lights are there again: ' + say(w));
  must(s.dust === 0 && !s.on && !s.cine && !s.sub, 'she stands clean, and nothing of it is left');
  for (let i = 0; i < 60; i++) {
    await g.step(0.2);
    const l = await g.lw(() => [window.__lw.ignite().on, +document.querySelector('#flash').style.opacity > 0, document.querySelector('#sub').textContent, window.__lw.S().phase]);
    if (l[0] || l[1] || l[2] || l[3] !== 'reward') fail('12 s later: ' + say(l));
  }
  must(true, 'nor does any of it come later');
  await g.close();
}

const parts = {
  async opening() {
    const g = await open(null);
    await g.start();
    await g.until(() => window.__lw.spaceNow().shot === 'O1', null, 'the lit ship');
    await g.hold();
    await g.free((s) => s.on.includes('cue'), 'the ship on her way, her fall, the crash');
    await g.shot('cue');
    await (PC ? g.act() : g.tap(W / 2, H / 2));
    await g.go((s) => !s.on.includes('cue'), 'the eyes');
    await g.free((s) => s.class.includes('watch') === false, 'his eyes, the plain from above');
    await new Promise((r) => setTimeout(r, 900));
    must(await g.lw(() => (document.querySelector('#joy').checkVisibility({ visibilityProperty: true }) || !document.querySelector('#stage').matches('.touchui')) && document.querySelector('#skip').checkVisibility({ visibilityProperty: true })), 'the walk: the stick is there, and the way past the opening');
    await g.lw(() => { const b = window.__lw.bolt(), k = 1 - 5 / Math.hypot(b.x, b.z); window.__lw.teleport(b.x * k, b.z * k); });
    await g.step(0.1, 3);
    await g.lw(() => window.__lw.teleport(1.6, -6.1));
    const comes = async (f, what) => { for (let i = 0; i < 100; i++) { await g.step(0.1); if (await g.lw(f)) return; } fail('it never came: ' + what); };
    await comes(() => window.__lw.op().actLabel === '叩く', 'the first whack');
    await g.act();
    await comes(() => !document.querySelector('#hint').hidden && document.querySelector('#hint').textContent.includes('もう一回'), 'the second');
    await g.act();
    await g.step(0.1, 2);
    let told = false;
    await g.faded();
    for (let i = 0, s; (s = await g.step(0.2)).phase === 'op'; i++) {
      const extra = s.on.filter((x) => !['photo', 'photoC', 'pTitle', 'pnoise'].includes(x) && !/ in (photo|pmeta)/.test(x));
      if (!told && (await g.lw(() => !!document.querySelector('.photo-told')))) (await g.faded(), (told = (await g.step(0.05)).on.includes('photo')), await g.shot('photo'));
      if (extra.length || i > 400) (await g.shot('fail'), fail('after the whacks: ' + say(s)));
    }
    must(told, 'the ship wakes, the Earth, the title: nothing on the screen, but at last the photo she sends');
    await g.step(0.1, 2);
    await g.faded();
    must((await g.step()).on.includes('goalT'), 'then the goal is there');
    await g.close();
  },
  async leaveOpening() {
    const g = await open(null);
    await g.start();
    await g.until(() => window.__lw.spaceNow().shot === 'O1', null, 'the lit ship');
    await g.hold();
    await g.step(0.1, 3);
    await leaving(g, (s) => s.phase === 'op', 'opening');
    must((await g.step()).phase === 'play', 'and a tap on it leaves the opening');
    await g.close();
  },
  async movies() {
    for (const [p, id] of [[1, 'ch1-A'], [2, 'ch1-B'], [3, 'ch1-C']]) {
      const g = await open(save({ p, phase: 'reward', matched: true, found: true, rw: true, tau: [0, 0, 0.2, 0.54][p] }, {}, ['ch1-A', 'ch1-B', 'ch1-C'].slice(0, p - 1)));
      await g.start();
      await reward(g);
      await g.go((s) => s.movie === id, id);
      await g.free((s) => s.movie !== id && !s.class.includes('watch'), id + (p < 3 ? ' and the view on the tear' : ''));
      await g.close();
    }
  },
  async leaveMovie() {
    const g = await open(save({ p: 3, phase: 'reward', matched: true, found: true, rw: true, tau: 0.54 }, {}, ['ch1-A', 'ch1-B']));
    await g.start();
    await reward(g);
    await g.go((s) => s.movie === 'ch1-C', 'movie C');
    await g.step(0.1, 30);
    await leaving(g, (s) => s.movie === 'ch1-C', 'movie');
    must(!(await g.step()).movie, 'and a tap on it leaves the movie');
    await g.close();
  },
  async repairs() {
    for (const p of [1, 2, 3, 4]) {
      const g = await open(carried(p));
      await g.start();
      await g.hold();
      await g.step(0.1, 5);
      const said = await g.lw(() => [document.querySelector('#tAct').textContent, document.querySelector('#promptT').textContent]);
      must((PC || said[0] === '取り付ける') && /^E?.+を取り付ける$/.test(said[1]) && !said[1].includes('長押し'), `one press is what they ask for: 「${said.join('」「')}」`);
      await g.act();
      await g.go((s) => s.mend, 'the repair');
      await g.free((s) => s.phase === 'reward' && !s.fire && !s.mend, 'repair ' + p + (p === 4 ? ' and the test fire' : ''));
      await g.close();
    }
  },
  async leaveFire() {
    await fireWhole();
    await fireSeen();
    for (const at of ['word', 'count', 'dark', 'flame', 'hop']) await fireLeft(at);
  },
  /** He hands in with his thumbs on the screen; the plates close the tear; and when he has control again they still lie there. */
  async plates() {
    const g = await open(TEAR);
    await g.start();
    await g.hold();
    await g.lw(() => { const L = window.__lw, a = 2.52, r = 4.9; L.teleport(Math.sin(a) * r, Math.cos(a) * r); L.cam({ yaw: a - 0.35, face: a + Math.PI }); });
    await g.step(0.1, 6);
    const [act, joy] = await g.lw(() => ['#tAct', '#joy'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
    await g.touch('touchStart', [...joy, 2]);
    await g.touch('touchStart', [...joy, 2], [...act, 1]);
    await g.go((s) => s.class.includes('watch'), 'the plates');
    await g.free((s) => !s.class.includes('watch'), 'three plates driven home, and the view on the closed tear');
    const at = () => g.lw(() => ({ ...window.__lw.bolt(), hold: window.__lw.G?.().holdKind ?? null }));
    const a = await at();
    await g.step(0.1, 12);
    const c = await at();
    must(Math.hypot(a.x - c.x, a.z - c.z) < 0.02 && Math.abs(a.yaw - c.yaw) < 0.02 && c.ground, 'he has control, two thumbs still lie there: he stands');
    await g.touch('touchMove', [...act, 1], [joy[0] + 6, joy[1], 2]);
    await g.step(0.1, 5);
    must(Math.hypot((await at()).x - c.x, (await at()).z - c.z) < 0.02, 'a thumb that only trembles moves nothing');
    await g.touch('touchMove', [...act, 1], [joy[0], joy[1] - 45, 2]);
    await g.step(0.1, 10);
    const d = await at();
    must(Math.hypot(d.x - c.x, d.z - c.z) > 0.5, 'and once it moves, it is the stick again');
    await g.touch('touchEnd');
    await g.step(0.1, 6);
    must((await at()).v < 0.3, 'lifted, he stops');
    await g.close();
  },
  /** He puts the bench together, and makes the first of each tool: only to be seen (what comes after it, and how it is left: craft.mjs). */
  async bench() {
    const g = await open(save({ p: 2, gather: true, lined: 0, B: { x: 3, y: 0, z: -4 } }, { iron: { v: 1, given: 12, dug: 12 } }, ['ch1-A']));
    await g.start();
    await g.hold();
    await g.step(0.1, 5);
    await g.lw(() => (window.__lw.toBench(), 0));
    await g.step(0.1, 3);
    must(await g.lw(() => (window.__lw.raiseBench(), window.__lw.tools().open)), 'he sets to work at the bench');
    const page = () => g.go((s) => !s.class.includes('watch') && s.on.some((x) => x.startsWith('bench-page') || x.startsWith('bp-')), 'its page');
    await g.free((s) => !s.class.includes('watch'), 'he puts it together');
    await page();
    const make = async (id) => {
      await g.lw((id) => (document.querySelector(`.bench-page [data-tool=${id}]`).click(), 0), id);
      await g.go((s) => s.class.includes('watch'), id);
      await g.free((s) => !s.class.includes('watch'), 'he makes ' + id, 0.1);
    };
    await make('width');
    await g.lw(() => { const L = window.__lw; L.endLine(); });
    await g.step(0.1, 10);
    await g.lw(() => { const L = window.__lw; L.giveShip(4000); L.remindIn(1); L.toBench(); });
    await g.step(0.1, 3);
    await g.lw(() => (window.__lw.openBench(), 0));
    await page();
    await g.step(0.1, 8);
    for (const id of ['basket', 'throw', 'pull']) (await make(id), await page(), await g.step(0.1, 5));
    await g.close();
  },
  async keyboard() {
    const g = await open(save({ p: 1, phase: 'reward', matched: true, found: true, rw: true }), false);
    await g.start();
    await reward(g);
    const { key } = g;
    await g.go((s) => s.movie === 'ch1-A', 'movie A');
    await g.step(0.1, 10);
    for (const k of ['e', ' ', 'w', 'e', ' ', 'e']) (await key(k), await key(k, 'keyup'), await g.step(0.1));
    must((await g.step()).movie === 'ch1-A' && (await g.word()).text.replace(/\s/g, '') === 'とばすEnter', 'keys of the game bring 「とばす Enter」 and leave nothing');
    await g.shot('word-pc');
    await key('Enter');
    must(!(await g.step()).movie, 'Enter leaves');
    // Space and E stay down until he has control again
    await key(' ');
    await key('e');
    for (let i = 0; i < 90 && (await g.step()).class.includes('watch'); i++) (await key(' ', 'keydown', true), await key('e', 'keydown', true));
    for (let i = 0; i < 10; i++) (await key(' ', 'keydown', true), await key('e', 'keydown', true), await g.step());
    const s = await g.lw(() => ({ ground: window.__lw.bolt().ground, v: window.__lw.bolt().v, dug: window.__lw.gather().dug ?? 0 }));
    must(s.ground && s.v < 0.05, 'Space and E held down over the end: no leap, nothing begins');
    await key(' ', 'keyup');
    await key(' ');
    await g.step(0.05, 2);
    must(!(await g.lw(() => window.__lw.bolt().ground)), 'pressed anew, he leaps');
    await g.close();
  },
  /** Keys that stay down through the plates, a finger that was turning the view, and the word reached with Tab. */
  async rests() {
    const g = await open(TEAR, false);
    await g.start();
    await g.hold();
    const stand = () => g.lw(() => { const L = window.__lw, a = 2.52, r = 4.9; L.teleport(Math.sin(a) * r, Math.cos(a) * r); L.cam({ yaw: a - 0.35, face: a + Math.PI }); });
    await stand();
    await g.step(0.1, 6);
    await g.page.mouse.move(W / 2, H / 2);
    await g.page.mouse.down();
    await g.page.mouse.move(W / 2 + 30, H / 2);
    await stand();
    await g.key('e');
    await g.go((s) => s.class.includes('watch'), 'the plates');
    for (let i = 0; i < 400 && (await g.step(0.2)).class.includes('watch'); i++) (await g.key('w', 'keydown', true), await g.key('ArrowLeft', 'keydown', true));
    const at = () => g.lw(() => ({ ...window.__lw.bolt(), look: window.__lw.camNow?.() ?? null }));
    const a = await at();
    for (let i = 0; i < 8; i++) (await g.key('w', 'keydown', true), await g.key('ArrowLeft', 'keydown', true), await g.page.mouse.move(W / 2 + 40 + i * 20, H / 2), await g.step());
    const c = await at();
    must(Math.hypot(a.x - c.x, a.z - c.z) < 0.02 && Math.abs(a.yaw - c.yaw) < 0.02, 'W held down over the end: he stands');
    await g.page.mouse.up();
    await g.key('w', 'keyup');
    await g.key('w');
    for (let i = 0; i < 6; i++) (await g.key('w', 'keydown', true), await g.step());
    const d = await at();
    must(Math.hypot(d.x - c.x, d.z - c.z) > 0.3, 'pressed anew, he walks');
    await g.close();
  },
  /** Whoever reaches the word with Tab presses it with Space. */
  async tab() {
    const g = await open(carried(2), false);
    await g.start();
    await g.hold();
    await g.step(0.1, 5);
    await g.key('e');
    await g.go((s) => s.mend, 'the repair');
    await g.key('Tab');
    await g.step(0.1, 6);
    must(await g.lw(() => (document.querySelector('#leave').focus(), document.activeElement.id === 'leave')), 'the word takes the focus');
    await g.page.keyboard.press(' ');
    await g.go((s) => s.phase === 'reward', 'Space on it leaves the repair', 0.1, 25);
    await g.close();
  },
};
let bad = 0;
for (const [name, run] of Object.entries(parts)) {
  if (ONLY ? !ONLY.includes(name) : PC && /^(leave|plates)/.test(name)) continue;
  const t0 = Date.now();
  console.log('part:', name);
  try {
    await run();
    console.log(`PASS ${name}, ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    bad++;
    console.log(`FAIL ${name}: ${e.message}`);
    for (const c of b.contexts()) await c.close().catch(() => {});
  }
}
await b.close();
process.exitCode = bad ? 1 : 0;
