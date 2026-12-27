// The four repairs (story/mending.ts; every way through each of them, on a held clock: mending.mjs) in the real game on the real clock: a
// save with the part in Bolt's arms, the part fitted with E, and he is left to his work, helped with a tap, sent off with a key or the
// stick, or cut off by closing the page. However it ends, she must stand as the parts on her say, the game must go on to its reward
// (after the fourth: through the test fire, which shakes the last dust off her), and nothing of the scene may stay. LW_URL as in run-all.
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const POSE = ['111111', '001111', '000011', '000001', '000000'];
const save = (p) => ({ 'lw-save-v2': JSON.stringify({ v: 2, chapter: 1, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: {}, ch1: { p, phase: 'play', opened: true, matched: true, found: true, carry: true, done: false, hints: 0, times: [80, 0, 0, 0], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: true, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: 3.4, y: 0, z: 0.4 }, el: 10, tau: [0, 0, 0.2, 0.54][p - 1], rw: false } }) });
/** A thumb that pushes the stick to the right and stays there. */
const push = async (p) => {
  const [x, y] = await p.evaluate(() => { const r = document.querySelector('#joy').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const cdp = await p.context().newCDPSession(p), touch = (type, ...at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y]) => ({ x, y, id: 1 })) });
  await touch('touchStart', [x, y]);
  await touch('touchMove', [x + 60, y]);
};
const only = process.argv.slice(2).map(Number); // numbers of cases, to run only these
const CASES = [
  [1, 'to its end', null, 'no-preference'],
  [3, 'the stick', push],
  [1, 'the page closed', 'close'],
  [2, 'the stick', push],
  [3, 'a key held', (p) => p.keyboard.down('w')],
  [4, 'the stick, then the fire', push],
  [2, 'to its end, with reduced motion', null, 'reduce'],
  [4, 'the page closed', 'close'],
  [3, 'to its end', null, 'no-preference'],
  [4, 'to its end, and the fire', null, 'no-preference'],
].filter((_, i) => !only.length || only.includes(i));
let bad = 0;
for (const [n, how, act, motion = 'reduce'] of CASES) {
  const ctx = await b.newContext({ viewport: { width: 640, height: 300 }, hasTouch: true, isMobile: true, reducedMotion: motion }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const until = (fn, what, arg) => page.waitForFunction(fn, arg, { timeout: 90000, polling: 30 }).catch(() => { throw new Error('timed out: ' + what); });
  const ship = async () => { const s = await page.evaluate(() => window.__lw.shipPose()); return { ...s, is: [s.lean, s.terminal, s.fin110, s.finL, s.nose, s.loose].join('') }; };
  const go = async () => {
    await until(() => window.__lw?.frames > 1, 'the page');
    await page.evaluate(() => document.querySelector('#continue').click());
    await until(() => window.__lw.S().opened, 'the game');
  };
  try {
    await page.addInitScript((s) => { for (const k in s) if (!sessionStorage.getItem('put')) localStorage.setItem(k, s[k]); sessionStorage.setItem('put', '1'); }, save(n));
    await page.goto(url + '?tier=phone', { timeout: 120000 });
    await go();
    if ((await ship()).is !== POSE[n - 1]) throw new Error('before it: ' + JSON.stringify(await ship()));
    await until(() => !document.querySelector('#touch').hidden && window.__lw.S().carry, 'the part in his arms');
    await page.keyboard.down('e');
    await until(() => window.__lw.S().phase === 'cine', 'the mending');
    await page.keyboard.up('e');
    if (act === 'close') {
      await until((x) => window.__lw.frames >= x, 'a few pictures', (await page.evaluate(() => window.__lw.frames)) + 3);
      if ((await page.evaluate(() => window.__lw.S().phase)) !== 'cine') throw new Error('over before the page could be closed');
      await page.reload();
      await go();
    } else if (act) {
      // How long after the touch or key she is done, on the page's own clock. The game means 1.2 s (LEAVE in config/mend.ts; mending.mjs checks
      // it). Here one picture is a quarter of a second of the game, and everything waits for the next one: the thumb comes down (one), pushes
      // (one), and 0.95 s take four. So 1.5 s of the game are counted, or 1.75 s when the touch falls just after a picture.
      await page.evaluate(() => {
        for (const k of ['pointerdown', 'keydown']) window.addEventListener(k, () => { window.__in ??= performance.now(); window.__from ??= { n: window.__lw.frames, t: window.__lw.mending()?.t }; }, true);
        // a picture counts for a quarter of a second of the game at most: what a slow machine takes longer is not his doing
        let was = performance.now();
        window.__lost = 0;
        const late = () => { const now = performance.now(); if (window.__in) window.__lost += Math.max(0, now - Math.max(was, window.__in) - 250); was = now; };
        const see = () => (late(), window.__last = window.__lw.mending()?.t ?? window.__last, window.__lw.S().phase === 'cine' && !window.__lw.shipPose().waits ? requestAnimationFrame(see) : (window.__out = performance.now()));
        see();
      });
      await act(page);
      await until(() => window.__out && window.__in, 'its end');
      const [ms, lost] = await page.evaluate(() => [window.__out - window.__in, window.__lost].map(Math.round));
      const slow = await page.evaluate(() => `${window.__lw.frames - window.__from.n} pictures, ${(window.__last - window.__from.t).toFixed(2)} s of the game`);
      if (!(ms >= 0 && ms - lost < 2500)) throw new Error(`it went on for ${ms} ms, ${lost} of them lost to slow pictures, after ${how} (${slow})`);
      console.log(`  ${ms} ms, ${lost} of them lost to slow pictures, ${slow}`);
    }
    if (n === 4 && act !== 'close') {
      const s = await ship();
      if (s.dust === 0) throw new Error('the dust is gone before the fire');
      await until(() => window.__lw.ignite().on, 'the fire');
      // the goal still speaks of the way to her: nothing of the screen stands before the fire
      const over = await page.evaluate(() => ['.hud', '.touch', '#prompt', '#hint'].filter((q) => { const e = document.querySelector(q); return e.offsetWidth && getComputedStyle(e.closest('.hud') ?? e).opacity !== '0'; }));
      if (over.length) throw new Error('over the fire stand ' + over);
      await until(() => window.__lw.shipPose().dust === 0, 'the dust shaken off');
    }
    await until(() => !document.querySelector('#reward').hidden && window.__lw.S().phase === 'reward', 'the reward');
    const s = await ship(), o = await page.evaluate(() => ({ cls: document.querySelector('#stage').matches('.firing,.mending'), cine: !!window.__lw.op().cineCam, carry: window.__lw.S().carry }));
    if (s.is !== POSE[n] || s.parts !== n) throw new Error('after it: ' + JSON.stringify(s));
    if ((o.cine && n > 1) || o.carry || o.cls) throw new Error('left behind: ' + JSON.stringify(o));
    if (errors.length) throw new Error('errors on the page');
    console.log('ok', n, how);
  } catch (e) {
    bad++;
    console.log('FAIL', n, how, '-', e.message, errors.join(' | '));
  }
  await ctx.close();
}
await b.close();
process.exitCode = bad ? 1 : 0;
