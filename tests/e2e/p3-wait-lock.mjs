// Regression test: in puzzle 3, holding Q (wait) while digging up the navigation core used to leave S.waiting true
// for good, so Bolt could never move or jump again (a soft lock inherited from the prototype).
// Needs a server at LW_URL (default http://localhost:4173/). Exits non-zero on failure or any page error.
import { leaveScene } from './leave-helper.mjs';
const PW = process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);

const URL = process.env.LW_URL || 'http://localhost:4173/';
const CHROME = process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium';
const SLOW = 240000; // software GL is slow

const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const errors = [];

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
const page = await ctx.newPage();
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log('[pageerror]', e.message);
});

const until = (fn, arg, what, timeout = SLOW) =>
  page.waitForFunction(fn, arg, { timeout, polling: 100 }).catch((e) => {
    throw new Error(`timed out waiting for: ${what} (${e.message.split('\n')[0]})`);
  });
const frames = () => page.evaluate(() => window.__lw.frames);

let failed = false;
try {
  await page.goto(URL, { waitUntil: 'load', timeout: SLOW });
  await until(() => window.__lw && window.__lw.frames > 1, null, 'game running');
  await page.evaluate(() => (localStorage.clear(), window.__lw.fastText(true)));
  await page.click('#start');
  await until(() => !document.querySelector('#skip').hidden, null, 'skip button');
  await leaveScene(page, () => window.__lw.S().phase !== 'op');
  await until(() => window.__lw.S().phase === 'play' && window.__lw.S().opened, null, 'play after skip');
  log('playing; jumping to puzzle 3');

  await page.evaluate(() => window.__lw.startP3());
  const p3 = await page.evaluate(() => window.__lw.p3().P3);
  const f0 = await page.evaluate(([x, z]) => {
    window.__lw.teleport(x, z);
    return window.__lw.frames;
  }, [p3.x, p3.z]);
  await until((f) => window.__lw.frames >= f + 2, f0, 'frames after teleport');

  // hold Q (wait) and E (dig) together until the core is found
  await page.keyboard.down('q');
  await until(() => window.__lw.S().waiting, null, 'waiting while Q is held');
  await page.keyboard.down('e');
  await until(() => window.__lw.S().found, null, 'core found');
  await page.keyboard.up('e');
  await page.keyboard.up('q');
  await until(() => window.__lw.S().carry, null, 'core carried');
  const f1 = await frames();
  await until((f) => window.__lw.frames >= f + 3, f1, 'frames after letting go');
  const s = await page.evaluate(() => ({ found: window.__lw.S().found, waiting: window.__lw.S().waiting }));
  log('after the dig:', JSON.stringify(s));
  if (s.waiting) throw new Error('S.waiting is still true after the core was found');

  // Bolt must be able to walk again
  const b0 = await page.evaluate(() => window.__lw.bolt());
  await page.keyboard.down('w');
  try {
    const f2 = await frames();
    await until((f) => window.__lw.frames >= f + 6, f2, 'frames while walking');
  } finally {
    await page.keyboard.up('w');
  }
  const b1 = await page.evaluate(() => window.__lw.bolt());
  const moved = Math.hypot(b1.x - b0.x, b1.z - b0.z);
  log('moved', moved.toFixed(3), 'm while holding W');
  if (moved < 0.05) throw new Error('Bolt did not move after the dig (soft lock)');
  if (errors.length) throw new Error('page error: ' + errors[0]);
  log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message);
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
