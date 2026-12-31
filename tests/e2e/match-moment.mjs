// The moment puzzle 1's photo matches (fx/photo-match.ts): the card grows and covers neither Bolt nor the rabbit rock nor more of
// the controls than before; the Earth glints in it, and in the sky only if it stands before him; then the light lies on the pipe and
// she says 「ココ」. It takes no more than 2.5 s, he can walk on at once, and nothing turns the view while the stick or a finger does.
// The clock is moved by hand and nothing is drawn. LW_URL as in run-all; LW_ONLY=back: only that case.
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL = process.env.LW_URL || 'http://localhost:4173/', ONLY = process.env.LW_ONLY;
let bad = 0;
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(ok ? '  check ok:' : '  CHECK FAILED:', what);
};
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const SAVE = JSON.stringify({ v: 2, chapter: 1, seen: ['ch1-A'], ext: {}, ch1: { p: 1, phase: 'play', opened: true, matched: false, found: false, carry: false, done: false, hints: 0, times: [0, 0, 0, 0], hintLv: 0, talkN: 0, fHint: true, metRocket: true, tMatch: 0, waiting: false, t0: 0, B: { x: 20, y: 0, z: 60 }, el: 10, tau: 0, rw: false } });
const CASES = {
  front: { size: [844, 390] },
  back: { size: [844, 390], turn: Math.PI },
  low: { size: [844, 270] },
  small: { size: [667, 375] },
  stick: { size: [844, 390], turn: 2, keys: true },
  finger: { size: [844, 390], turn: Math.PI, finger: true },
  still: { size: [844, 390], reduced: true },
};
for (const [name, c] of Object.entries(CASES)) {
  if (ONLY && ONLY !== name) continue;
  console.log(name);
  const [width, height] = c.size, ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, reducedMotion: c.reduced ? 'reduce' : 'no-preference' }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((s) => localStorage.setItem('lw-save-v2', s), SAVE);
  await page.addInitScript(heldClock);
  await page.goto(URL + '?tier=phone', { timeout: 120000 });
  await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 120000 });
  await page.evaluate(() => {
    window.__film.blind = true;
    document.querySelector('#continue').click();
  });
  await page.waitForFunction(() => window.__lw.S().opened && window.__lw.S().phase === 'play', null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  const at = await page.evaluate(async ([turn, keys]) => {
    const l = window.__lw, F = window.__film, a = (-15 * Math.PI) / 180, v = l.view();
    F.hold();
    l.teleport(v.x, v.z);
    l.cam({ yaw: a + turn, pitch: 0.12, dist: 8, fp: false, face: a + turn + Math.PI });
    for (let i = 0; i < 600 && !l.S().matched; i++) {
      F.step(16);
      if (i % 20 === 0) await new Promise((r) => setTimeout(r, 20));
    }
    if (keys) window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true })); // towards the camera: the view does not follow him
    return { matched: l.S().matched, m: l.matchMoment(), yaw: l.bolt().yaw, x: l.bolt().x, z: l.bolt().z };
  }, [c.turn ?? 0, !!c.keys]);
  check(at.matched, 'it matches' + (c.turn ? ', whichever way he looks' : ''));
  const cdp = await ctx.newCDPSession(page);
  if (c.finger) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 520, y: 300, id: 1 }] });
  await page.waitForTimeout(600); // the stylesheet has grown the card
  const boxes = () => page.evaluate(() => {
    const b = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; }, h = window.__lw.headWords();
    return { card: b('#photo'), pic: b('#photoC'), bolt: h.bolt, tip: h.tip, ctl: ['#joy', '#tEye', '#tJump', '#tAct', '#goal'].map(b) };
  });
  const big = await boxes(), over = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  if (c.reduced) check(at.m.grow === 0, 'reduced motion: the card stays as it is');
  else {
    check(big.card.x1 - big.card.x0 > at.m.base * 1.15, `the card grows from ${at.m.base} to ${(big.card.x1 - big.card.x0).toFixed(0)} px`);
    check(!over(big.card, big.bolt) && !over(big.card, big.tip), 'not over Bolt');
    check(big.card.x1 < width * 0.42, 'nor over the middle, where the rabbit stands');
    if (name !== 'low') check(big.ctl.every((k) => !over(big.card, k)), 'nor over a control');
  }
  const log = await page.evaluate(() => {
    const l = window.__lw, F = window.__film, out = [], sub = document.querySelector('#sub');
    let t = l.matchMoment().t;
    for (let i = 0; i < 260 && t >= 0; i++) {
      F.step(16);
      const m = l.matchMoment(), s = document.querySelector('.match-light');
      const lights = [...document.querySelectorAll('.match-light')].map((e) => Number(e.style.opacity)), first = document.querySelectorAll('.match-light').item(document.querySelectorAll('.match-light').length - 1);
      t = m.t;
      out.push({ t, sky: m.sky, pipe: m.pipe, light: Math.max(...lights), n: !!s && !!first, yaw: l.bolt().yaw, prompt: document.querySelector('#prompt').hidden ? '' : document.querySelector('#promptT').textContent, sub: sub.textContent, up: l.pipe().up });
    }
    return { out, x: l.bolt().x, z: l.bolt().z };
  });
  const o = log.out, most = (k, a, b) => Math.max(0, ...o.filter((q) => q.t >= a && q.t < b).map((q) => q[k])), last = o.at(-2).t;
  check(o.at(-1).t < 0 && last > 1.5 && last <= 2.5, `over after ${last.toFixed(2)} s`);
  check(most('light', 0.3, 1.1) > 0.9, 'the Earth glints in the photo');
  check(c.turn || c.finger ? !most('sky', 0, 3) : most('sky', 0.3, 1.2) > 0.9, c.turn ? 'and not in a sky where it does not stand' : 'and in the sky before him');
  check(c.reduced ? !most('light', 1.2, 3) : most('light', 1.15, 1.6) > 0.9, c.reduced ? 'nothing flies' : 'the light goes over');
  check(most('pipe', 1.6, 2.4) > 0.3 || c.keys, 'and lies on the pipe');
  check(o.findLast((q) => q.t > 0).up, 'which has come up');
  check(!o.some((q) => q.t > 0 && q.t < 1.6 && q.prompt), 'no words over it meanwhile');
  if (c.keys || c.finger) check(Math.abs(o.at(-1).yaw - at.yaw) < 0.02, `the view stays his: ${(o.at(-1).yaw - at.yaw).toFixed(3)} rad`);
  if (c.keys) check(Math.hypot(log.x - at.x, log.z - at.z) > 4, 'he walks on at once');
  const said = await page.waitForFunction(() => { window.__film.step(16); return document.querySelector('#sub').textContent.includes('……ココ！'); }, null, { timeout: 20000, polling: 30 }).then(() => true, () => false);
  check(said, 'she says ……ココ！');
  await page.waitForTimeout(600);
  const end = await boxes();
  check(Math.abs(end.card.x1 - end.card.x0 - at.m.base) < 1, 'the card is as large as before');
  if (errors.length) check(false, 'page errors: ' + errors);
  await ctx.close();
}
await browser.close();
console.log(bad ? `FAILED (${bad})` : 'match-moment: all ok');
process.exit(bad ? 1 : 0);
