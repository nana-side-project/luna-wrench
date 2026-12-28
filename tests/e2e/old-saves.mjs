// 「つづきから」 with saves as older builds wrote them, and with damaged ones: the game must go on from each. The shapes
// themselves are tested in tests/unit/gather-save.test.ts; this loads them for real. LW_URL as in run-all.
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const snap = (o) => ({ p: 1, phase: 'play', opened: true, matched: false, found: false, carry: false, done: false, hints: 0, times: [80, 0, 0, 0], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: false, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: 4, y: 0, z: 9 }, el: 10, tau: 0, rw: false, ...o });
const v2 = (ch1, more = {}) => ({ 'lw-save-v2': JSON.stringify({ v: 2, chapter: 1, ch1, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: {}, ...more }) });
/** Iron and tools as the build before the first iron in line kept them. */
const had = (iron, lv = null) => ({ ext: { iron: { v: 1, back: 0, ship: 0, given: 0, dug: iron.given ?? 0, scoops: 3, pours: 1, hits: 0, shorts: 0, old: 0, id: 'abc', ...iron }, ...(lv ? { tools: { v: 1, up: true, visits: 2, lv } } : {}) } });
// step: of the first iron; lined, plates: how the game counts them afterwards
const CASES = [
  ['the first build, puzzle 1', { 'lw-save-v1': JSON.stringify(snap({ p: 1 })) }, { p: 1, carry: false, old: 0, lined: 0, plates: 0 }],
  ['puzzle 1, the pump in his arms', v2(snap({ p: 1, matched: true, found: true, carry: true })), { p: 1, carry: true, old: 0, lined: 0 }],
  ['the reward of puzzle 1', v2(snap({ p: 1, phase: 'reward', matched: true, found: true, rw: true })), { p: 1, carry: false, reward: true, old: 1, lined: 0 }],
  ['gathering before puzzle 2, nothing dug', v2(snap({ p: 2, gather: true })), { p: 2, gather: true, lined: 0, step: 'dig', plates: 0 }],
  ['gathering before puzzle 2, iron in the ship', v2(snap({ p: 2, gather: true }), had({ given: 60, ship: 60, back: 8 })), { p: 2, gather: true, lined: 0, step: 'raise', plates: 1 }],
  ['gathering before puzzle 2, with a tool', v2(snap({ p: 2, gather: true }), had({ given: 60, ship: 48 }, { width: 1 })), { p: 2, gather: false, lined: 2, step: null, plates: 5 }],
  ['inside puzzle 2', v2(snap({ p: 2, heard: true })), { p: 2, carry: false, old: 1, lined: 2, plates: 4 }],
  ["inside puzzle 2, told of the echo by the old count of Mira's hints", v2(snap({ p: 2, hintLv: 2 })), { p: 2, hintLv: 0 }],
  ['inside puzzle 2, told of the rille by the old count', v2(snap({ p: 2, heard: true, hintLv: 4 })), { p: 2, hintLv: 5 }],
  ['inside puzzle 3', v2(snap({ p: 3, tau: 0.2 })), { p: 3, carry: false, old: 2, lined: 2, plates: 4 }],
  ['inside puzzle 4', v2(snap({ p: 4, tau: 0.54 })), { p: 4, carry: false, old: 3, lined: 2 }],
  ['puzzle 4, the igniter in his arms', v2(snap({ p: 4, matched: true, found: true, carry: true, tau: 0.54 })), { p: 4, carry: true, old: 3, lined: 2 }],
  ['the reward of puzzle 3', v2(snap({ p: 3, phase: 'reward', matched: true, found: true, rw: true })), { p: 3, carry: false, reward: true, old: 3, lined: 2 }],
  ['the chapter done', v2(snap({ p: 4, done: true, phase: 'end' })), { p: 4, carry: false, old: 4, lined: 2 }],
  ['gathering before puzzle 3, with junk for the iron and the ground', { ...v2(snap({ p: 3, gather: true, found: true }), { ext: { iron: 'x', words: 7, seqStarted: 3, plates: 'y' }, trail: '%%%', seen: 4 }), 'lw-ground-v1': '{"v":1,"id":' }, { p: 3, carry: false, gather: false, old: 2, lined: 2, plates: 4, clock: true }],
  ['gathering before puzzle 4', v2(snap({ p: 4, gather: true }), had({ given: 1100, ship: 40 }, { width: 2, basket: 1 })), { p: 4, gather: false, lined: 2, plates: 8, words: true }],
  ['a new one, the tear just closed', v2(snap({ p: 2, gather: true, lined: 1 }), had({ given: 36, ship: 24, back: 12, toolAt: 12 }, { width: 1 })), { p: 2, gather: false, lined: 1, step: null, plates: 4 }],
  ['a new one, tool in hand and half the tear closed', v2(snap({ p: 2, gather: true, lined: 0 }), had({ given: 28, ship: 16, back: 8, toolAt: 12 }, { width: 1 })), { p: 2, gather: true, lined: 0, step: 'seal', plates: 3 }],
  ['a new one whose tools cannot be read, their price spent', v2(snap({ p: 2, gather: true, lined: 0 }), { ext: { ...had({ given: 12, ship: 0, back: 8, toolAt: 12 }).ext, tools: 'x' } }), { p: 2, gather: true, lined: 0, step: 'raise', plates: 1, ship: 12 }],
  ['a damaged snapshot', v2({ opened: true, p: 2, times: null, B: { x: null }, tau: 'x', el: null, extra: 5 }), { p: 2, carry: false, old: 1, lined: 2 }],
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
    got = await page.evaluate(() => { const s = window.__lw.S(); const l = window.__lw.line(); return { p: s.p, hintLv: s.hintLv, carry: s.carry, gather: s.gather, lined: s.lined, step: l.step, plates: l.asked, seen: [...l.bits.toString(2)].filter((c) => c === '1').length, ship: window.__lw.gather().ship, clock: !document.querySelector('#clock').hidden, words: !document.querySelector('#words').hidden, old: window.__lw.gather().old, reward: !document.querySelector('#reward').hidden, parts: window.__lw.shipPose().parts }; });
    for (const k in want) if (got[k] !== want[k]) throw new Error(`${k} is ${got[k]}, not ${want[k]}`);
    if (got.seen !== got.plates) throw new Error(`${got.plates} plates by the rules, ${got.seen} on her`);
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
