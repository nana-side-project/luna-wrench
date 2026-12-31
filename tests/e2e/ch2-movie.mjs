// The movie of chapter 2 「ユイの工房」 on a held clock (clock.mjs), nothing drawn but where a picture is counted:
// - played from ?from=yui to its end: its twelve lines on the screen in the script's order, the receiver every 2.000 s, the ship's window on exactly twice, and nothing left over at the end
// - left with 「とばす」 at 0.5 s, 49.5 s (he has no head then) and in the last second; and played to the end once more after that
// - stills: the round thing and the hole at one place (6 px) and as wide (5 %), the notch 28 px and more in both; the arm's round end never in a picture on three screens; 300 000 triangles and 120 calls at most
//   LW_URL=http://localhost:4173/ node tests/e2e/ch2-movie.mjs [folder for pictures]     LW_ONLY=play,leave,stills
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL_ = process.env.LW_URL || 'http://localhost:4173/', shots = process.argv[2], ONLY = process.env.LW_ONLY?.split(',') ?? ['play', 'leave', 'stills'];
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
const must = (ok, what) => (ok || bad++, console.log(ok ? '  ok:' : '  WRONG:', what));
const page = await (await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, reducedMotion: process.env.LW_REDUCED ? 'reduce' : 'no-preference' })).newPage();
page.setDefaultTimeout(240000);
page.on('pageerror', (e) => (bad++, console.log('  PAGE ERROR', e.stack || e.message)));
const until = (f, a) => page.waitForFunction(f, a, { timeout: 240000, polling: 50 });
await page.addInitScript(heldClock);

/** On by n steps of so many ms, nothing drawn; what was seen on the way. */
const go = (ms, n, stop = 'false') => page.evaluate(async ([ms, n, stop]) => {
  const L = window.__lw, F = window.__film, out = [], end = new Function('L', 'return ' + stop);
  F.blind = true;
  const ch = (window.__ch ??= new MessageChannel());
  for (let i = 0; i < n && !end(L); i++) {
    F.step(ms);
    await new Promise((r) => ((ch.port1.onmessage = r), ch.port2.postMessage(0)));
    const s = L.yuiState();
    out.push({ now: performance.now(), act: s.act, t: s.t, window: s.window, sub: document.querySelector('#sub').textContent.trim(), id: L.movie().id });
  }
  return out;
}, [ms, n, stop]);
const begin = async () => {
  await until(() => /BOLT-7/.test(document.querySelector('.mv-word.on')?.textContent) && window.__lw.movie().id === 'c2-yui');
  await page.evaluate(() => (window.__film.hold(), (window.__film.timers = window.__film.blind = true), window.__lw.sounds(true), 0));
};
/** Everything a movie may touch is as it was. */
const clean = async (when) => {
  const s = await page.evaluate(() => ({ act: window.__lw.yuiState().act, blur: document.querySelector('#gl')?.style.filter ?? document.querySelector('canvas').style.filter, lid: document.querySelector('#lids').style.getPropertyValue('--lid'), word: /BOLT-7/.test(document.querySelector('.mv-word.on')?.textContent), whole: window.__lw.boltWhole(), id: window.__lw.movie().id }));
  must(!s.act && !s.blur && !s.lid && !s.word && s.whole && s.id !== 'c2-yui', `${when}: his head, his lids, the picture and the sets are given back ${JSON.stringify(s)}`);
};
const again = async () => {
  await page.evaluate(() => ((window.__film.on = false), window.__lw.goCh2('yui'), 0));
    await begin();
};

if (ONLY.includes('play') || ONLY.includes('leave')) {
  await page.goto(URL_ + '?tier=test&from=yui');
  await until(() => window.__lw?.frames > 1);
  must(/^Y1/.test(await page.evaluate(() => window.__lw.yuiAt(3))) && /^Y7/.test(await page.evaluate(() => window.__lw.yuiAt(45))), 'both sets come'); // as after the 22 s of `rest`
  await page.evaluate(() => window.__lw.yuiAt(null));
  await page.evaluate(() => ((document.querySelector('#continue') ?? document.querySelector('#start')).click(), 0));
  await begin();
}
const watchAll = async (name) => {
  const s = await go(50, 3200, "L.movie().id !== 'c2-yui'"), lines = [];
  for (const { sub, act } of s) if (act && sub && !(lines.at(-1) && (sub.startsWith(lines.at(-1)) || lines.at(-1).startsWith(sub)))) lines.push(sub);
    else if (act && sub && sub.length > lines.at(-1).length) lines[lines.length - 1] = sub;
  const want = await page.evaluate(() => window.__lw.yuiState().lines), bare = (x) => x.replace(/^(ユイ|ミラ)/, '').replace(/[「」\s]/g, '');
  must(JSON.stringify(lines.map(bare)) === JSON.stringify(want.map(bare)), `${name}: the ${want.length} lines, in order and to the letter${JSON.stringify(lines.map(bare)) === JSON.stringify(want.map(bare)) ? '' : ' ' + JSON.stringify(lines)}`);
  const secs = (s.at(-1).now - s[0].now) / 1000;
  must(secs > 90 && secs < 104, `${name}: it lasts ${secs.toFixed(1)} s`);
  const lit = s.map((x) => x.window > 0.75), on = lit.filter((v, i) => v && !lit[i - 1]).length;
  must(on === 2, `${name}: the window comes on ${on} times`);
  const heard = await page.evaluate(() => window.__lw.sounds()), tick = heard.filter((h) => h[1] === 'receiver').map((h) => h[0]), gaps = tick.slice(1).map((t, i) => t - tick[i]);
  must(tick.length > 40 && gaps.every((g) => Math.abs(g - 2) < 0.06 || Math.abs(g - 4) < 0.06) && Math.abs((tick.at(-1) - tick[0]) / 2 - Math.round((tick.at(-1) - tick[0]) / 2)) < 0.04, `${name}: the receiver every 2 s, ${tick.length} times`);
  const acts = [...new Set(s.map((x) => x.act))].filter(Boolean);
  console.log('  ', acts.map((a) => { const own = s.filter((x) => x.act === a); return `${a} ${((own.at(-1).now - own[0].now) / 1000).toFixed(1)}`; }).join(' '));
};
if (ONLY.includes('play')) {
  console.log('play');
  await watchAll('first');
  await clean('at its end');
}
if (ONLY.includes('leave')) {
  console.log('leave');
  for (const [act, t] of [['Y1', 0.5], ['Y7', 7.2], ['Y12', 8.3]]) {
    await again();
    await go(50, 3000, `(L.yuiState().act === '${act}' && L.yuiState().t >= ${t})`);
    must((await page.evaluate(() => window.__lw.yuiState().act)) === act, `it stands in ${act}`);
    for (let i = 0; i < 8 && (await page.evaluate(() => window.__lw.movie().id)) === 'c2-yui'; i++) {
      await page.evaluate(() => (document.activeElement ?? window).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
      await go(50, 14);
    }
    await clean(`left in ${act}`);
  }
  await again();
  await watchAll('once more');
}
if (ONLY.includes('stills')) {
  console.log('stills');
  await page.goto(URL_ + '?tier=phone');
  await until(() => window.__lw?.frames > 1);
  await page.evaluate(() => (document.querySelector('#cold').hidden = true));
  const at = async (s) => {
    await page.evaluate((s) => window.__lw.yuiAt(s), s);
    const f = await page.evaluate(() => window.__lw.frames);
    await until((n) => window.__lw.frames > n + 1, f);
  };
  const secs = [5.5, 10, 14.1, 17, 18.2, 19.4, 23.8, 26.4, 27, 31, 36.5, 38, 44, 48.5, 50.5, 55.3, 61, 67, 72.5, 83.5, 90.6], most = { tris: 0, calls: 0 }, round = {};
  for (const s of secs) {
    await at(s);
    const g = await page.evaluate(() => window.__lw.gfx());
    most.tris = Math.max(most.tris, g.tris);
    most.calls = Math.max(most.calls, g.calls);
    if (s === 48.5 || s === 50.5) round[s] = await page.evaluate(() => window.__lw.yuiState().round);
    if (shots) await page.screenshot({ path: `${shots}/yui-${String(s).padStart(5, '0')}.png` });
  }
  must(most.tris <= 300000 && most.calls <= 120, `at most ${most.tris} triangles, ${most.calls} calls`);
  const [h, c] = [round[48.5], round[50.5]];
  must(Math.hypot(h.x - c.x, h.y - c.y) < 6 && Math.abs(h.wide / c.wide - 1) < 0.05, `the hole and the round thing lie in one place: ${JSON.stringify(h)} ${JSON.stringify(c)}`);
  must(h.notch >= 28 && c.notch >= 28 && Math.abs(h.at - c.at) < 6, `the notch is ${h.notch.toFixed(0)} and ${c.notch.toFixed(0)} px wide, at ${h.at.toFixed(0)} and ${c.at.toFixed(0)} degrees`);
  await page.evaluate(() => (window.__film.hold(), (window.__film.blind = true), 0)); // where things lie needs no picture
  // the bars cover 9 % at the top and 18 % below
  for (const [w, hh] of [[844, 390], [1024, 768], [390, 844]]) {
    await page.setViewportSize({ width: w, height: hh });
    const seen = [];
    for (const s of [3.6, 7.8, 9.5, 13.8, 14.1, 17, 18.2, 19.4, 25.3, 26.4, 27, 36, 36.5, 38, 66.5, 69, 71.2, 72.5, 73.3, 89, 90.6, 92.5]) {
      await page.evaluate(async (s) => (await window.__lw.yuiAt(s), window.__film.step(16), window.__film.step(16), 0), s);
      for (const [x, y, z] of await page.evaluate(() => window.__lw.yuiState().arm)) if (z < 1 && Math.abs(x) < 1 && y < 0.82 && y > -0.64) seen.push([s, +x.toFixed(2), +y.toFixed(2)]);
    }
    must(!seen.length, `${w}x${hh}: the end of her arm is never seen ${JSON.stringify(seen)}`);
  }
}
await b.close();
console.log(bad ? `${bad} WRONG` : 'all right');
process.exit(bad ? 1 : 0);
