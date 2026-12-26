// What the busiest views of the gathering cost on a phone, after a long evening of digging: every hole and boot print the
// plain can keep, a full back, the hatch open, specks in the air, and the test fire. Fails over 300,000 triangles or 120
// draw calls (docs/ARCHITECTURE.md). LW_URL as in run-all.
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', MAX = { tris: 300000, calls: 120 };
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' })).newPage(), errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const until = (fn, what, arg) => page.waitForFunction(fn, arg, { timeout: 120000, polling: 30 }).catch(() => { throw new Error('timed out: ' + what); });
const frames = async (n) => { const f = await page.evaluate(() => window.__lw.frames); await until((x) => window.__lw.frames >= x, 'frames', f + n); };
let worst = { tris: 0, calls: 0 };
async function measure(what) {
  const { tris, calls } = await page.evaluate(() => window.__lw.gfx()), before = worst;
  worst = { tris: Math.max(worst.tris, tris), calls: Math.max(worst.calls, calls) };
  if (worst.tris > before.tris || worst.calls > before.calls) console.log(what, tris, calls);
  if (tris > MAX.tris || calls > MAX.calls) {
    console.log('FAIL over the budget:', what, tris, calls);
    process.exitCode = 1;
  }
}
try {
  await page.goto(url + '?tier=phone', { timeout: 120000 });
  await until(() => window.__lw?.frames > 1, 'boot');
  await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#start').click(); });
  await until(() => !document.querySelector('#skip').hidden, 'skip');
  await page.evaluate(() => document.querySelector('#skip').click());
  await until(() => window.__lw.S().phase === 'play', 'play');
  await page.evaluate(() => {
    const L = window.__lw;
    L.toGather(3);
    for (let i = 0; i < 80; i++) L.fx('hole', 6 + (i % 10) * 0.7, 0, 6 + Math.floor(i / 10) * 0.7);
    for (let i = 0; i < 70; i++) L.fx('prints', -10 + (i % 20), 0, 6 + Math.floor(i / 20));
  });
  await frames(3);
  // digging near by; each dig moves him on to the next untouched sand, and the third is the dearest view known
  for (const [y, r] of [[2.8, 7], [Math.PI, 7], [3.5, 7], [2.8, 7.6], [Math.PI, 7.6], [3.5, 7.6], [4.2, 7.6], [4.71, 7.6]]) {
    await page.evaluate(([y, r]) => { const L = window.__lw; L.maxStep = 0.25; L.toIron(r); L.cam({ yaw: y }); }, [y, r]);
    await until(() => window.__lw.gather().dark, 'dark sand before him');
    await page.evaluate(() => { const L = window.__lw; L.maxStep = 0.1; });
    await page.keyboard.down('e');
    for (let i = 0; i < 4; i++) { await frames(2); await measure(`digging, looking ${y}`); }
    await page.keyboard.up('e');
  }
  await page.evaluate(() => { window.__lw.maxStep = 0.25; window.__lw.giveIron(40); });
  // round the ship with a full back
  for (const r of [5.5, 9]) for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    await page.evaluate(([a, r]) => { const L = window.__lw; L.teleport(Math.sin(a) * r, Math.cos(a) * r); L.cam({ yaw: a, face: a + Math.PI }); }, [a, r]);
    await frames(2);
    await measure(`${r} m from the ship, bearing ${i * 30}`);
  }
  // the widest rake of chapter 1 with its magnets, at work on fresh dark sand, and a throw with a dozen balls lying about
  for (const [y, r] of [[2.8, 10], [Math.PI, 14], [4.2, 10]]) {
    await page.evaluate(([y, r]) => { const L = window.__lw; L.maxStep = 0.1; L.setTools({ width: 3, pull: 2, basket: 3, throw: 2 }); L.toIron(r); L.cam({ yaw: y, face: y + Math.PI }); }, [y, r]);
    await page.keyboard.down('w');
    for (let i = 0; i < 5; i++) { await frames(2); await measure(`raking, looking ${y}`); }
    await page.keyboard.up('w');
  }
  for (let i = 0; i < 12; i++) {
    await page.evaluate((i) => { const L = window.__lw; L.maxStep = 0.25; L.teleport(Math.sin(i / 3) * 52, Math.cos(i / 3) * 52); L.giveIron(20); L.throwNow(); }, i);
    await until((n) => window.__lw.balls().length > n, 'a ball', i);
  }
  for (const a of [0.6, 2.4, 4.69]) {
    await page.evaluate((a) => { const L = window.__lw; L.teleport(Math.sin(a) * 9, Math.cos(a) * 9); L.cam({ yaw: a, face: a + Math.PI }); L.giveIron(40); }, a);
    await frames(2);
    await page.keyboard.down('r');
    await until(() => window.__lw.lined()?.drawn, 'drawn back');
    await frames(2);
    await measure(`aiming, bearing ${a}`);
    await page.evaluate(() => { window.__lw.maxStep = 0.1; });
    await page.keyboard.up('r');
    for (let i = 0; i < 4; i++) { await frames(3); await measure(`a ball in the air, bearing ${a}`); }
    await page.evaluate(() => { window.__lw.maxStep = 0.25; });
    await until(() => !window.__lw.balls().some((b) => b.way === 'fly'), 'in');
  }
  // the ship with her new parts, past her at the rocks and the ruins: the most things at once
  for (const r of [9, 12]) for (const deg of [270, 281, 293]) {
    await page.evaluate(([a, r]) => { const L = window.__lw; L.maxStep = 0.25; L.teleport(Math.sin(a) * r, Math.cos(a) * r); L.cam({ yaw: a, face: a + Math.PI }); L.giveIron(700); }, [(deg * Math.PI) / 180, r]);
    await frames(3);
    await measure(`all tools, ${r} m, bearing ${deg}`);
    await page.keyboard.down('r');
    await until(() => window.__lw.lined()?.drawn, 'drawn back');
    await frames(2);
    await measure(`... aiming`);
    await page.evaluate(() => window.dispatchEvent(new Event('blur'))); // let go without a throw
    await page.keyboard.up('r');
  }
  // handing in
  for (const a of [0, Math.PI, 4.69, 5.2]) {
    await page.evaluate((a) => { const L = window.__lw; L.maxStep = 0.25; L.teleport(Math.sin(a) * 5.2, Math.cos(a) * 5.2); L.cam({ yaw: a, face: a + Math.PI }); L.giveIron(40); }, a);
    await until(() => window.__lw.gather().inter === 'give', 'hand in');
    await page.evaluate(() => { window.__lw.maxStep = 0.08; });
    await page.keyboard.down('e');
    for (let i = 0; i < 6; i++) { await frames(2); await measure(`handing in, bearing ${a}`); }
    await page.keyboard.up('e');
  }
  // the test fire
  await page.evaluate(() => { const L = window.__lw; L.maxStep = 0.25; L.startP4(); });
  await frames(2);
  await page.evaluate(() => { const L = window.__lw, p = L.p4().P4; L.teleport(p.x, p.z); });
  await frames(3);
  await page.keyboard.down('e');
  await until(() => window.__lw.S().carry, 'the igniter in his arms');
  await page.keyboard.up('e');
  await page.evaluate(() => { window.__lw.teleport(0, 4.6); });
  await until(() => window.__lw.gather().inter === 'install', 'at the ship');
  await page.keyboard.down('e');
  await until(() => window.__lw.ignite().on, 'engine burning');
  await page.keyboard.up('e');
  await until(() => window.__lw.ignite().t > 1.6, 'full flame');
  for (let i = 0; i < 3; i++) { await measure('the test fire'); await frames(4); }
  if (errors.length) throw new Error('errors on the page: ' + errors.join(' | '));
  console.log('worst', worst.tris, worst.calls, process.exitCode ? 'TOO MUCH' : 'ok');
} catch (e) {
  console.log('FAIL', e.message, errors.join(' | '));
  process.exitCode = 1;
}
await b.close();
