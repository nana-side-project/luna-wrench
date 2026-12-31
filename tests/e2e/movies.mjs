// The short movies of chapter 1: they play after the reward, play by themselves and may be left (ui/watch.ts), survive a reload in the middle,
// can be watched again from the pause menu, never start by themselves in a save that is past them, and do without the
// cabin when it does not come. LW_URL as in run-all.mjs; LW_SHOTS: the shots, or seconds after the blow, in which `down` leaves (L2,L5,0.5,3); LW_ONLY: comma list of parts (play, grip, reload, skip, down, shut, cut, wipe, wiped, again, held, away, end, past, late).
import { leaveScene } from './leave-helper.mjs';
import { askNext, inGather } from './gather-helper.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL_ = process.env.LW_URL || 'http://localhost:4173/', ONLY = process.env.LW_ONLY?.split(',');
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const browser = await chromium.launch({
  executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const url = new URL(URL_);
url.searchParams.set('tier', 'test');
const ctx = await browser.newContext({ viewport: { width: 420, height: 200 }, deviceScaleFactor: 1 });
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// a seeded save goes in before the game reads it, and after the page before has written its own
await page.addInitScript(() => {
  const s = sessionStorage.getItem('seed');
  if (s) localStorage.setItem('lw-save-v2', s);
  sessionStorage.removeItem('seed');
});
const lw = (fn, a) => page.evaluate(fn, a);
const until = (fn, arg, what, timeout = 120000) => page.waitForFunction(fn, arg, { timeout, polling: 30 }).catch(() => { throw new Error('timed out waiting for: ' + what); });
const must = (ok, what) => { if (!ok) throw new Error(what); log('  ok:', what); };
const movie = () => lw(() => window.__lw.movie());
const load = async () => {
  await page.goto(url.href, { waitUntil: 'load', timeout: 240000 });
  await until(() => window.__lw && window.__lw.frames > 1, null, 'game running');
};
let fresh = null;
/** Begin from a save of chapter 1: at the reward of puzzle `p` (rw), or in play at it. */
async function from(p, rw, more = {}, ch1 = {}) {
  await lw(([d, p, rw, more, ch1]) => {
    Object.assign(d.ch1, { p, rw, found: rw, carry: false }, ch1);
    delete d.ch1.extra;
    sessionStorage.setItem('seed', JSON.stringify(Object.assign(d, more))); // see addInitScript
  }, [structuredClone(fresh), p, rw, more, ch1]);
  await resume();
}
async function resume() {
  await load();
  await lw(() => document.querySelector('#continue').click());
  await until(() => window.__lw.S().phase !== 'cold', null, 'the saved game');
}
const next = async (ready = true) => {
  await until(() => !document.querySelector('#reward').hidden && !document.querySelector('#rwNext').hidden, null, 'the reward');
  if (ready) await until(() => window.__lw.movie().pack === 'ready', null, 'the cabin, fetched by itself at the reward'); // seconds here, under software GL
  await lw(() => document.querySelector('#rwNext').click());
};
const inPlay = (p) => until((p) => window.__lw.S().phase === 'play' && window.__lw.S().p === p && !window.__lw.movie().id, p, `play at puzzle ${p}`);

/** Every shot from outside the ship that comes by, in order. */
const watchSpace = () => lw(() => { const seen = (window.__shots = []); clearInterval(window.__shotT); window.__shotT = setInterval(() => { const m = window.__lw.movie(), n = m.space ?? m.plain ?? m.alone; if (n && n !== seen.at(-1)) seen.push(n); }, 20); });
const parts = {
  async play() {
    await from(1, true);
    await next();
    await until(() => window.__lw.movie().id === 'ch1-A', null, 'movie A');
    must(!(await movie()).cabin && (await lw(() => window.__lw.mira().litIdx.length)) === 3, 'it begins outside, with three windows');
    await until(() => window.__lw.movie().cabin && window.__lw.movie().lamps === 3, null, 'three lamps in the cabin');
    await until(() => window.__lw.movie().lamps === 6, null, 'six lamps');
    await until(() => document.querySelector('#sub').textContent.includes('ダイジ'), null, 'the line about the box');
    await until(() => window.__lw.movie().id && !window.__lw.movie().cabin, null, 'the shot outside');
    await inGather(page, 2);
    must((await movie()).seen.includes('ch1-A'), 'movie A plays to its end, then the gathering time begins');
    must(!(await page.$('.goal .recap:not([hidden])')), 'no summary for whoever watched');
    must(!(await lw(() => document.querySelector('#stage').classList.contains('movie'))), 'the HUD is back');
  },
  async grip() {
    await from(2, true);
    await next();
    await watchSpace();
    await until(() => window.__lw.movie().hand > 0.5, null, 'Bolt takes the grip');
    must((await lw(() => window.__shots.join())).startsWith('B0,B2'), 'before it: on her way, and the stone, from outside; then he takes the grip by himself');
    await until(() => window.__lw.movie().lamps < 6, null, 'the lamps go out');
    must((await movie()).hand > 0.5, 'and he holds on while they go out');
    await until(() => window.__lw.movie().lamps === 1 && window.__lw.movie().cabin, null, 'one lamp is left');
    must((await lw(() => window.__shots.join())) === 'B0,B2,B5', 'the dark windows were seen from outside while the lamps went out, and the picture came back inside, to his one lamp');
    await until(() => document.querySelector('#sub').textContent.includes('だいじょうぶ'), null, 'she says that she will bring him down');
    await until(() => window.__lw.movie().plain === 'L5', null, 'she slides over the plain');
    must((await lw(() => window.__lw.plainState())).unseen > 10, 'nothing of what came later is in that picture');
    await until(() => window.__lw.movie().cabin && window.__lw.memory() !== null, null, 'the blow, inside');
    must((await movie()).lamps === 1, 'his lamp goes on burning while she loses her memory');
    must((await movie()).gone, 'and nobody sees that he is not in his seat (chapter 4)');
    await until(() => window.__lw.movie().cabin && !window.__lw.movie().gone, null, 'he is whole, afterwards');
    await inGather(page, 3);
    must((await lw(() => window.__shots.join())) === 'B0,B2,B5,L1,L2,L3,L4,L5,L6' && !(await movie()).space && !(await movie()).plain, 'she was seen coming down, and the Moon is back');
    must((await movie()).seen.includes('ch1-B'), 'movie B goes on to its end');
  },
  async reload() {
    await from(1, true);
    await next();
    await until(() => window.__lw.movie().lamps === 6, null, 'the middle of movie A');
    await resume();
    await until(() => !document.querySelector('#reward').hidden, null, 'the reward again');
    const m = await movie();
    must(!m.id && !m.seen.includes('ch1-A') && m.started.includes('ch1-A'), 'a reload in the middle comes back to the reward');
    await next();
    await until(() => window.__lw.movie().id === 'ch1-A', null, 'movie A from its start');
    must(true, 'and the movie plays from its start');
  },
  async skip() {
    await from(2, true);
    await next();
    await until(() => window.__lw.movie().canSkip && document.querySelector('#stage').matches('.scene'), null, 'movie B');
    must(await page.isHidden('#leave'), 'nothing offers to leave it');
    await page.keyboard.press('Enter');
    must((await movie()).id === 'ch1-B', 'the first Enter does not');
    await until(() => !document.querySelector('#leave').hidden, null, 'the word');
    must((await page.textContent('#leave')).startsWith('とばす'), 'it brings 「とばす」');
    await leaveScene(page, () => !window.__lw.movie().id);
    await inGather(page, 3);
    must((await page.textContent('.goal .recap')) === '地球まであと3日。石が当たって、不時着した', 'one line over the goal tells what was skipped');
    must(await page.isVisible('.goal .recap'), 'and it can be seen, on a low screen too');
    const m = await movie();
    must(m.seen.includes('ch1-B') && !m.cabin && (await page.isHidden('#leave')), 'nothing of the movie is left');
    await resume();
    await inGather(page, 3);
    must((await movie()).seen.includes('ch1-B'), 'the save remembers it');
  },
  /** Left in the middle of the landing: the plain is the player's again, whatever stood in the picture. */
  async down() {
    await from(3, false, { seen: ['ch1-A', 'ch1-B'] });
    await inPlay(3);
    await until(() => window.__lw.movie().pack === 'ready' && window.__lw.landingNow().state === 'ready', null, 'the cabin and the landing, made ready in play');
    const before = await lw(() => JSON.stringify(window.__lw.plainState()));
    // a number: so many seconds after the blow, while Mira loses her memory
    for (const shot of (process.env.LW_SHOTS || 'L2,L5,0.5,3').split(',')) {
      await lw(() => window.__lw.recall('ch1-B'));
      await until((s) => (+s ? window.__lw.memory() >= +s : window.__lw.movie().plain === s), shot, shot);
      await leaveScene(page, () => !window.__lw.movie().id);
      await inPlay(3);
      const after = await lw(() => JSON.stringify(window.__lw.plainState()));
      must(after === before && !(await movie()).plain && !(await movie()).cabin && !(await movie()).gone && (await lw(() => window.__lw.memory())) === null, `left in ${shot}: the plain, its ship and its sun are as before` + (after === before ? '' : `: ${before} -> ${after}`));
    }
  },
  /** The page is put away or closed while she comes down: the save keeps the hour of the game, not that of the fall (it is the answer of puzzle 3). */
  async shut() {
    await from(2, true);
    const tau = await lw(() => window.__lw.plainState().tau);
    await next();
    await until(() => window.__lw.movie().plain === 'L1', null, 'the landing');
    const s = await lw(() => { window.dispatchEvent(new Event('pagehide')); const d = JSON.parse(localStorage.getItem('lw-save-v2')); return { sun: window.__lw.plainState().tau, land: window.__lw.plainState().landed.join(), ch1: d.ch1.tau, tau: d.tau, B: d.ch1.B }; });
    must(s.sun === 0.54 && tau !== 0.54 && s.land === '0,0', 'the sun stands as it did when she fell, and nothing is dug or raked yet');
    must(s.ch1 === tau && s.tau === tau, 'closed in the middle of the landing, the save keeps the hour of the game: ' + JSON.stringify(s));
    await resume();
    await next();
    await until(() => window.__lw.movie().id === 'ch1-B', null, 'movie B from its start');
    await leaveScene(page, () => !window.__lw.movie().id);
    await inGather(page, 3);
    const after = await lw(() => window.__lw.plainState());
    must(after.tau === tau && !after.unseen && after.landed.join() === '1,1', 'and the game goes on in its own morning');
  },
  async cut() {
    // skipped while the ship is speaking: her first line of the next puzzle must still come
    await from(1, true);
    await next();
    await until(() => document.querySelector('#sub').textContent.includes('ダイジ') && document.querySelector('#sub').dataset.rest, null, 'the line about the box, half typed');
    await lw(() => { window.__said = []; new MutationObserver(() => { const s = document.querySelector('#sub'); if (s.textContent && !s.dataset.rest && !window.__lw.movie().id && s.textContent !== window.__said.at(-1)) window.__said.push(s.textContent); }).observe(document.querySelector('#sub'), { childList: true, characterData: true, subtree: true, attributes: true }); });
    await leaveScene(page, () => !window.__lw.movie().id);
    await askNext(page, 2);
    await until(() => window.__said.length > 0, null, 'the first line of puzzle 2');
    must(!(await lw(() => window.__said.join())).includes('ダイジ'), 'skipped in the middle of a line, the next puzzle still begins with its own: ' + (await lw(() => window.__said[0])));
  },
  async wipe() {
    // the name on her tail: he wipes; she says it, and it stays clean
    await from(3, true);
    must(!(await movie()).name.on, 'before movie C the small name is under its soot');
    await next();
    await until(() => window.__lw.movie().id === 'ch1-C' && window.__lw.movie().name.on, null, 'movie C');
    const m = await movie();
    must(m.id === 'ch1-C' && !m.cabin && !m.space && m.name.on && m.name.clean < 0.05, 'it is told on the Moon, and the name is still sooty');
    await lw(() => { const L = (window.__lines = []); clearInterval(window.__lineT); window.__lineT = setInterval(() => { const s = document.querySelector('#sub'); if (s.textContent && !s.dataset.rest && s.textContent !== L.at(-1)) L.push(s.textContent); }, 20); });
    await lw(() => (window.__lw.sounds(true), 0));
    await until(() => window.__lw.movie().name.clean > 0.1, null, 'the soot goes');
    must((await movie()).name.clean < 0.95, 'he wipes it by himself, stroke by stroke');
    await page.keyboard.press('Escape'); // a pause: his hand stands still
    await until(() => !document.querySelector('.ch2-menu').hidden, null, 'the pause in the movie');
    const at = (await movie()).name.clean;
    await page.waitForTimeout(3000);
    must((await movie()).name.clean === at, 'a pause holds his hand');
    await page.keyboard.press('Escape');
    await until(() => window.__lines.some((t) => t.includes('外へ')), null, 'the letters below');
    await inGather(page, 4);
    const said = await lw(() => (clearInterval(window.__lineT), window.__lines.join('|')));
    must(['……いま、さわった？', 'なぞって。……H、O、M、E。ホームワード。『うちへ』。', '下にも、ある。……O、U、T。『外へ』。', 'だれが、書きかえたのかしら。'].every((t, i, a) => said.includes(t) && (!i || said.indexOf(t) > said.indexOf(a[i - 1]))), 'her four lines, in order');
    const heard = await lw(() => window.__lw.sounds(false).map(([, k]) => k).filter((k) => k === 'palmRub' || k === 'lampOn').map((k) => k[0]).join(''));
    must(/^p+l{4}p+l{4}$/.test(heard), 'he wipes, follows four letters, wipes again below and follows three; then the window: ' + heard);
    const e = await movie();
    must(e.seen.includes('ch1-C') && e.name.on && e.name.clean > 0.3 && !(await lw(() => window.__lw.op().cineCam)), 'then puzzle 4 begins, and the name is clean from now on');
  },
  async wiped() {
    // it is left in the middle: the name is clean all the same, now and after a reload, and Bolt stands where he stood
    await from(3, true);
    const was = await lw(() => { const b = window.__lw.bolt(); return [b.x, b.z]; });
    await next();
    await until(() => window.__lw.movie().id === 'ch1-C' && window.__lw.movie().name.clean > 0.02, null, 'he wipes');
    await leaveScene(page, () => !window.__lw.movie().id);
    await inGather(page, 4);
    must((await page.textContent('.goal .recap')) === '船の名前は『うちへ』。だれかが書きかえていた', 'one line over the goal tells what was skipped');
    await page.setViewportSize({ width: 844, height: 390 });
    must(await lw(() => {
      const st = document.querySelector('#stage'), had = st.classList.contains('touchui'), r = document.createRange();
      st.classList.add('touchui');
      r.selectNodeContents(document.querySelector('.goal .recap'));
      const m = document.querySelector('#mute').getBoundingClientRect(), clear = m.width > 0 && [...r.getClientRects()].every((a) => a.right <= m.left || a.left >= m.right || a.bottom <= m.top || a.top >= m.bottom);
      st.classList.toggle('touchui', had);
      return clear;
    }), 'the speaker button covers none of it on a phone');
    await page.setViewportSize({ width: 420, height: 200 });
    const m = await movie(), now = await lw(() => { const b = window.__lw.bolt(); return [b.x, b.z]; });
    must(m.name.on && m.name.clean > 0.3, 'the name is clean all the same');
    must(Math.hypot(now[0] - was[0], now[1] - was[1]) < 1, `and he is off her hull, where he stood (${was.map((v) => v.toFixed(1))} -> ${now.map((v) => v.toFixed(1))})`);
    await resume();
    await inGather(page, 4);
    await until(() => window.__lw.movie().name.on && window.__lw.movie().name.clean > 0.3, null, 'the clean name after a reload');
    must(true, 'and after a reload too');
    await from(2, false, { seen: ['ch1-A'] });
    await until(() => !window.__lw.movie().name.on, null, 'the soot in an older save');
    must(true, 'a save before the movie has it under soot');
  },
  async again() {
    await from(3, false, { seen: ['ch1-A', 'ch1-B'] });
    await inPlay(3);
    await until(() => window.__lw.movie().pack === 'ready', null, 'the cabin, fetched by itself in play');
    const before = await lw(() => ({ doc: JSON.stringify(window.__lw.saveDoc().ch1.B), el: window.__lw.saveDoc().ch1.el, tau: window.__lw.saveDoc().ch1.tau, yaw: window.__lw.bolt().yaw, pos: window.__lw.S().p, seen: window.__lw.movie().seen }));
    must(before.doc && before.doc !== 'null', 'the save has a place for Bolt');
    await page.keyboard.press('Escape');
    await until(() => !!document.querySelector('.ch2-menu [data-act="mem"]:not([hidden])'), null, 'the row in the menu');
    await lw(() => document.querySelector('.ch2-menu [data-act="mem"]').click());
    const titles = await lw(() => [...document.querySelectorAll('.ch2-memos button')].map((b) => b.textContent));
    must(titles.join() === '灯りの部屋,あと3日', 'the menu lists the seen movies by name');
    await lw(() => document.querySelector('.ch2-memos button').click());
    await until(() => window.__lw.movie().id === 'ch1-A' && window.__lw.movie().cabin, null, 'movie A again');
    must((await movie()).canSkip, 'and it may be skipped at once');
    await page.keyboard.press('Escape'); // a pause inside it
    await until(() => !document.querySelector('.ch2-menu').hidden, null, 'the pause in the movie');
    await page.waitForTimeout(4000);
    await page.keyboard.press('Escape');
    await until(() => document.querySelector('.ch2-menu').hidden, null, 'the movie goes on');
    await leaveScene(page, () => !window.__lw.movie().id);
    await inPlay(3);
    const after = await lw(() => ({ doc: JSON.stringify(window.__lw.saveDoc().ch1.B), el: window.__lw.saveDoc().ch1.el, tau: window.__lw.saveDoc().ch1.tau, yaw: window.__lw.bolt().yaw, pos: window.__lw.S().p, seen: window.__lw.movie().seen }));
    must(after.el > before.el - 0.05 && after.el < before.el + 4, `the puzzle's clock stood still meanwhile, pause and all (${before.el.toFixed(1)} -> ${after.el.toFixed(1)} s)`);
    before.el = after.el;
    must(JSON.stringify(after) === JSON.stringify(before), 'the game is as it was');
    must(!(await page.$('.goal .recap:not([hidden])')), 'no summary after watching again');
  },
  async held() {
    // watched again with the last part in his arms: it is not in the old pictures, and he has it afterwards
    await from(4, false, { seen: ['ch1-A', 'ch1-B', 'ch1-C'] }, { matched: true, found: true, carry: true });
    await inPlay(4);
    await until(() => window.__lw.movie().carries, null, 'the part in his arms');
    await lw(() => window.__lw.recall('ch1-C'));
    await until(() => window.__lw.movie().id === 'ch1-C' && window.__lw.movie().name.on, null, 'the name, again');
    must(!(await movie()).carries, 'the part he carries by now is not in movie C');
    await leaveScene(page, () => !window.__lw.movie().id);
    await inPlay(4);
    must((await movie()).carries && (await lw(() => window.__lw.S().carry)), 'and he carries it on afterwards');
    // on his basket: in the movie he has it off his back, and it lies there again with the first picture after it
    await lw(() => window.__lw.setTools({ basket: 2 }));
    await until(() => window.__lw.bonds().strapped && Math.hypot(window.__lw.bonds().part.x, window.__lw.bonds().part.z) > 0.5, null, 'the part on his basket');
    await until((x) => window.__lw.frames >= x, (await lw(() => window.__lw.frames)) + 14, 'it has come to rest there');
    const at = await lw(() => window.__lw.bonds().part);
    await lw(() => window.__lw.recall('ch1-C'));
    await until(() => window.__lw.movie().id === 'ch1-C' && window.__lw.movie().name.on, null, 'the name, once more');
    must(!(await movie()).carries, 'nor is it there from his basket');
    await lw((at) => {
      const far = (window.__far = []), see = () => { const l = window.__lw, p = l.bonds().part; if (!l.movie().id && l.S().phase === 'play') far.push(Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z)); if (far.length < 12) requestAnimationFrame(see); };
      see();
    }, at);
    await leaveScene(page, () => !window.__lw.movie().id);
    await until(() => window.__far.length > 11, null, 'a dozen pictures');
    const far = await lw(() => Math.max(...window.__far.slice(1)));
    must(far < 0.3, `and it lies on it again at once (${far.toFixed(2)} m off at most)`);
  },
  async away() {
    // the page is closed in the middle of a movie watched again
    await from(3, false, { seen: ['ch1-A', 'ch1-B'] });
    await inPlay(3);
    await until(() => window.__lw.movie().pack === 'ready', null, 'the cabin');
    await lw(() => window.__lw.recall('ch1-A'));
    await until(() => window.__lw.movie().cabin && window.__lw.movie().lamps === 6, null, 'the middle of the movie');
    await resume();
    await inPlay(3);
    const s = await lw(() => ({ p: window.__lw.S().p, found: window.__lw.S().found, reward: !document.querySelector('#reward').hidden }));
    must(s.p === 3 && !s.found && !s.reward, 'puzzle 3 goes on, unsolved, without a reward');
  },
  async end() {
    await from(4, true, { seen: [] });
    await next();
    await until(() => window.__lw.ch2().on === 'rest', null, 'chapter 2 after the last reward');
    must(await page.isHidden('#end'), 'no card between the two chapters');
    // the last card, over the crater: the same movies, and the one of chapter 2 once it has been seen
    await lw(() => window.__lw.goCh2('end', true));
    await until(() => window.__lw.S().phase === 'end' && !document.querySelector('#end').hidden, null, 'the last card');
    const names = await lw(() => [...document.querySelectorAll('.card.calm [data-memory]')].map((b) => b.textContent).join());
    must(names === '灯りの部屋,あと3日,下の字', 'the last card offers the movies: ' + names);
    await lw(() => document.querySelector('.card.calm [data-memory]').click());
    await until(() => window.__lw.movie().id === 'ch1-A' && window.__lw.movie().cabin, null, 'movie A from the last card');
    must(await page.isHidden('#end'), 'the card is away meanwhile');
    await leaveScene(page, () => !window.__lw.movie().id);
    must((await page.isVisible('#end')) && (await lw(() => window.__lw.S().phase)) === 'end', 'and it is back afterwards');
  },
  async past() {
    await from(3, false, { seen: [] });
    await inPlay(3);
    await page.waitForTimeout(3000);
    must(!(await movie()).id, 'a save already past a movie does not start it');
    await page.keyboard.press('Escape');
    await until(() => !!document.querySelector('.ch2-menu'), null, 'the menu');
    await until(() => !!document.querySelector('.ch2-menu [data-act="mem"]:not([hidden])'), null, 'the row in the menu');
    await lw(() => document.querySelector('.ch2-menu [data-act="mem"]').click());
    must((await lw(() => document.querySelectorAll('.ch2-memos button').length)) === 2, 'but the menu offers what this save has gone past');
  },
  async late() {
    await page.route('**/cabin-*.glb', (r) => r.abort());
    await from(1, true);
    await next(false);
    await until(() => window.__lw.movie().id === 'ch1-A', null, 'movie A');
    await until(() => document.querySelector('.mv-word')?.classList.contains('on'), null, 'its words in the dark');
    must(!(await movie()).cabin, 'without the cabin the movie tells itself in words');
    await inGather(page, 2);
    must((await movie()).seen.includes('ch1-A'), 'and the story goes on');
    await from(2, true);
    await next(false);
    await watchSpace();
    await until(() => document.querySelector('.mv-word')?.classList.contains('on'), null, 'the words of movie B in the dark');
    await inGather(page, 3);
    must((await lw(() => window.__shots.join())) === 'B0,B2,B5,L1,L2,L3,L4,L5,alone,L6', 'without the cabin movie B still shows what happened outside, and how her memory was damaged');
    await page.unroute('**/cabin-*.glb');
  },
};
try {
  await load();
  await lw(() => { localStorage.clear(); document.querySelector('#start').click(); });
  await until(() => !document.querySelector('#skip').hidden, null, 'the opening');
  await lw(() => document.querySelector('#skip').click());
  await until(() => window.__lw.S().phase === 'play', null, 'play');
  fresh = await lw(() => window.__lw.saveDoc());
  for (const [name, run] of Object.entries(parts)) {
    if (ONLY && !ONLY.includes(name)) continue;
    log('part:', name);
    await run();
  }
  if (errors.length) throw new Error('page errors: ' + errors.join('; '));
  log('PASS: the movies play, skip, survive a reload and come back');
} catch (e) {
  log('FAIL:', e.message, JSON.stringify(await movie().catch(() => null)), errors.join('; '));
  process.exitCode = 1;
}
await browser.close();
