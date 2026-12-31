// The opening skipped while the ship is seen in space, in the fall, in the dark and on the way out of Bolt's eyes; then in the middle of Mira's first word, again and again, half a second later each time: the view, the
// windows and the picture's brightness must always be as in play. Real speed (no reduced motion), in one small window.
// LW_URL as in opening.mjs; LW_FROM, LW_TO, LW_STEP in seconds (0, 7, 0.5).
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL = process.env.LW_URL || 'http://localhost:4173/', num = (k, d) => Number(process.env[k] ?? d);
const FROM = num('LW_FROM', 0), TO = num('LW_TO', 7), STEP = num('LW_STEP', 0.5);
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const browser = await chromium.launch({
  executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await (await browser.newContext({ viewport: { width: 420, height: 200 }, deviceScaleFactor: 1 })).newPage();
const errors = [], fails = [];
page.on('pageerror', (e) => errors.push(e.message));
const until = (fn, arg, what) => page.waitForFunction(fn, arg, { timeout: 120000, polling: 30 }).catch(() => { throw new Error('timed out waiting for: ' + what); });
await page.addInitScript(() => {
  // a page behind another app: told so, and given no frames
  let gone = false;
  const raf = window.requestAnimationFrame.bind(window), q = [];
  Object.defineProperty(document, 'hidden', { get: () => gone });
  window.requestAnimationFrame = (f) => (gone ? q.push(f) : raf((t) => (gone ? q.push(f) : f(t))));
  window.__away = (v) => {
    gone = v;
    document.dispatchEvent(new Event('visibilitychange'));
    if (!v) for (const f of q.splice(0)) raf(f);
  };
});
try {
  await page.goto(URL, { waitUntil: 'load', timeout: 240000 });
  await until(() => window.__lw && window.__lw.frames > 1, null, 'game running');
  const again = () => page.evaluate(() => {
    if (window.__lw.S().phase !== 'cold') document.querySelector('#againOp').click();
    document.querySelector('#start').click();
  });
  const EARLY = [
    ['at once', () => true], ['the lit ship', () => window.__lw.spaceNow().shot === 'O1' && window.__lw.movie().veil < 0.2], ['the dark ship', () => window.__lw.spaceNow().shot === 'O2' && document.querySelector('#sub').textContent.length > 3],
    ['the plain', () => window.__lw.landingNow().shot === 'L0'], ['the count', () => /3、2/.test(document.querySelector('#sub').textContent)], ['the evening', () => window.__lw.nightNow() > 0.2], ['the night', () => window.__lw.nightNow() > 1.8], ['the morning', () => window.__lw.nightNow() > 3.4], ['his eyes', () => !document.querySelector('#cue').hidden],
    ['the closer look', () => window.__lw.bolt().fov < 45], ['the way up', () => window.__lw.op().pull], ['over the plain', () => window.__lw.op().cineCam], ['the way down', () => window.__lw.op().canMove],
  ];
  if (FROM === 0) {
    // skipped while the set is still being made, and begun again at once: one opening runs, not two in each other's words
    await page.evaluate(() => {
      const said = (window.__said = []);
      new MutationObserver(() => { const t = document.querySelector('#sub').textContent; if (t && t !== said.at(-1)) said.push(t); }).observe(document.querySelector('#sub'), { childList: true, characterData: true, subtree: true });
    });
    const making = await page.evaluate(() => (document.querySelector('#start').click(), window.__lw.spaceNow().state));
    await page.waitForTimeout(150);
    await page.evaluate(() => { document.querySelector('#skip').click(); document.querySelector('#againOp').click(); document.querySelector('#start').click(); });
    // ... and somebody looks away in each of the shots: the picture waits, and the alarm does not speak to nobody
    for (const shot of ['O1', 'O2', 'L0']) {
      await until((s) => (window.__lw.spaceNow().shot ?? window.__lw.landingNow().shot) === s && window.__lw.movie().veil < 0.7, shot, shot);
      const [veil, said0] = await page.evaluate(() => (window.__away(true), [window.__lw.movie().veil, window.__said.length]));
      await page.waitForTimeout(8000);
      const s = await page.evaluate(() => { const r = { shot: window.__lw.spaceNow().shot ?? window.__lw.landingNow().shot, veil: window.__lw.movie().veil, said: window.__said.length }; window.__away(false); return r; });
      const ok = s.shot === shot && s.veil === veil && s.said === (shot === 'L0' ? said0 : 0);
      if (!ok) fails.push('away in ' + shot);
      log(ok ? '  ok:' : '  FAILED:', 'looked away for 8 s in ' + shot, ok ? '' : JSON.stringify(s));
    }
    await until(() => !document.querySelector('#cue').hidden, null, 'the first press');
    const said = await page.evaluate(() => window.__said), starts = said.filter((t, i) => !i || !t.startsWith(said[i - 1])).length;
    if (starts !== 2) fails.push(`two lines before the crash, ${starts} begun`);
    log(starts === 2 ? '  ok:' : '  FAILED:', `skipped (the set: ${making}) and begun again: one opening runs`, starts === 2 ? '' : JSON.stringify(said));
    await page.evaluate(() => document.querySelector('#skip').click());
  }
  if (FROM === 0) for (const [name, when] of EARLY) {
    await again();
    // watched, and skipped, from inside the page: asked from outside, on a slow machine, a moment of one second goes by between two questions
    await until(([when, press]) => {
      if (new Function('return (' + when + ')()')()) return document.querySelector('#skip').click(), true;
      if (press && !document.querySelector('#cue').hidden) window.__lw.op().press = true;
      return false;
    }, [String(when), name !== 'his eyes'], name);
    await until(() => window.__lw.S().phase === 'play', null, 'play');
    await page.waitForTimeout(1200);
    const s = await page.evaluate(() => ({ shot: window.__lw.spaceNow().shot ?? window.__lw.landingNow().shot, unseen: window.__lw.plainState().unseen, night: window.__lw.nightNow() != null || window.__lw.nightTraces().join() !== '0,0,1' || window.__lw.plainState().focus != null || window.__lw.plainState().tau % 1 !== 0, veil: window.__lw.movie().veil, lids: document.querySelector('#lids').className, cine: !!window.__lw.op().cineCam, pull: !!window.__lw.op().pull, sub: document.querySelector('#sub').textContent, fp: window.__lw.bolt().fp, fov: window.__lw.bolt().fov, phase: window.__lw.S().phase }));
    const ok = !s.shot && !s.unseen && !s.night && s.veil === 0 && /open/.test(s.lids) && !s.cine && !s.pull && !s.sub && !s.fp && Math.abs(s.fov - 55) < 6 && s.phase === 'play';
    if (!ok) fails.push(name);
    log(ok ? '  ok:' : '  FAILED:', 'skipped at: ' + name, ok ? '' : JSON.stringify(s));
  }
  for (let at = FROM; at <= TO + 1e-6; at += STEP) {
    await page.evaluate(() => {
      if (window.__lw.S().phase !== 'cold') document.querySelector('#againOp').click(); // the end card's 「オープニングから遊ぶ」
      document.querySelector('#start').click();
    });
    await until(() => !document.querySelector('#cue').hidden, null, 'eye cue');
    await page.evaluate(() => (window.__lw.op().press = true));
    await until(() => window.__lw.op().canMove, null, 'Bolt can move');
    await page.evaluate(() => window.__lw.teleport(1.65, -6.2));
    await until(() => window.__lw.op().actLabel === '叩く', null, 'whack');
    await page.evaluate(() => (window.__lw.op().press = true));
    await until(() => document.querySelector('#hint').textContent.includes('もう一回') && !document.querySelector('#hint').hidden, null, 'second whack');
    await page.evaluate(() => (window.__lw.op().press = true));
    await until(() => !!window.__lw.op().cineCam, null, 'the shot of the ship');
    await page.waitForTimeout(at * 1000);
    const before = await page.evaluate(() => {
      const r = { text: document.querySelector('#sub').textContent, cine: !!window.__lw.op().cineCam };
      document.querySelector('#skip').click();
      return r;
    });
    await until(() => window.__lw.S().phase === 'play', null, 'play');
    await page.waitForTimeout(900); // whatever was still waiting has woken up by now
    const s = await page.evaluate(() => ({ cine: window.__lw.op().cineCam, phase: window.__lw.S().phase, sub: document.querySelector('#sub').textContent, hold: window.__lw.hold(), ...window.__lw.mira() }));
    const ok = !s.cine && s.override === null && s.litIdx.join() === '0,4,8' && s.hold === 1 && !s.sub && !s.who && !s.metRocket && s.phase === 'play';
    if (!ok) fails.push(at);
    log(ok ? '  ok:' : '  FAILED:', `skipped ${at.toFixed(1)} s in (「${before.text}」${before.cine ? '' : ', after the shot'})`, ok ? '' : JSON.stringify(s));
  }
  if (errors.length || fails.length) throw new Error([...errors, ...fails.map((f) => `skip at ${f} s`)].join('; '));
  log('PASS: the opening can be skipped at any moment');
} catch (e) {
  log('FAIL:', e.message);
  process.exitCode = 1;
}
await browser.close();
