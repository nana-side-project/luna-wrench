// Visual parity capture: puts the reference prototype or the port into the same states through window.__lw and
// screenshots each one (cold screen, start view, VIEW with the photo, puzzle 2 signal arc, puzzle 3 sun at .3 and TAU3,
// puzzle 4 cold zone, test-fire flame, reward, end screen).
// usage: node tests/e2e/visual-parity.mjs proto|port desk|touch [a,b,c,...]
// The port needs a server at LW_URL (default http://localhost:4173/); the prototype loads three r128 from cdnjs.
// Screenshots go to LW_VIS_OUT (default /tmp/lw-vis) as <target>-<mode>-<state>.png; compare pairs by eye or by pixel diff.
import fs from 'node:fs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const [target, mode, only] = process.argv.slice(2);
const OUT = process.env.LW_VIS_OUT || '/tmp/lw-vis';
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
const log = (...a) => console.log(`[${target}/${mode} ${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
const browser = await chromium.launch({
  executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const touch = mode === 'touch';
const ctx = await browser.newContext({
  viewport: touch ? { width: 844, height: 390 } : { width: 900, height: 560 },
  hasTouch: touch, isMobile: touch, deviceScaleFactor: 1,
});
const page = await ctx.newPage();
page.on('pageerror', (e) => log('[pageerror]', e.message));
page.on('console', (m) => { if (m.type() === 'error') log('[console]', m.text()); });
const SLOW = 300000;
const frames = (n) => page.evaluate((n) => new Promise((r) => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const until = (fn, arg, what) => page.waitForFunction(fn, arg, { timeout: SLOW, polling: 200 }).catch(() => { throw new Error('timeout: ' + what); });
const shot = async (name) => { await page.screenshot({ path: `${OUT}/${target}-${mode}-${name}.png` }); log('shot', name); };
const want = (s) => !only || only.split(',').includes(s);
const lw = (fn, arg) => page.evaluate(fn, arg);

if (target === 'proto') {
  await page.setContent(fs.readFileSync(new URL('../../reference/prototype-v13.html', import.meta.url), 'utf8'), { waitUntil: 'load', timeout: SLOW });
} else {
  await page.goto(process.env.LW_URL || 'http://localhost:4173/', { waitUntil: 'load', timeout: SLOW });
  await page.evaluate(() => localStorage.clear());
}
await until(() => !!window.__lw, null, '__lw');
await frames(4);
await page.mouse.move(1, 1);
if (want('a')) await shot('a-cold');

// (b) start + skip
await page.click('#start');
await until(() => !document.querySelector('#skip').hidden, null, 'skip visible');
await frames(2);
await page.click('#skip');
await until(() => window.__lw.S().phase === 'play', null, 'play');
await frames(5);
if (want('b')) await shot('b-start');

// (c) at VIEW looking at the rabbit
if (want('c')) {
  await lw(() => {
    const v = window.__lw.view(), r = window.__lw.rabbit();
    window.__lw.teleport(v.x, v.z);
    const az = ((Math.atan2(r.x - v.x, -(r.z - v.z)) * 180) / Math.PI + 360) % 360;
    window.__lw.look(-az * Math.PI / 180, false);
  });
  await frames(8);
  await shot('c-view');
}

// (d) puzzle 2
await lw(() => window.__lw.startP2());
await frames(6);
if (want('d')) await shot('d-p2');

// (e) puzzle 3
await lw(() => window.__lw.startP3());
await lw(() => {
  const r = window.__lw.rabbit();
  // stand 16 m south-west of the rabbit, look at it
  const x = r.x + 4, z = r.z + 16;
  window.__lw.teleport(x, z);
  const az = ((Math.atan2(r.x - x, -(r.z - z)) * 180) / Math.PI + 360) % 360;
  window.__lw.look(-az * Math.PI / 180, false);
  window.__lw.setSun(0.3);
});
await frames(8);
if (want('e')) await shot('e1-p3-sun03');
await lw(() => window.__lw.setSun(window.__lw.p3().tau3));
await frames(5);
if (want('e')) await shot('e2-p3-tau3');

// (f) puzzle 4 in a cold zone
await lw(() => window.__lw.startP4());
await lw(() => {
  const z = window.__lw.zones()[0];
  window.__lw.teleport(z.x + 1, z.z + 1);
});
await frames(8);
if (want('f')) await shot('f-p4-cold');

// (g) test fire
await lw(() => { const S = window.__lw.S(); S.found = true; S.carry = true; window.__lw.teleport(0, 5); });
await frames(4);
await page.keyboard.down('e');
await until(() => window.__lw.S().phase === 'cine', null, 'cine');
await page.keyboard.up('e');
log('cine');
await until(() => /^[321]/.test(document.querySelector('#sub').textContent) || window.__lw.ignite().on, null, 'countdown');
if (want('g')) await shot('g0-prefire');
await until(() => { const i = window.__lw.ignite(); return i.on && i.t > 0.6; }, null, 'flame');
if (want('g')) { await shot('g-fire'); await shot('g-fire2'); await shot('g-fire3'); }
await until(() => !document.querySelector('#rwNext').hidden, null, 'reward done');
await frames(2);
if (want('h')) await shot('h-reward');
await page.click('#rwNext');
await frames(4);
if (want('i')) await shot('i-end');
log('done');
await browser.close();
