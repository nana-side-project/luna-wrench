// 「つづきから」 with saves as older builds wrote them, and with damaged ones: the game must go on from each. The shapes
// themselves are tested in tests/unit/gather-save.test.ts; this loads them for real. LW_URL as in run-all.
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const snap = (o) => ({ p: 1, phase: 'play', opened: true, matched: false, found: false, carry: false, done: false, hints: 0, times: [80, 0, 0, 0], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: false, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: 4, y: 0, z: 9 }, el: 10, tau: 0, rw: false, ...o });
const v2 = (ch1, more = {}) => ({ 'lw-save-v2': JSON.stringify({ v: 2, chapter: 1, ch1, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: {}, ...more }) });
const CASES = [
  ['the first build, puzzle 1', { 'lw-save-v1': JSON.stringify(snap({ p: 1 })) }, { p: 1, carry: false, old: 0 }],
  ['puzzle 1, the pump in his arms', v2(snap({ p: 1, matched: true, found: true, carry: true })), { p: 1, carry: true, old: 0 }],
  ['the reward of puzzle 1', v2(snap({ p: 1, phase: 'reward', matched: true, found: true, rw: true })), { p: 1, carry: false, reward: true, old: 1 }],
  ['inside puzzle 2', v2(snap({ p: 2, heard: true })), { p: 2, carry: false, old: 1 }],
  ['inside puzzle 3', v2(snap({ p: 3, tau: 0.2 })), { p: 3, carry: false, old: 2 }],
  ['inside puzzle 4', v2(snap({ p: 4, tau: 0.54 })), { p: 4, carry: false, old: 3 }],
  ['puzzle 4, the igniter in his arms', v2(snap({ p: 4, matched: true, found: true, carry: true, tau: 0.54 })), { p: 4, carry: true, old: 3 }],
  ['the reward of puzzle 3', v2(snap({ p: 3, phase: 'reward', matched: true, found: true, rw: true })), { p: 3, carry: false, reward: true, old: 3 }],
  ['the chapter done', v2(snap({ p: 4, done: true, phase: 'end' })), { p: 4, carry: false, old: 4 }],
  ['gathering, with junk for the iron and the ground', { ...v2(snap({ p: 3, gather: true, found: true }), { ext: { iron: 'x', words: 7, seqStarted: 3 }, trail: '%%%', seen: 4 }), 'lw-ground-v1': '{"v":1,"id":' }, { p: 3, carry: false, gather: true, old: 2 }],
  ['a damaged snapshot', v2({ opened: true, p: 2, times: null, B: { x: null }, tau: 'x', el: null, extra: 5 }), { p: 2, carry: false, old: 1 }],
];
let bad = 0;
for (const [name, store, want] of CASES) {
  const ctx = await b.newContext({ viewport: { width: 480, height: 270 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let got = null;
  try {
    await page.addInitScript((s) => { for (const k in s) localStorage.setItem(k, s[k]); }, store);
    await page.goto(url + '?tier=phone', { timeout: 120000 });
    await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 90000 });
    await page.evaluate(() => document.querySelector('#continue').click());
    const f = await page.evaluate(() => window.__lw.frames);
    await page.waitForFunction((x) => window.__lw.frames >= x && window.__lw.S().opened && !['cold', 'op'].includes(window.__lw.S().phase), f + 3, { timeout: 90000 });
    if (want.reward) await page.waitForFunction(() => !document.querySelector('#reward').hidden, null, { timeout: 60000 });
    got = await page.evaluate(() => { const s = window.__lw.S(); return { p: s.p, carry: s.carry, gather: s.gather, old: window.__lw.gather().old, reward: !document.querySelector('#reward').hidden, parts: window.__lw.shipPose().parts }; });
    for (const k in want) if (got[k] !== want[k]) throw new Error(`${k} is ${got[k]}, not ${want[k]}`);
    // she stands or lies as the parts on her say: stood up with the first, wings back with the second, head up with the third, folded and clean with the fourth
    const s = await page.evaluate(() => window.__lw.shipPose()), n = s.parts, is = [s.lean, s.terminal, s.fin110, s.finL, s.nose, s.loose].join(''), be = ['111111', '001111', '000011', '000001', '000000'][n];
    if ((want.old != null && n !== want.old) || is !== be || (s.dust === 0) !== (n === 4)) throw new Error(`${n} parts, but her pose is ${JSON.stringify(s)}`);
    if (errors.length) throw new Error('errors on the page');
    console.log('ok', name);
  } catch (e) {
    bad++;
    console.log('FAIL', name, '-', e.message, JSON.stringify(got), errors.join(' | '));
  }
  await ctx.close();
}
await b.close();
process.exitCode = bad ? 1 : 0;
