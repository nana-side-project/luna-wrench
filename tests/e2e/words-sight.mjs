// What Mira says is never lost, and what stands on the picture never lies on Bolt (phone 844x390, 667x375 and a PC window).
// - lines that wait are all said, in order; a reaction cuts in at once and the line it cut short comes back; a line whose
//   moment has passed is not said; a finished line stays about three seconds, a longer one longer
// - 「ミラのことば」 in the pause menu: newest first, fits the smallest phone, kept over a reload
// - Bolt's sight: at most two circles, never on Bolt, on the panels or on the words above his head; gone while the puzzle
//   answers; the rock of puzzle 3 gets one, a part nobody has found never does, the sign of a solved puzzle does
// - the lamp's hint turns its head and throws no pool of light; only the very last hint marks the direction
// - the words above his head: clear of him, also when he hops; the line under them fills while the button is held
// - the last hint of every puzzle: looking straight at the place its circle is there, from near and far
// - a menu as puzzle 2 begins, a hidden page and running through a match: the view and the hint clock wait
// - a game left during the first words of a puzzle says the rest when it goes on
// Needs a server at LW_URL (default http://localhost:4173/). LW_SHOTS=dir saves e2e-words-*.png.
import path from 'node:path';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL = process.env.LW_URL || 'http://localhost:4173/', SHOTS = process.env.LW_SHOTS || '';
const t0 = Date.now(), errors = [], fails = [];
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const check = (ok, what) => {
  if (!ok) fails.push(what);
  log(ok ? '  check ok:' : '  CHECK FAILED:', what);
};
const browser = await chromium.launch({
  executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const SMALL = { width: 667, height: 375 };

async function open(viewport, touch) {
  const ctx = await browser.newContext({ viewport, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('[pageerror]', e.message);
  });
  const until = (fn, arg, what, timeout = 240000) =>
    page.waitForFunction(fn, arg, { timeout, polling: 50 }).catch(() => {
      throw new Error('timed out waiting for: ' + what);
    });
  const lw = (fn, arg) => page.evaluate(fn, arg);
  const frames = async (n) => {
    const f = await lw(() => window.__lw.frames);
    await until((x) => window.__lw.frames >= x, f + n, n + ' frames');
  };
  const shot = async (name) => {
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `e2e-words-${name}.png`), timeout: 120000 }).catch((e) => log('  (screenshot failed)', e.message.split('\n')[0]));
  };
  /** Stand at x, z and look at tx, tz. */
  const stand = (x, z, tx, tz) =>
    lw(([x, z, az]) => {
      window.__lw.teleport(x, z);
      window.__lw.cam({ yaw: -az, pitch: 0.2, dist: 8, fp: false, face: Math.PI - az });
    }, [x, z, Math.atan2(tx - x, -(tz - z))]);
  await page.goto(URL, { waitUntil: 'load', timeout: 240000 });
  await until(() => window.__lw && window.__lw.frames > 1, null, 'the game');
  return { ctx, page, until, lw, frames, shot, stand };
}
async function begin(P) {
  await P.lw(() => document.querySelector('#start').click());
  await P.until(() => !document.querySelector('#skip').hidden, null, 'the skip button');
  await P.lw(() => document.querySelector('#skip').click());
  await P.until(() => window.__lw.S().phase === 'play', null, 'play');
}
/** Every line that stands whole, with when it began, when it was whole and when it had gone. */
const watch = (P) =>
  P.lw(() => {
    const el = document.querySelector('#sub'), out = (window.__lines = []);
    let cur = null;
    new MutationObserver(() => {
      const t = performance.now(), who = el.dataset.who, text = el.textContent;
      if (cur && (!who || !text || !text.startsWith(cur.text.slice(0, 1)) || text.length < cur.text.length)) {
        cur.gone = t;
        cur = null;
      }
      if (who && text) {
        if (!cur) out.push((cur = { text, from: t, whole: 0, gone: 0 }));
        cur.text = text;
        if (!el.dataset.rest && !cur.whole) cur.whole = t;
        if (el.dataset.rest) cur.whole = 0;
      }
    }).observe(el, { childList: true, characterData: true, subtree: true, attributes: true });
  });
const lines = (P) => P.lw(() => window.__lines);
const quiet = (P) => P.until(() => !document.querySelector('#sub').dataset.who && !window.__lw.hints().speaking, null, 'she has finished', 300000);

try {
  const P = await open({ width: 320, height: 180 }, true); // small while only words matter: software GL is slow
  await P.lw(() => localStorage.clear());
  await begin(P);
  await P.stand(40, 40, 0, 0);
  await P.lw(() => (window.__lw.S().t0 += 1e7)); // no hint of the puzzle in between
  await watch(P);

  // ---------- lines ----------
  const [A, B2, C] = ['ひとつめの言葉。', 'ふたつめの、すこし長い言葉で、そのぶんだけ長く残るもの。', 'みっつめの言葉。'];
  await P.lw((l) => window.__lw.sayAll(l), [A, B2, C]);
  await quiet(P);
  let got = await lines(P);
  check(got.map((l) => l.text).join('|') === [A, B2, C].join('|'), 'three lines are said one after the other: ' + got.map((l) => l.text).join(' '));
  for (const l of got) log(`   ${l.text.length} characters: whole after ${(l.whole - l.from).toFixed(0)} ms, stayed ${(l.gone - l.whole).toFixed(0)} ms`);
  check(got[0].gone - got[0].whole >= 2950, 'a finished line stays about three seconds');
  check(got[1].gone - got[1].from >= 2600 + 190 * B2.length - 100 && got[1].gone - got[1].whole > got[0].gone - got[0].whole + 1000, 'a longer one longer');

  await P.lw(() => (window.__lines.length = 0));
  await P.lw((l) => window.__lw.sayAll(l), [A, C]);
  await P.until(() => document.querySelector('#sub').textContent.length > 2, null, 'the first one begins');
  const asked = await P.lw(() => (window.__lw.sayNow('……チカイ……', 140, { brief: true }), performance.now()));
  await quiet(P);
  got = await lines(P);
  const near = got.find((l) => l.text === '……チカイ……');
  check(near && near.from - asked < 500, `a reaction does not wait (${near ? (near.from - asked).toFixed(0) : '-'} ms)`);
  check(got.filter((l) => l.whole).map((l) => l.text).join('|') === ['……チカイ……', A, C].join('|'), 'the line it cut short is said again, then the next: ' + got.filter((l) => l.whole).map((l) => l.text).join(' '));

  await P.lw(() => (window.__lines.length = 0));
  await P.lw((l) => window.__lw.sayAll(l), [A, B2, C]);
  await P.lw(() => (window.__lw.S().found = true));
  await quiet(P);
  await P.lw(() => (window.__lw.S().found = false));
  got = await lines(P);
  check(got.length === 1, 'once the part is found, what waited about the search is not said: ' + got.map((l) => l.text).join(' '));

  // ---------- 「ミラのことば」 ----------
  await P.lw((l) => window.__lw.sayAll(l), ['着陸の前に、上から見えたの。うさぎ岩の、長いほうの耳の影の先に、落ちていくのが。', 'あのとき、影はまっすぐ地球を指してた。今は……向きが違う。', 'ナビコアを探しましょう。あれがあれば、帰還軌道を計算できるの。']);
  await quiet(P);
  await P.page.setViewportSize(SMALL);
  await P.frames(2);
  await P.lw(() => window.__lw.menu(true));
  check((await P.page.textContent('[data-act=words]')) === 'ロケットのことば', 'before she has said her name the button reads 「ロケットのことば」');
  await P.page.tap('[data-act=words]');
  const list = await P.lw(() => [...document.querySelectorAll('.ch2-menu-words li')].map((l) => l.textContent));
  check(list[0].startsWith('ナビコアを探し') && list[1].startsWith('あのとき') && list.includes(A) && new Set(list).size === list.length, `newest first, each once: ${list.length} lines`);
  const fit = await P.lw(() => {
    const r = document.querySelector('.ch2-menu-panel').getBoundingClientRect(), back = document.querySelector('.ch2-menu-words button').getBoundingClientRect(), li = document.querySelector('.ch2-menu-words li');
    return { in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && back.bottom <= r.bottom + 1, px: parseFloat(getComputedStyle(li).fontSize) };
  });
  check(fit.in && fit.px >= 15, `the list and its button fit in 667x375, letters ${fit.px} px`);
  await P.shot('menu-667');
  await P.lw(() => window.__lw.menu(false));
  const stored = await P.lw(() => window.__lw.saveDoc().ext.words);
  check(Array.isArray(stored) && stored.at(-1) === list[0], 'the words are in the save');
  await P.page.reload({ waitUntil: 'load' });
  await P.until(() => window.__lw && window.__lw.frames > 1, null, 'the game again');
  await P.lw(() => document.querySelector('#continue').click());
  await P.until(() => window.__lw.S().phase === 'play', null, 'continued');
  check((await P.lw(() => window.__lw.words().join('|'))) === list.join('|'), 'after a reload they are still there');

  // ---------- Bolt's sight ----------
  const HUD = ['#status', '#goal', '#photo', '#joy', '#tEye', '#tJump', '#tAct', '#tWait', '#clock', '#sub'];
  /** Watches some frames; what lay where it must not. */
  const look = async (n) => {
    const seen = new Set(), bad = new Set();
    let most = 0;
    for (let i = 0; i < n; i++) {
      await P.frames(1);
      const r = await P.lw((HUD) => {
        const st = document.querySelector('#stage').getBoundingClientRect();
        const box = (s) => {
          const e = document.querySelector(s), b = e.getBoundingClientRect();
          return b.width && !e.closest('[hidden]') && (s !== '#sub' || e.textContent) ? { x0: b.left - st.left, y0: b.top - st.top, x1: b.right - st.left, y1: b.bottom - st.top, s } : null;
        };
        return { marks: window.__lw.sight(), ...window.__lw.headWords(), hud: HUD.map(box).filter(Boolean) };
      }, HUD);
      most = Math.max(most, r.marks.length);
      const gap = (m, b) => Math.hypot(Math.max(b.x0 - m.x, m.x - b.x1, 0), Math.max(b.y0 - m.y, m.y - b.y1, 0)) - m.r;
      for (const m of r.marks) {
        seen.add(m.id);
        if (m.a < 0.15) continue; // on its way out
        if (r.bolt.there && Math.min(gap(m, r.bolt), gap(m, r.tip)) < -1) bad.add(`${m.id} on Bolt`);
        if (r.box && gap(m, r.box) < -1) bad.add(`${m.id} on the words above him`);
        for (const b of r.hud) if (Math.max(b.x0 - m.x, m.x - b.x1, b.y0 - m.y, m.y - b.y1) < 0) bad.add(`${m.id} in ${b.s}`);
      }
    }
    return { seen: [...seen], bad: [...bad], most };
  };
  const rock = await P.lw(() => window.__lw.rabbit());
  await P.lw(() => window.__lw.startP3());
  await P.stand(10, 12, rock.x + 8, rock.z);
  await P.until(() => window.__lw.sight().some((m) => m.id === 'rabbit' && m.a > 0.9 && m.text === 'うさぎ岩'), null, 'the circle round the rock', 60000);
  check(true, 'puzzle 3: a circle with 「うさぎ岩」');
  let r = await look(6);
  check(!r.bad.length && r.most <= 2, `at most two, and on nothing ${r.bad.join()}`);
  await P.until(() => !window.__lw.sight().length, null, 'the circle has gone', 60000);
  check(true, 'it leaves by itself');
  const part = await P.lw(() => window.__lw.p3().P3);
  await P.stand(part.x + 14, part.z, part.x, part.z);
  r = await look(16);
  check(!r.seen.some((id) => id !== 'rabbit'), 'nothing marks the part nobody has found: ' + (r.seen.join() || 'no circle'));

  // ---------- the lamp and the very last hint ----------
  await P.lw(() => {
    const S = window.__lw.S();
    S.waited = true;
    S.t0 -= 205000;
  });
  await P.until(() => window.__lw.S().hintLv === 3, null, 'the last hint of puzzle 3', 60000);
  await P.stand(4, 14, part.x, part.z);
  await P.until(() => window.__lw.sight().some((m) => m.id === 'lamp-way' && m.a > 0.9), null, 'the circle in the direction of the lamp', 60000);
  check((await P.lw(() => window.__lw.lampLight())) === 0, 'puzzle 3: the way is marked, and the lamp throws no pool of light');
  r = await look(20);
  check(r.seen.includes('lamp-way') && !r.bad.length && r.most <= 2, `it stays, and lies on nothing ${r.bad.join()}`);
  await P.shot('last-667');
  await P.lw(() => (window.__lw.S().matched = true));
  await P.until(() => !window.__lw.sight().length, null, 'gone once it is solved', 30000);
  check(true, 'it goes when the shadow has matched');
  // the part in his arms: where it goes (a photo that pulsed when the puzzle was solved must not keep the circle away)
  await P.lw(() => Object.assign(window.__lw.S(), { found: true, carry: true }));
  await P.stand(30, 34, 0, 0);
  await P.until(() => window.__lw.sight().some((m) => m.id === 'ship' && m.a > 0.9 && m.text === 'ロケット'), null, 'the circle round the rocket', 60000).catch(async (e) => {
    log(JSON.stringify(await P.lw(() => window.__lw.sightState())));
    throw e;
  });
  r = await look(3);
  check(!r.bad.length, `carrying: a circle with 「ロケット」, on nothing ${r.bad.join()}`);
  await P.shot('ship-667');

  // ---------- the last hint of each puzzle, looking straight at the place ----------
  await P.lw(() => window.__lw.hintSpeed('off')); // the steps are set by hand here: no line of hers in between
  for (const [w, h] of [[667, 375], [844, 390]]) {
    await P.page.setViewportSize({ width: w, height: h });
    for (const [n, lv] of [[2, 6], [3, 3], [4, 4], [1, 4]]) {
      await P.lw(([n, lv]) => {
        const S = window.__lw.S();
        if (n > 1) window.__lw[`startP${n}`]();
        else Object.assign(S, { p: 1 });
        Object.assign(S, { matched: n === 2, found: false, carry: false, waited: true, heard: true, hintLv: lv, t0: S.t0 + 1e7 });
      }, [n, lv]);
      await P.frames(2);
      // the turn puzzle 2 begins with goes on over a jump of the test: it must be over first
      if (n === 2) await P.until(() => Math.abs(window.__lw.lookAz() - 330) < 0.5, null, 'the first turn of puzzle 2', 60000);
      const g = await P.lw(() => window.__lw.lastHint()), L = Math.hypot(g.x, g.z), at = [[4, 8], [-4, 4.5]];
      for (const d of [45, 20]) if (d < L - 7) at.push([g.x - (g.x / L) * d, g.z - (g.z / L) * d]);
      const none = [], bad = new Set(), behind = [];
      const seen = (ms) => P.until(() => window.__lw.sight().some((m) => m.id === 'lamp-way' && m.a > 0.9), null, 'the circle', ms).then(() => true, () => false);
      for (const [x, z] of at) {
        await P.stand(x, z, g.x, g.z);
if (!(await seen(20000))) {
          // behind the ship nothing is framed: it would mark the ship. A few steps to one side it must be there
          const hid = Math.hypot(x, z) < 12 && (await P.lw(() => window.__lw.sightState().things.find((t) => t.id === 'lamp-way').blocked)), D = Math.hypot(g.x - x, g.z - z);
          let ok = false;
          for (const k of hid ? [7, -7] : []) {
            if (ok) break;
            await P.stand(x - ((g.z - z) / D) * k, z + ((g.x - x) / D) * k, g.x, g.z);
            ok = await seen(20000);
          }
          (ok ? behind : none).push(`${x.toFixed(0)},${z.toFixed(0)}`);
        }
        (await look(2)).bad.forEach((b) => bad.add(b));
      }
      check(!none.length && !bad.size, `${w}x${h}: puzzle ${n}'s last hint has its circle from ${at.length} places, on nothing ${[...none, ...bad].join(' ')}${behind.length ? `(behind the ship, so 7 m aside: ${behind.join(' ')})` : ''}`);
    }
  }

  await P.lw(() => window.__lw.hintSpeed('normal'));

  // ---------- what must wait ----------
  await P.page.setViewportSize({ width: 320, height: 180 });
  const key = (k, down) => P.lw(([k, down]) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k, code: 'Key' + k.toUpperCase(), bubbles: true })), [k, down]);
  await P.lw(() => window.__lw.teleport(-5, 4));
  await P.frames(1);
  await P.lw(() => (window.__lw.startP2(), window.__lw.menu(true)));
  await P.page.waitForTimeout(4000);
  const turn = await P.lw(
    () =>
      new Promise((res) => {
        const out = [], t0 = performance.now(), step = () => (out.push(window.__lw.lookAz()), performance.now() - t0 < 6500 ? requestAnimationFrame(step) : res(out));
        window.__lw.menu(false);
        step();
      }),
  );
  const off = (a) => Math.abs(((a - 34 + 540) % 360) - 180);
  check(off(turn[0]) < 3 && off(turn.at(-1)) > 60 && turn.every((a, i) => !i || off(a) >= off(turn[i - 1]) - 0.5), `the menu as puzzle 2 begins: then one calm turn (${turn[0].toFixed(0)} to ${turn.at(-1).toFixed(0)})`);
  const slept = await P.lw(async () => {
    const S = window.__lw.S(), set = (on) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => on });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    const t0 = S.t0;
    set(true);
    await new Promise((r) => setTimeout(r, 3000));
    set(false);
    return S.t0 - t0;
  });
  check(slept > 2900 && slept < 4500, `three seconds behind another app count for no hint (${slept.toFixed(0)} ms taken off)`);
  // he runs as the shadow matches: the view, which steers him, turns only once he stands
  await P.lw(() => window.__lw.startP3());
  const p3 = await P.lw(() => window.__lw.p3());
  await P.stand(10, 12, 20 - p3.P3.x, 24 - p3.P3.z);
  await P.lw((t) => window.__lw.setSun(t), p3.tau3 - 0.012);
  await P.frames(3);
  await key('q', true);
  await P.until((t) => Math.abs(window.__lw.p3().tau - t) < 0.006, p3.tau3, 'the moment', 60000);
  await key('q', false);
  await P.until(() => window.__lw.S().matched, null, 'the shadow matches', 30000);
  await key('w', true);
  await P.until(() => window.__lw.bolt().v > 1, null, 'he runs', 20000);
  const az0 = await P.lw(() => window.__lw.lookAz());
  await P.page.waitForTimeout(3500);
  const swung = Math.abs(((await P.lw(() => window.__lw.lookAz())) - az0 + 540) % 360 - 180);
  await key('w', false);
  check(swung < 12, `running through a match he keeps his way (the view turned ${swung.toFixed(0)} degrees)`);
  await P.until((a) => Math.abs(((window.__lw.lookAz() - a + 540) % 360) - 180) > 20, az0, 'the view comes round to the screen that answers', 30000);
  check(true, 'and when he stands it comes round');
  // the first words of a puzzle, left in the middle
  await P.lw(() => window.__lw.startP4());
  await P.until(() => window.__lw.words()[0]?.startsWith('『うちへ』'), null, 'her first line of puzzle 4', 60000);
  await P.page.reload({ waitUntil: 'load' });
  await P.until(() => window.__lw && window.__lw.frames > 1, null, 'the game again');
  await P.lw(() => document.querySelector('#continue').click());
  await P.until(() => window.__lw.words()[0]?.startsWith('すごく寒くて') && window.__lw.words()[1]?.startsWith('どこにあるのか'), null, 'the rest of her first words', 120000);
  check((await P.lw(() => window.__lw.words().filter((l) => l.startsWith('『うちへ』')).length)) === 1, 'a game left during her first words: she says the rest, and nothing twice');
  await P.ctx.close();

  // ---------- puzzle 1, and the words above his head, in a PC window and on a phone ----------
  for (const [w, h, touch] of [[844, 390, true], [960, 540, false]]) {
    const Q = await open({ width: w, height: h }, touch);
    await Q.lw(() => localStorage.clear());
    await begin(Q);
    if (touch) {
      await Q.lw(() => (window.__lw.S().t0 -= 165000));
      await Q.until(() => window.__lw.S().hintLv === 3, null, "the lamp's hint of puzzle 1", 60000);
      const at = await Q.lw(() => [window.__lw.lampAt(), window.__lw.lastHint()]);
      check(!!at[0] && at[1] === null, 'puzzle 1: at 「ライトミテ」 only the lamp turns');
      await Q.lw(() => (window.__lw.S().t0 -= 70000));
      await Q.until(() => window.__lw.S().hintLv === 4, null, 'the last hint of puzzle 1', 60000);
      check((await Q.lw(() => window.__lw.lastHint())) !== null, 'the very last hint marks the way');
    }
    const clear = async (what) => {
      const { box, bolt, tip } = await Q.lw(() => window.__lw.headWords()), out = await Q.lw(() => window.__lw.boltOut());
      check(out.px < 4 && out.tall > 2, `${w}x${h}: his box holds all that is drawn of him (${out.px.toFixed(1)} px out, ${out.tall.toFixed(2)} m tall)`);
      check(!!box && box.y1 <= Math.min(bolt.y0, tip.y0) && box.y0 >= 0, `${w}x${h}: ${what} above his head (${box ? `y ${box.y0.toFixed(0)}-${box.y1.toFixed(0)}` : 'none'}, his head at ${bolt.y0.toFixed(0)})`);
    };
    await quiet(Q);
    await Q.stand(1.6, 6.2, 0, 0);
    await Q.until(() => window.__lw.headWords().box && document.querySelector('#promptT').textContent.includes('の声を聞く'), null, 'the talk words');
    await Q.frames(4);
    await clear('「の声を聞く」');
    await Q.shot(`talk-${w}`);
    // digging: the line under the words fills
    await Q.stand(60, 50, 0, 0);
    await Q.frames(3);
    await Q.lw(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE', bubbles: true })));
    await Q.until(() => !document.querySelector('#ring').hidden && parseFloat(document.querySelector('#ring').style.getPropertyValue('--p')) > 0, null, 'the hold', 30000);
    const ring = await Q.lw(() => {
      const r = document.querySelector('#ring').getBoundingClientRect(), p = document.querySelector('#prompt').getBoundingClientRect();
      return { h: r.height, inside: r.top >= p.top && r.bottom <= p.bottom + 1 };
    });
    check(ring.h <= 3 && ring.inside, `${w}x${h}: the hold is a thin line under the words`);
    await Q.lw(() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'e', code: 'KeyE', bubbles: true })));
    // a hop: the words rise with him or wait, and never lie on him
    await Q.stand(1.6, 6.2, 0, 0);
    let on = 0, seen = 0;
    await Q.lw(() => window.__lw.hop());
    for (let i = 0; i < 6; i++) {
      await Q.frames(1);
      const { box, bolt, tip } = await Q.lw(() => window.__lw.headWords());
      if (box) seen++;
      if (box && box.y1 > tip.y0 && box.x0 < tip.x1 && box.x1 > tip.x0) on++;
      else if (box && bolt.there && box.y1 > bolt.y0 && box.x0 < bolt.x1 && box.x1 > bolt.x0) on++;
    }
    check(!on && seen > 0, `${w}x${h}: in a hop the words never lie on him, and are there (${seen} of 6 frames)`);
    if (touch) {
      // solved: what he notices is framed as well, and the lamp has nothing more to point at
      const v = await Q.lw(() => window.__lw.view());
      await Q.stand(v.x, v.z, v.x + 8, v.z - 30);
      await Q.until(() => window.__lw.S().matched, null, 'the photo matches');
      await Q.until(() => window.__lw.sight().some((m) => m.id === 'noticed' && m.a > 0.9 && m.text === 'ポンプの管'), null, 'the circle round the pipe', 90000).catch(async (e) => {
        log(JSON.stringify(await Q.lw(() => window.__lw.sightState())));
        throw e;
      });
      await Q.until(() => window.__lw.lampLight() > 0, null, 'the lamp is back at rest', 30000);
      check((await Q.lw(() => window.__lw.sight().length)) === 1, 'puzzle 1 solved: one circle, round the pipe he has noticed, and the lamp is back at rest');
      await Q.shot('pipe-844');
      // puzzle 2 begins: the view is on the windows that call, then comes round to the signal
      await Q.lw(() => window.__lw.teleport(-5, 4));
      await Q.frames(1);
      const az = await Q.lw(() => (window.__lw.startP2(), window.__lw.lookAz()));
      check(Math.abs(az - 34) < 3, `puzzle 2 begins with the ship in view (azimuth ${az.toFixed(0)})`);
      await Q.until(() => Math.abs(window.__lw.lookAz() - 330) < 1, null, 'the view comes round to the signal', 60000);
      check(true, 'and comes round to the signal');
      // puzzle 4: the sparks where the igniter answers
      await Q.until(() => !window.__lw.sightState().things.find((t) => t.id === 'noticed').shown, null, 'he has forgotten the pipe', 60000);
      await Q.lw(() => window.__lw.startP4());
      const p4 = await Q.lw(() => window.__lw.p4());
      await Q.stand(p4.Z4.x, p4.Z4.z + 4, p4.P4.x, p4.P4.z);
      await Q.until(() => window.__lw.sight().some((m) => m.id === 'noticed' && m.a > 0.9 && m.text === '火花'), null, 'the circle round the sparks', 90000);
      check(true, 'puzzle 4 solved: the view comes aside, and the sparks get a circle');
      await Q.shot('sparks-844');
    }
    await Q.ctx.close();
  }
} catch (e) {
  fails.push(e.message);
  console.log('ERROR', e.message);
}
await browser.close();
for (const e of errors) fails.push('page error: ' + e);
console.log(fails.length ? `\n${fails.length} FAILED:\n- ${fails.join('\n- ')}` : '\nall words and sight checks passed');
process.exit(fails.length ? 1 : 0);
