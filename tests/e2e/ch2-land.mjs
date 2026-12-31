// The way from the mouth of the valley to the crater's rim, walked in the built game with real keys (docs/design/ch2-run.md, package land):
// he gets there, he runs up no wall, and he stops at the edge. And what the five views cost on a phone.
//   LW_URL as in run-all: npm run build && npx vite preview --port 4173 --strictPort
// The picture is drawn small, which changes neither triangles nor calls. Exits non-zero on any failed step or page error.
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', MAX = { tris: 300000, calls: 120 };
const browser = await chromium.launch({
  executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await (await browser.newContext({ viewport: { width: 211, height: 98 }, reducedMotion: 'reduce' })).newPage(), errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
const fail = (what) => { console.log('FAIL', what); process.exitCode = 1; };
const until = (fn, what, arg) => page.waitForFunction(fn, arg, { timeout: 120000, polling: 30 }).catch(() => { throw new Error('timed out: ' + what); });
const CH1 = { p: 4, phase: 'play', opened: true, matched: true, found: true, carry: false, done: true, hints: 0, times: [80, 90, 100, 110], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: true, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: 0, y: 0, z: 5 }, el: 10, tau: 0.54, rw: false, lined: 2 };
const SOLVED = { state: 'solved', flags: {}, hintStep: 0, hintClock: 0, time: 60 };
// everything of chapter 2 behind him but the crater; the land itself is put there by __lw.land
await page.addInitScript((s) => localStorage.setItem('lw-save-v2', JSON.stringify(s)), { v: 2, chapter: 2, tau: 0.73, fuel: 3, seen: ['ch1-A', 'ch1-B', 'ch1-C', 'c2-yui'], ext: { ch2: { at: 'south', clean: true } }, puzzles: { 'c2-crack': SOLVED }, bolt: { x: 1.5, z: 12, face: 0 }, ch1: CH1 });
await page.goto(url + '?tier=phone');
await until(() => window.__lw?.frames > 1, 'the page');
await page.evaluate(() => document.querySelector('#continue').click());
await until(() => window.__lw.S().phase === 'play', 'play');
await page.evaluate(() => { window.__lw.maxStep = 0.05; return window.__lw.land(true), window.__lw.bake(); });

/** Runs with W held, the view turned to each point in turn; jump: once, when it has begun to run. Gives up after so many pictures. */
async function run(points, { jump = false, most = 600, there = true } = {}) {
  await page.keyboard.down('w');
  for (const [x, z] of points) {
    if (jump) await page.keyboard.press(' ', { delay: 300 });
    const ok = await page.evaluate(([x, z, most]) => new Promise((done) => {
      const L = window.__lw, end = L.frames + most;
      const turn = () => {
        const b = L.bolt(), dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz);
        if (d < 1.2 || L.frames > end) return done(d < 1.2);
        L.cam({ yaw: -Math.atan2(dx, -dz) });
        requestAnimationFrame(turn);
      };
      turn();
    }), [x, z, most]);
    if (ok !== there) { fail(there ? `he does not get to ${x} ${z}: ${await at()}` : `nothing keeps him from ${x} ${z}`); break; }
  }
  await page.keyboard.up('w');
}
const put = (x, z) => page.evaluate(([x, z]) => window.__lw.teleport(x, z), [x, z]);
const at = async () => (await page.evaluate(() => window.__lw.ch2().bolt)).map((v) => +v.toFixed(1));
/** On his feet again, and what it costs from here with the camera behind him. */
async function look(name, x, z, az) {
  await put(x, z);
  await page.evaluate((az) => window.__lw.cam({ yaw: (-az * Math.PI) / 180, pitch: 0.2, dist: 8 }), az);
  const f = await page.evaluate(() => window.__lw.frames);
  await until((n) => window.__lw.frames >= n, 'pictures', f + 4);
  const { tris, calls } = await page.evaluate(() => window.__lw.gfx());
  console.log(name.padEnd(7), String(tris).padStart(7), 'triangles', String(calls).padStart(4), 'calls');
  if (tris > MAX.tris || calls > MAX.calls) fail(`over the budget: ${name}`);
}

for (const v of [['mouth', -6, 128, 200], ['fork', -11, 141, 205], ['slit', -22, 162, 235], ['trench', -31, 189, 180], ['rim', -20.5, 237, 185]]) await look(...v);

await put(-9, 137);
await run([[-14, 150], [-20, 160], [-27, 165.6], [-34, 170], [-36, 176], [-34, 184], [-31, 189]]);
console.log('at the trench', await at());
await run([[-29, 206]], { jump: true });
console.log('over it', await at());
await run([[-26, 222], [-24.5, 236]]);
await run([[-24.5, 244]], { most: 60, there: false });
const edge = await at();
console.log('at the edge', edge);
if (edge[2] > 239.7 || edge[1] < 1.5) fail('he is over the edge');
await put(-34, 170);
await run([[-52, 172]], { most: 80, there: false }); // up the west wall
const wall = await at();
console.log('at the wall', wall);
if (wall[1] > 3.5) fail('he runs up a wall');
for (const e of errors) fail(e);
await browser.close();
console.log(process.exitCode ? 'NOT PASSED' : 'passed');
