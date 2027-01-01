// 2-4 from the ship to the rim of the crater, played with thumbs on the glass, on a clock that is moved on by hand (clock.mjs).
// LW_RUN=skilled: up the hill, the relay, along the groove, over the trench, the last look back. LW_RUN=lost: every wrong try with the
// relay once (on the plain, in the saddle, from a jump, on the hill's side). LW_RUN=astray: the bright gully, round the stone, down in the
// trench. In both the page is loaded anew in every row of the table of saves. LW_RUN=skip: every watched scene left after half a second must end as the watched one.
// LW_RUN=trench: he falls in at several places and is out again with one jump, on either side; what she says there is true.
// None: all five.
//   LW_URL=http://localhost:4755/ node tests/e2e/ch2-south.mjs [folder for pictures]
// With LW_MADE=1 the feel under his boots is the debug hook's made-up one.
import fs from 'node:fs';
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL = process.env.LW_URL || 'http://localhost:4173/', shots = process.argv[2], only = process.env.LW_RUN;
if (shots) fs.mkdirSync(shots, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [], failed = [];

async function run(name, play) {
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
  await ctx.addInitScript(heldClock);
  let page, cdp, secs = 0, pics = 0, finger = null, now = null;
  const said = [];
  const t = {
    get s() { return now; }, said,
    ok(yes, what) { if (!yes) throw new Error(`not so: ${what} ${JSON.stringify(now)}`); console.log(`  ${name.padEnd(7)} ${secs.toFixed(0).padStart(4)} s  ${what}`); },
    async open(q, button = '#start') {
      await page?.close();
      page = await ctx.newPage();
      cdp = await ctx.newCDPSession(page);
      finger = null;
      page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
      page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${name}: ${m.text().slice(0, 300)}`));
      await page.goto(URL + q, { timeout: 120000 });
      await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 240000, polling: 100 });
      await page.evaluate(() => { window.__film.hold(); window.__film.timers = true; });
      if (process.env.LW_MADE) await page.evaluate(() => window.__lw.southFit(true));
      await page.evaluate((s) => document.querySelector(s).click(), button);
      await t.until((s) => s.on === true || s.over, 'the south is on', 30);
    },
    /** As if the page had been closed and he goes on: the same address, 「つづきから」. */
    async again() {
      await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); });
      await t.open(address, '#continue');
    },
    /** n steps of 1/20 s, all worked out, only the last one drawn if asked for. */
    async step(n = 1, draw = false) {
      secs += n / 20;
      now = await page.evaluate(async ([n, draw]) => {
        const lines = [];
        for (let i = 0; i < n; i++) {
          window.__film.blind = !(draw && i === n - 1);
          window.__film.step(50);
          for (let k = 0; k < 8; k++) await 0;
          const l = document.querySelector('#sub').textContent;
          if (l && l !== lines.at(-1)) lines.push(l);
        }
        const c = window.__lw.ch2();
        return { ...window.__lw.south(), over: c.at === 'dark', phase: c.phase, goal: document.querySelector('#goalT').textContent, act: document.querySelector('#tAct').textContent, watch: document.querySelector('#stage').classList.contains('watch'), toast: document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent, ask: !document.querySelector('#ask').hidden, card: [...document.querySelectorAll('.c2-lamps i')].map((e) => +e.classList.contains('on')).join(''), photo: !!document.querySelector('.c2-photo'), lines };
      }, [n, draw]);
      for (const l of now.lines) if (said.length && l.startsWith(said.at(-1))) said[said.length - 1] = l; else if (l !== said.at(-1)) said.push(l);
      return now;
    },
    async until(f, what, most = 30, n = 2) { for (let i = 0; i < (most * 20) / n; i++) { const s = await t.step(n); if (f(s)) return s; } throw new Error(`waited too long: ${what} ${JSON.stringify(now)}`); },
    async shot(what) {
      if (!shots) return;
      await page.evaluate(() => { const g = document.querySelector('#gl'), c = document.createElement('canvas'); c.id = 'copy'; c.width = g.width; c.height = g.height; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; window.__film.blind = false; window.__film.step(16); c.getContext('2d').drawImage(g, 0, 0); g.after(c); });
      await page.screenshot({ path: `${shots}/${name}-${String(++pics).padStart(2, '0')}-${what}.png`, timeout: 120000 });
      const cost = await page.evaluate(() => { document.querySelector('#copy').remove(); window.__film.blind = false; const g = window.__lw.gfx(); return [g.tris, g.calls]; });
      console.log(`  ${name.padEnd(7)}         ${what}: ${Math.round(cost[0] / 1000)}k triangles, ${cost[1]} calls`);
      if (cost[0] > 300000 || cost[1] > 120) failed.push(`${name}: ${what} costs ${cost}`);
    },
    // ---- his thumbs
    async stick(x, y) {
      if (!x && !y) {
        if (finger) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        finger = null;
        return;
      }
      const m = await page.evaluate(() => { const r = document.querySelector('#joy').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      if (!finger) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...m, id: 1 }] });
      finger = { x: m.x + x * 46, y: m.y - y * 46, id: 1 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [finger] });
    },
    async tap(id, at = null) {
      const held = finger;
      if (held) await t.stick(0, 0);
      const p = at ?? await page.evaluate((id) => { const r = document.querySelector(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, id);
      await page.touchscreen.tap(p.x, p.y);
      await t.step(1);
    },
    /** He goes there: the view turns to it, the stick is pushed ahead. Gives false if `stop` ended it. */
    async go(x, z, near = 0.7, stop = null) {
      let best = 1e9, stuck = 0;
      await t.stick(0, 1);
      for (;;) {
        const d = Math.hypot(x - now.bolt[0], z - now.bolt[2]);
        if (d < near) break;
        if (stop?.(now)) { await t.stick(0, 0); return false; }
        if (d < best - 0.05) ((best = d), (stuck = 0));
        else if (++stuck === 12 || stuck === 36) await t.jump(); // something is in his way: he jumps, as anybody would
        else if (stuck > 60) throw new Error(`does not get to ${x}, ${z} ${JSON.stringify(now.bolt)}`);
        await page.evaluate((y) => window.__lw.cam({ yaw: y }), Math.atan2(now.bolt[0] - x, now.bolt[2] - z));
        await t.step(2);
      }
      await t.stick(0, 0);
      await t.step(3);
      return true;
    },
    jump: () => page.evaluate(() => document.querySelector('#tJump').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))),
    async along(pts, stop) { for (const [x, z] of pts) if (!(await t.go(x, z, 1, stop))) return false; return true; },
    ways: (row) => page.evaluate((r) => window.__lw.southWay(r), row),
    /** Leaves the watched scene: a touch, then the word. */
    async leave() {
      await t.tap('', { x: 300, y: 200 });
      await t.step(14);
      await t.tap('#leave');
      await t.step(4);
    },
    page: () => page,
  };
  let address = '';
  t.start = (q) => ((address = q), t.open(q));
  const t0 = Date.now();
  try {
    await play(t);
    console.log(`  ${name}: ${secs.toFixed(0)} s of play in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  } catch (e) {
    failed.push(`${name}: ${e.message}`);
    await t.shot('fail').catch(() => {});
  }
  await ctx.close();
}
const HILL = [18, 109], WAY = ['あなたの記録、どこも、こわれてなかったわ。', '……でも、場所の分からない写真が、1枚だけ。', '『となりの船』って、わたしのことね。……わたし、何をあげたのかしら。', '水があれば、燃料は作れるの。……氷があるのは、南。', '行ってみましょうか。……何を引きずったあとなのか、わたしも知りたい。'];
const flat = (l) => l.map((s) => s.replace(/\s/g, '')).join('');
const spoken = (t, w) => flat(t.said).includes(w.replace(/\s/g, ''));
const south = (t) => t.s.on === true && t.s.phase === 'play' && !t.s.watch;
/** Through the gap beside the ridge, as he went then. */
const saddle = (plain) => plain.filter((p, i) => p[1] > 114 && i % 2 === 0);
/** From the mast on his back up to the hill. */
const up = async (t) => { await t.go(-14, 60, 2); await t.go(-12, 100, 2); await t.go(6, 112, 1.5); await t.go(...HILL); };
/** Along his own old way out from the mouth to the trench, over it, and on to the rim. */
async function down(t, pics = false) {
  const [plain, first, second] = await t.ways('out');
  await t.along([...(t.s.bolt[2] < 126 ? saddle(plain) : []), ...first.filter((p, i) => i % 2 === 0 && p[1] > Math.max(131, t.s.bolt[2] - 2) && p[1] < 189)]);
  t.ok(t.s.kept.spot === 'trench', 'before the trench');
  if (pics) await t.shot('trench');
  // he runs up and jumps
  const v = second[1];
  await t.page().evaluate((y) => window.__lw.cam({ yaw: y }), Math.atan2(t.s.bolt[0] - v[0], t.s.bolt[2] - v[1]));
  await t.stick(0, 1);
  await t.step(8);
  await t.jump();
  await t.until((s) => !s.ground, 'he jumps', 2, 1);
  await t.until((s) => s.ground, 'he lands', 6);
  await t.stick(0, 0);
  t.ok(t.s.bolt[2] > 200.5, 'over the trench in one jump');
  // whoever closes the page right after the landing does not have to jump again
  await t.step(2);
  const spot = await t.page().evaluate(() => { window.dispatchEvent(new Event('pagehide')); const all = [localStorage, sessionStorage].flatMap((s) => Object.keys(s).filter((k) => k.includes('lw-save-v2')).map((k) => s.getItem(k))); return all.map((x) => JSON.parse(x).puzzles?.['c2-trail']?.data?.spot).find(Boolean) ?? all.length; });
  t.ok(spot === 'over', `closed right after the landing at z ${t.s.bolt[2].toFixed(1)}: kept is ${spot}`);
}
const spoke = (t) => WAY.map((w) => spoken(t, w));

if (!only || only === 'skilled') await run('skilled', async (t) => {
  await t.start('?tier=phone&from=south');
  await t.until((s) => s.watch, 'he is watched', 3, 1);
  await t.step(14, true);
  await t.shot('takes-it');
  await t.until((s) => s.mast === 'back' && south(t), 'the mast is on his back', 5);
  await t.step(4);
  t.ok(t.s.card === '100' && t.s.act === '立ててみる', 'one lamp of three, and the button asks to try');
  await up(t);
  t.ok(t.s.card === '111' && t.s.act === '立てる', 'three lamps on top of the hill');
  await t.shot('hill');
  await t.tap('#tAct');
  t.ok(t.s.mast === 'right', 'the press does what the word said');
  await t.until((s) => s.t > 0 && spoken(t, '届いた。'), 'she is heard', 45);
  await t.shot('reached');
  t.ok(spoke(t).every(Boolean), 'all five lines first, whatever his pace');
  const all = flat(t.said);
  t.ok(all.indexOf('行ってみましょうか') < all.indexOf('届いた。'), 'in the order of the script');
  await t.until((s) => s.mast === 'stood' && south(t), 'he has the stick again', 8);
  await t.step(25, true);
  await t.shot('hill-after');
  const [plain, first] = await t.ways('out');
  await t.along([...saddle(plain), ...first.filter((p) => p[1] > 131 && p[1] < 147).filter((_, i) => i % 2 === 0)]);
  await t.step(1, true);
  await t.shot('fork');
  await t.along(first.filter((p) => p[1] > 147 && p[1] < 168).filter((_, i) => i % 2 === 0));
  await t.step(1, true);
  await t.shot('slit');
  if (process.env.LW_MADE || t.s.fit.row) t.ok(t.s.haul === 1 && t.s.trail.steps > 5, `the groove is heard, and ${t.s.trail.steps} steps fell into prints`);
  await down(t, true);
  await t.go(-26, 217, 1);
  await t.go(-23.5, 231, 1);
  await t.step(24, true);
  await t.shot('two-rows');
  t.ok(spoken(t, '……帰りだけ、歩幅が'), 'she sees the small steps');
  await t.go(-20.5, 238.3, 0.4, (s) => s.watch);
  await t.until((s) => s.step === 'scene', 'the last look', 4);
  await t.until(() => spoken(t, 'わたしは、暗いの平気よ。'), 'she is not afraid', 8);
  await t.shot('edge');
  await t.step(120, true);
  await t.shot('look-back');
  await t.until((s) => s.over, 'the crater is next', 14);
  t.ok(spoken(t, '……帰りだけ、歩幅が、こんなに小さい。'), 'and it is dark');
});

if (!only || only === 'lost') await run('lost', async (t) => {
  await t.start('?tier=phone&from=south');
  await t.until((s) => s.mast === 'back' && south(t), 'the mast is on his back', 6);
  await t.step(4);
  const attempt = async (lamps, what) => {
    t.ok(t.s.card === lamps && t.s.act === '立ててみる', `${what}: ${lamps}`);
    const tries = t.s.kept.tries;
    await t.tap('#tAct');
    t.ok(t.s.mast === 'try' && t.s.kept.tries === tries + 1, 'he tries');
    await t.step(28, true);
    await t.shot('try-' + lamps);
    await t.until((s) => s.mast === 'back', 'it goes back on his back by itself', 3);
    t.ok(south(t), 'and nothing else happens');
  };
  await t.go(10, 30, 1.5);
  await attempt('100', 'on the plain');
  await t.until((s) => s.kept.line >= 2, 'two lines', 25);
  t.ok(!!t.s.goal && t.s.kept.line < 5, 'the goal stands with the button, before she has said all');
  await t.step(6, true);
  await t.shot('photo');
  const left = t.s.bolt;
  await t.again();
  t.ok(t.s.mast === 'back' && t.s.kept.line >= 2 && Math.hypot(t.s.bolt[0] - left[0], t.s.bolt[2] - left[2]) < 1.5, 'loaded on the way: the mast on his back, where he was, her lines not from the beginning');
  await t.go(12, 40, 2);
  await t.until((s) => s.kept.line === 5, 'the rest of her lines', 40);
  t.ok(!!t.s.goal, 'the goal stands');
  // into the saddle the natural way
  const [plain] = await t.ways('out');
  await t.along(plain.filter((p, i) => p[1] > 60 && p[1] < 114 && i % 4 === 0));
  const seen = new Set();
  for (const p of plain.filter((p) => p[1] >= 110 && p[1] < 122)) { await t.go(...p, 0.6); seen.add(t.s.card); }
  t.ok([...seen].some((c) => c[0] === '0' && c[1] === '1'), `over the saddle one goes out and one comes on: ${[...seen]}`);
  const s118 = plain.reduce((a, p) => (Math.abs(p[1] - 118) < Math.abs(a[1] - 118) ? p : a));
  await t.go(...s118, 0.5);
  await attempt(t.s.card, 'in the saddle');
  let most = 0;
  await t.jump();
  for (let i = 0; i < 60; i++) { await t.step(1); most = Math.max(most, t.s.sees.n); if (i === 16) t.ok(!t.s.ground && t.s.offer === null, 'in the air nothing is offered'); if (t.s.ground && i > 20) break; }
  t.ok(most >= 2 && t.s.kept.jumped, `at the top of the jump ${most} lamps`);
  await t.go(18, 103, 0.8);
  await t.until((s) => s.ground && s.act === '立ててみる', 'he is down from his jump', 4, 1);
  await attempt('101', 'on the side of the hill');
  // the edge of her voice
  await t.go(43, 130, 1, (s) => s.toast !== '').catch(() => {});
  t.ok(/通信/.test(t.s.toast), 'the edge of her voice');
  await t.go(...HILL);
  await t.tap('#tAct');
  await t.until((s) => s.mast === 'stood' && south(t), 'the relay stands', 20);
  await t.again();
  t.ok(t.s.mast === 'stood' && t.s.bolt[2] < 120 && !t.s.photo, 'loaded: beside the mast');
  // and now it reaches him: straight on from the mast, the stick ahead and no eye for the way, and then on each side into the hill and the walls
  const word = [], mast = [t.s.bolt[0], t.s.bolt[2]], ahead = async (secs) => { await t.stick(0, 1); for (let i = 0; i < secs * 10; i++) { await t.step(2); if (t.s.toast) word.push(t.s.toast + ' ' + t.s.bolt); } await t.stick(0, 0); };
  await ahead(15);
  t.ok(!word.length, `15 s straight on from the relay, to ${t.s.bolt[0].toFixed(0)}, ${t.s.bolt[2].toFixed(0)}: no word of an edge ${word[0] ?? ''}`);
  t.ok(Math.hypot(t.s.bolt[0] - mast[0], t.s.bolt[2] - mast[1]) > 8, 'and he has come some way');
  for (const [x, z] of [[2, 132], [20, 126], [50, 130], [-30, 116]]) {
    await t.page().evaluate(([x, z, at]) => { window.__lw.teleport(...at); window.__lw.cam({ yaw: Math.atan2(at[0] - x, at[1] - z) }); }, [x, z, mast]);
    await ahead(5);
  }
  t.ok(!word.length, `nor at the walls on either side ${word[0] ?? ''}`);
});

if (!only || only === 'astray') await run('astray', async (t) => {
  await t.start('?tier=phone&from=valley');
  await t.until(() => south(t), 'he stands', 5);
  // the wide bright way, then round the stone
  await t.along([[-9, 136], [-10, 148], [2, 152.5], [14, 152]]);
  await t.step(1, true);
  await t.shot('gully');
  t.ok(t.s.haul === 0, 'no string on the wheels');
  await t.go(24, 151, 1).then(() => { throw new Error('the gully leads somewhere'); }, () => {});
  await t.again();
  t.ok(t.s.kept.spot === 'mouth' && Math.hypot(t.s.bolt[0] + 8, t.s.bolt[2] - 131) < 1.5, 'loaded in the valley: at its mouth');
  const [back] = (await t.ways('back')).slice(1);
  await t.along(back.filter((p) => p[1] < 150 && p[0] < -17).slice(0, 14)).catch((e) => console.log('  round the stone:', e.message.slice(0, 90)));
  await t.step(1, true);
  await t.shot('stone');
  t.ok(t.s.haul === 0, 'no string round the stone');
  const [, first, second] = await t.ways('out');
  await t.along(first.filter((p, i) => p[1] > 150 && p[1] < 172 && i % 2 === 0));
  await t.again();
  t.ok(t.s.kept.spot === 'slit' && Math.hypot(t.s.bolt[0] + 22, t.s.bolt[2] - 161) < 1.5, 'loaded in the slit');
  await t.along(first.filter((p, i) => p[1] > 162 && p[1] < 189 && i % 2 === 0));
  await t.again();
  t.ok(t.s.kept.spot === 'trench' && Math.hypot(t.s.bolt[0] + 32, t.s.bolt[2] - 188) < 1.5, 'loaded before the trench');
  await t.go(-31, 197, 1).catch(() => {});
  t.ok(t.s.bolt[1] < 0.5, `down in the trench: ${t.s.bolt[1].toFixed(1)}`);
  await t.shot('in-the-trench');
  await t.go(-38, 187, 1.5); // the wall stops him, he jumps, as anybody would
  await down(t);
  await t.again();
  t.ok(t.s.kept.spot === 'over' && Math.hypot(t.s.bolt[0] + 30, t.s.bolt[2] - 204) < 1.5, 'loaded behind the trench');
  await t.go(second[4][0], second[4][1], 1);
  await t.go(-24.5, 231, 1);
  await t.again();
  t.ok(t.s.kept.spot === 'rim' && Math.hypot(t.s.bolt[0] + 24.5, t.s.bolt[2] - 226) < 1.5, 'loaded on the rim');
  await t.go(-20.5, 238.3, 0.4, (s) => s.watch);
  await t.until((s) => s.step === 'scene', 'the last look', 4);
  await t.step(20);
  await t.again();
  t.ok(t.s.step !== 'scene' && t.s.kept.spot === 'rim', 'loaded in the last scene: it is still before him');
});

if (!only || only === 'trench') await run('trench', async (t) => {
  await t.start('?tier=phone&from=trench');
  await t.until(() => south(t), 'he stands', 5);
  const face = (z) => t.page().evaluate((y) => window.__lw.cam({ yaw: y }), z > 0 ? Math.PI : 0);
  for (const x of [-49, -42, -31, -20, -10])
    for (const out of [1, -1]) {
      await t.page().evaluate((x) => window.__lw.teleport(x, 189.5), x);
      await t.step(4);
      t.ok(t.s.trail.place === 'edge' && t.s.trail.help.every((l) => l === 'ここで、跳んだのね。'), `x ${x}: before it she speaks of the jump`);
      // he walks over the edge
      await face(1);
      await t.stick(0, 1);
      await t.until((s) => s.trail.place === 'down' && s.ground, 'he falls in', 5, 1);
      t.ok(t.s.trail.help.every((l) => l.includes('出られそう')), 'down there: how he gets out');
      // the way out: the stick, and the button once, when the wall has stopped him
      await face(out);
      let was = t.s.bolt[2], secs = 0;
      const tick = async (n) => ((secs += n / 20), await t.step(n));
      await tick(8);
      for (let still = 0; still < 2; still = Math.abs(t.s.bolt[2] - was) < 0.05 ? still + 1 : 0, was = t.s.bolt[2]) { was = t.s.bolt[2]; await tick(2); if (secs > 10) throw new Error('no wall'); }
      await t.jump();
      await tick(3);
      while (!t.s.ground && secs < 10) await tick(1);
      await t.stick(0, 0);
      t.ok(secs < 10 && (out > 0 ? t.s.bolt[2] > 200.5 : t.s.bolt[2] < 192.5) && t.s.trail.place === (out > 0 ? 'over' : 'edge'), `out to the ${out > 0 ? 'south' : 'north'} with one jump, ${secs.toFixed(1)} s after the fall`);
    }
  // he stays down: the hint about jumping over does not come, the one about getting out does
  await t.page().evaluate(() => window.__lw.teleport(-30, 197));
  const n = t.said.length;
  await t.step(1000);
  t.ok(!t.said.slice(n).some((l) => l.includes('跳んだのね')) && t.said.slice(n).some((l) => l.includes('出られそう')), 'down there for 50 s she speaks of the way out only');
});

if (!only || only === 'skip') await run('skip', async (t) => {
  const like = (a, c) => Math.hypot(a.bolt[0] - c.bolt[0], a.bolt[2] - c.bolt[2]) < 0.6 && a.mast === c.mast && a.kept.mast === c.kept.mast && !!a.kept.relay === !!c.kept.relay;
  await t.start('?tier=phone&from=south');
  await t.until((s) => s.mast === 'back' && south(t), 'watched', 6);
  const took = t.s;
  await t.open('?tier=phone&from=south');
  await t.until((s) => s.watch, 'the scene', 3, 1);
  await t.step(10);
  await t.leave();
  await t.until(() => south(t), 'left', 4);
  t.ok(like(took, t.s), 'taking the mast');
  await t.until(() => spoken(t, WAY[0]), 'her first line is not lost', 12);
  const right = async (skip) => {
    await t.open('?tier=phone&from=relay');
    await t.until(() => south(t), 'he stands', 5);
    await t.go(6, 112, 1.5);
    await t.go(...HILL);
    await t.tap('#tAct');
    await t.step(10);
    if (skip) await t.leave();
    await t.until((s) => s.mast === 'stood' && south(t), 'over', 20);
    return t.s;
  };
  const w = await right(false), k = await right(true);
  t.ok(like(w, k) && k.goal === w.goal, 'the relay');
  await t.open('?tier=phone&from=rim');
  await t.until(() => south(t), 'he stands', 5);
  await t.go(-20.5, 238.3, 0.4, (s) => s.watch);
  await t.until((s) => s.step === 'scene', 'the last look', 4);
  await t.step(10);
  await t.leave();
  await t.until((s) => s.over, 'the crater is next', 3);
  t.ok(true, 'the look back');
});

await b.close();
for (const e of new Set(errors)) failed.push('error: ' + e);
for (const f of failed) console.log('FAILED ' + f);
console.log(failed.length ? 'not good' : 'all good');
process.exit(failed.length ? 1 : 0);
