// What Mira says to a player who is lost in puzzle 2 (game/lost.ts), minute after minute, with the real game on a clock
// moved by hand (clock.mjs): that jumping helps, about 21 s after he can act; then, step by step, more; at the end one of
// these again now and then. Nothing for whoever has heard it, walks there, is at the bench or in the menu, or has chosen
// 「なし」. Asking her, a ball that passes the signal on, and a game left in the middle agree with it. On a phone and a PC.
// Then puzzles 1, 3 and 4: no silence of minutes after their last step.
//   LW_URL=http://localhost:4173/ [LW_SHOTS=dir] node tests/e2e/hints.mjs
import { heldClock } from './clock.mjs';
import { askNext } from './gather-helper.mjs';

const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', shots = process.env.LW_SHOTS, SLOW = 240000;
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let page, failed = 0;
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const check = (ok, what, more = '') => { if (!ok) failed++; log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(more)); };
const L = (fn, arg) => page.evaluate(fn, arg);
const at = (fn, arg, what) => page.waitForFunction(fn, arg, { timeout: SLOW, polling: 50 }).catch(() => { throw new Error('timed out waiting for: ' + what); });

async function open(touch) {
  const ctx = await browser.newContext({ viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: touch, isMobile: touch, reducedMotion: 'no-preference' });
  await ctx.addInitScript(heldClock);
  page = await ctx.newPage();
  page.on('pageerror', (e) => { failed++; console.log('[pageerror]', e.message); });
  await page.goto(url + (touch ? '?tier=phone' : '?tier=test'), { timeout: SLOW });
  await tools();
  return ctx;
}
/** pass(secs, ms): so many seconds go by, nothing is drawn. What was said and what stood on the screen meanwhile: [s, text]. */
async function tools() {
  await at(() => window.__lw?.frames > 1, null, 'the page');
  await L(() => {
    const F = window.__film, turn = new MessageChannel(), next = [];
    turn.port1.onmessage = () => next.shift()?.();
    window.__pass = async (secs, ms = 100) => {
      if (!F.on) F.hold();
      F.timers = F.blind = true;
      const out = [], el = (id) => document.querySelector(id), from = F.t;
      let was = window.__was ?? '', hint = window.__hint ?? '';
      for (let i = 0; i < Math.round((secs * 1000) / ms); i++) {
        F.step(ms);
        await new Promise((r) => (next.push(r), turn.port2.postMessage(0)));
        const sub = el('#sub'), full = sub.dataset.who ? sub.textContent + (sub.dataset.rest || '') : '', h = el('#hint').hidden ? '' : el('#hint').textContent;
        if (full && full !== was) out.push([Math.round((F.t - from) / 100) / 10, full]);
        if (h && h !== hint) out.push([Math.round((F.t - from) / 100) / 10, '# ' + h]);
        was = full;
        hint = h;
      }
      window.__was = was;
      window.__hint = hint;
      return out;
    };
  });
}
const pass = async (secs, ms) => {
  const out = await L(([s, ms]) => window.__pass(s, ms), [secs, ms]);
  for (const [t, l] of out) log(`      ${String(t).padStart(6)} s  ${l}`);
  return out;
};
/** A picture of this moment. */
const shot = async (n) => {
  if (!shots) return;
  await L(() => { window.__film.blind = false; window.__film.step(16); });
  await page.screenshot({ path: `${shots}/hints-${n}.png`, timeout: SLOW });
};
const stand = (x, z) => L(([x, z]) => window.__lw.teleport(x, z), [x, z]);
const words = (out) => out.map((o) => o[1]), hers = (out) => out.filter((o) => !o[1].startsWith('#'));
const lost = () => L(() => window.__lw.lost());
const JUMP = '……ジャンプ……ヨク……キコエル……', ECHO = '……オト……ハネカエッテル……', AGAIN = '……トンデ……ムキ……タシカメテ……', NORTH = '……キタ……ノ……ホウ……', RILLE = '……キタ……ノ……ミゾ……', LAMP = '……ライト……ミテ……', CALLS = '……アンテナ……ヨンデル……', MENDED = '……コエ……デタ。……アリガト。';
/** Puzzle 2 anew, away from the ship and from the rabbit rock; her first call is over, and the clock stands at 0. */
const anew = async () => {
  await L(() => window.__lw.startP2());
  await stand(30, 10);
  await pass(18);
  await L(() => (window.__lw.S().lost = 0));
};
const begin = async () => {
  await L(() => localStorage.clear());
  await L(() => document.querySelector('#start').click());
  await at(() => !document.querySelector('#skip').hidden, null, 'skip');
  await L(() => document.querySelector('#skip').click());
  await at(() => window.__lw.S().phase === 'play', null, 'puzzle 1');
};
/** Through the first iron, once her line at the tear has gone: no player is through it while that stands there. */
const throughIron = async () => {
  await L(() => window.__lw.toGather(1));
  await at(() => window.__lw.words()[0]?.includes('ザザッ') && !document.querySelector('#sub').dataset.who, null, 'her line at the tear');
  await askNext(page, 2);
};
const hop = async () => { await L(() => window.__lw.hop()); await pass(4, 50); };

try {
  let ctx = await open(true);
  await begin();
  await throughIron();
  await stand(30, 10);
  log('phone: a newcomer who never jumps');
  let out = await pass(330), said = hers(out);
  check(said[0][1] === MENDED, 'out of the first iron: first that her voice is back', said[0]);
  said = said.slice(1);
  const follow = out.find((o) => o[1].includes('信号の来る方へ'));
  check(follow && follow[0] - said[0][0] >= 1.4 && follow[0] - said[0][0] < 2.5, 'then who calls, and with it the line on the screen', follow);
  const first = said.find((o) => o[1] === JUMP), plain = out.find((o) => o[1].includes('「ジャンプ」ボタン'));
  check(said[0][1] === CALLS && said[1] === first && first[0] >= 20 && first[0] <= 30, `that jumping helps, 20 to 30 s after puzzle 2 has begun (${first?.[0]} s)`, said);
  check(plain && plain[0] >= first[0] && plain[0] - first[0] < 1, 'with a plain line that names the button', plain);
  check(words(said).slice(2, 6).join() === [ECHO, NORTH, RILLE, LAMP].join(), 'then the echo, which way, the rille, her lamp', words(said));
  const gaps = said.slice(2, 6).map((o, i) => +(o[0] - said[i + 1][0]).toFixed(1));
  check(gaps.every((g) => g >= 30 && g <= 46), `from one to the next ${gaps.join(', ')} s`, gaps);
  const later = said.slice(6), gl = later.map((o, i) => o[0] - (i ? later[i - 1] : said[5])[0]);
  check(later.length >= 1 && gl.every((g) => g >= 80 && g < 100), `once all is said, only now and then: ${gl.map((g) => g.toFixed(0)).join(', ')} s`, later);
  out = await pass(300);
  const all = words(said).concat(words(hers(out)));
  check(hers(out).length >= 3 && all.every((l, i) => !i || l !== all[i - 1]) && new Set(words(hers(out))).size >= 3, 'in turn, never the same twice in a row', all);
  check(await L(() => window.__lw.S().hintLv === 6 && !!window.__lw.lampAt() && !!window.__lw.lastHint()), 'the lamp and his eyes point there');

  log('phone: he follows the signal, to the rabbit rock');
  await L(() => { document.querySelector('#hint').hidden = true; window.__lw.startP2(); });
  await stand(30, 10);
  out = await pass(8);
  await L(() => { const r = window.__lw.rabbit(); window.__lw.teleport(r.x + 9, r.z + 9); });
  out = out.concat((await pass(28)).map(([t, l]) => [t + 8, l]));
  const wrong = out.find((o) => o[1].includes('ココ……チガウ')), then = out.find((o) => o[1] === JUMP), after = out.slice(out.indexOf(wrong) + 1);
  check(wrong && then && then[0] >= 20 && then[0] <= 30, `what she says there does not put it off (${then?.[0]} s)`, out);
  check(!after.some((o) => o[1].includes('信号の来る方へ')), 'and no line sends him to the signal any more', out);

  log('the light on the button');
  await anew();
  check(!(await L(() => document.querySelector('#stage').classList.contains('jump-lit'))), 'none at first');
  await pass(23);
  check(await L(() => document.querySelector('#stage').classList.contains('jump-lit')), 'it comes with the hint');
  await pass(8);
  await shot('phone');
  await hop();
  check(await L(() => window.__lw.S().heard && !document.querySelector('#stage').classList.contains('jump-lit')), 'and goes once he has heard it');
  out = await pass(28);
  check(!hers(out).length, 'whoever has just heard it has his rest', out);
  out = await pass(12);
  check(words(hers(out)).join() === AGAIN, 'then: jump again to check the way', out);
  await hop();
  out = await pass(50);
  check(words(hers(out)).join() === NORTH, 'then which way it is', out);
  await stand(-60, -80);
  out = await pass(60);
  await stand(30, 10);

  log('whoever has jumped by himself');
  await anew();
  await hop();
  out = await pass(60);
  check(!words(out).some((l) => l.includes(JUMP) || l.includes('ボタン') || l === ECHO), 'never hears how to jump', out);

  log('whoever jumps now and then, and has not found it');
  await anew();
  await hop();
  await pass(25);
  await hop();
  out = await pass(20);
  check(words(hers(out)).join() === NORTH, 'is not told to jump again, but which way', out);

  log('a ball that passes the signal on');
  await anew();
  await pass(23);
  await L(() => window.__lw.dropBall(24, 10));
  out = await pass(6, 50);
  check(await L(() => window.__lw.S().heard && document.querySelector('#hint').hidden), 'counts as heard, and the words about jumping go');
  out = await pass(45);
  check(!words(out).some((l) => l === ECHO || l.includes('ボタン')), 'no more of how to hear it', out);

  log('he walks there steadily');
  await L(() => window.__lw.startP2());
  await stand(6, 12);
  await pass(17);
  await L(() => { window.__lw.S().lost = 14; const t = window.__lw.t2(), b = window.__lw.bolt(); window.__lw.cam({ yaw: Math.atan2(b.x - t.x, b.z - t.z) }); });
  await page.keyboard.down('w');
  out = await L(() => new Promise((res) => {
    const all = [], go = async () => { const b = window.__lw.bolt(), t = window.__lw.t2(), d = Math.hypot(b.x - t.x, b.z - t.z); window.__lw.cam({ yaw: Math.atan2(b.x - t.x, b.z - t.z) }); all.push(...(await window.__pass(0.5, 50))); d > 8 && all.length < 9 && window.__film.t < 1e9 ? go() : res({ all, d }); };
    go();
  }));
  await page.keyboard.up('w');
  check(!out.all.filter((o) => !o[1].startsWith('#')).length && out.d <= 8, 'not a word on the way', out);
  out = await pass(45);
  check(words(hers(out)).includes('……チカイ……ホッテ……') && !words(hers(out)).includes(JUMP), 'there, if he does not dig: that it is near', out);

  log('what does not count');
  await anew();
  await L(() => { window.__lw.S().lost = 10; window.__lw.menu(true); });
  out = await pass(60);
  check(!out.length && Math.abs((await lost()).t - 10) < 0.5, 'the menu', await lost());
  await L(() => window.__lw.menu(false));
  await L(() => { window.__lw.toBench(); window.__lw.openBench(true); });
  await pass(2);
  let was = (await lost()).t;
  out = await pass(60);
  check((await lost()).t === was && !hers(out).length, 'the workbench', [was, await lost()]);
  await L(() => window.__lw.openBench(false));
  await L(() => { window.__lw.S().hintLv = 1; window.__lw.iron(0); window.__lw.toIron(6); });
  await pass(2);
  was = (await lost()).t;
  await page.keyboard.down('e');
  await pass(3, 50);
  const dug = (await lost()).t;
  await page.keyboard.up('e');
  check(dug - was < 0.8, 'digging', [was, dug]);

  log('asking her');
  await anew();
  await L(() => { window.__lw.S().talkN = 0; window.__lw.S().metRocket = true; window.__lw.iron(0); window.__lw.teleport(1.6, 6.2); });
  await pass(1);
  check((await L(() => window.__lw.gather().inter)) === 'talk', 'he can speak with her');
  const ask = async () => { await page.keyboard.down('e'); const out = await pass(0.2); await page.keyboard.up('e'); return words(hers(out.concat(await pass(9)))); };
  let a = await ask(), b = await ask();
  check(a.join() === CALLS && b.join() === JUMP, 'first who calls, then that jumping helps', [a, b]);
  await stand(30, 10);
  out = await pass(50);
  check(words(hers(out)).join() === ECHO, 'and she does not say it again by herself: the next step', out);

  log('whoever asks her before that');
  await L(() => { document.querySelector('#hint').hidden = true; window.__lw.startP2(); window.__lw.iron(0); window.__lw.teleport(1.6, 6.2); });
  await pass(7);
  a = await ask();
  out = await pass(9);
  check(a.join() === CALLS && words(hers(out)).join() === JUMP, 'hears it no later: who calls was no help', [a, out]);

  log('left in the middle');
  await L(() => { window.__lw.S().heard = true; window.__lw.S().hintLv = 5; window.__lw.S().lost = 30; });
  await page.reload({ timeout: SLOW });
  await tools();
  await L(() => document.querySelector('#continue').click());
  await at(() => window.__lw.S().phase === 'play', null, 'continued');
  let l = await lost();
  check(l.step === 5 && l.t >= 29 && l.t < 45, 'the step and its clock are kept', l);
  out = await pass(25);
  check(words(hers(out)).join() === LAMP, 'and it goes on from there', out);

  log('「ヒントの早さ」');
  await L(() => window.__lw.hintSpeed('off'));
  await anew();
  check(!hers(await pass(200)).length, 'なし: nothing');
  await L(() => window.__lw.hintSpeed('soon'));
  await L(() => window.__lw.startP2());
  await stand(30, 10);
  out = hers(await pass(60));
  check(out[1]?.[1] === JUMP && out[1][0] < 20 && out[2]?.[1] === ECHO, 'すぐ: sooner, and not over the first words', out);
  await L(() => window.__lw.hintSpeed('normal'));

  log('puzzles 1, 3 and 4 after their last step');
  for (const [n, last, more] of [[4, 4, 3], [3, 3, 3], [1, 4, 3]]) {
    await L(([n]) => { const S = window.__lw.S(); if (n > 1) window.__lw['startP' + n](); else Object.assign(S, { p: 1 }); Object.assign(S, { matched: false, found: false, waited: true, wHint: true }); }, [n]);
    await stand(30, 10);
    await pass(30);
    await L(([lv]) => { const S = window.__lw.S(); S.hintLv = lv; S.lost = 0; }, [last]);
    const o = hers(await pass(280));
    check(o.length >= more - 1 && o.length <= more + 1 && o.every((x, i) => !i || (x[0] - o[i - 1][0] >= 75 && x[1] !== o[i - 1][1])), `puzzle ${n}: now and then one of hers again, never the same twice in a row`, o);
  }
  await ctx.close();

  ctx = await open(false);
  await begin();
  await throughIron();
  await stand(30, 10);
  log('PC');
  out = await pass(24);
  check(out.some((o) => o[1] === '# SPACEでジャンプすると、信号を拾いやすいかも') && words(hers(out)).includes(JUMP), 'the plain line names the key', out);
  check((await L(() => getComputedStyle(document.querySelector('#kJump kbd')).animationName)) === 'jump-lit', 'and its key has the light');
  await shot('pc');
} catch (e) {
  failed++;
  console.log(e);
}
await browser.close();
console.log(failed ? `${failed} FAILED` : 'all checks passed');
process.exit(failed ? 1 : 0);
