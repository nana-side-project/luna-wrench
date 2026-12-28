// The standard picture set of chapter 1, for judging the look: every kind of place, light and story moment, on a PC
// screen (1458 x 805) and, for the shots in PHONE, on a phone in landscape (844 x 390 touch, 2x).
//   LW_URL=http://localhost:4173/ LW_SHOTS=<folder> node tests/e2e/gallery.mjs [pc|phone] [name,name...]
// Without a mode both run side by side, in two browsers. Pictures are <mode>-<name>.png, and <mode>.json has the
// triangles and draw calls of each. The game runs in a tiny window between pictures and is frozen for each of them
// (__lw.freeze), because software GL needs seconds for a full-size frame. It checks no behaviour: run-all.mjs does.
import { leaveScene } from './leave-helper.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { askNext } from './gather-helper.mjs';
import { fileURLToPath } from 'node:url';

const OUT = process.env.LW_SHOTS || 'test-results/gallery';
const [mode, only] = process.argv.slice(2);
if (mode !== 'pc' && mode !== 'phone') {
  const run = (m) => new Promise((r) => spawn(process.execPath, [fileURLToPath(import.meta.url), m, ...(mode ? [mode] : [])], { stdio: 'inherit' }).on('exit', r));
  const codes = await Promise.all(['pc', 'phone'].map(run));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
fs.mkdirSync(OUT, { recursive: true });
const PHONE = ['first-third-person', 'first-word', 'talk-near', 'talk-far', 'rocket-arrive', 'plain-to-sun', 'plain-from-sun', 'carry', 'rabbit-photo', 'p3-morning', 'p3-noon', 'p3-evening', 'p3-night', 'test-fire'];
const phone = mode === 'phone', wanted = only ? only.split(',') : phone ? PHONE : null;
const want = (n) => !wanted || wanted.includes(n);
const FULL = phone ? { width: 844, height: 390 } : { width: 1458, height: 805 }, TINY = phone ? { width: 420, height: 195 } : { width: 364, height: 201 };

const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const t0 = Date.now(), log = (...a) => console.log(`[${mode} ${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s]`, ...a);
const browser = await chromium.launch({
  executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: TINY, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
const page = await ctx.newPage();
const errors = [], costs = {};
page.on('pageerror', (e) => errors.push(e.message) && log('[pageerror]', e.message));

const lw = (fn, arg) => page.evaluate(fn, arg);
const until = (fn, what, arg) => page.waitForFunction(fn, arg, { timeout: 240000, polling: 50 }).catch(() => { throw new Error('timed out waiting for: ' + what); });
const frames = async (n) => until((f) => window.__lw.frames >= f, 'frames', (await lw(() => window.__lw.frames)) + n);
const freeze = (on) => lw((on) => window.__lw.freeze(on), on);
const cam = (o) => lw((o) => window.__lw.cam(o), o);

/** Take the picture of this very moment at full size. */
async function shot(name) {
  if (!want(name)) return;
  await freeze(true);
  await page.setViewportSize(FULL);
  await frames(3); // paused frames: the resize
  const g = await lw(() => window.__lw.gfx()); // draws it
  await page.screenshot({ path: path.join(OUT, `${mode}-${name}.png`), timeout: 120000 });
  costs[name] = { tris: g.tris, shadowTris: g.shadowTris, calls: g.calls, shadowCalls: g.shadowCalls };
  log(name.padEnd(20), `${g.tris} tris (${g.shadowTris} shadow), ${g.calls} calls`);
  await page.setViewportSize(TINY);
  await freeze(false);
}
/** Stand Bolt at (x, z) facing `az` (compass degrees), with the camera behind him turned by `off` degrees. */
async function stand(x, z, az, { off = 0, pitch = 0.2, dist = 8, fp = false, fpPitch = 0.03, settle = 6 } = {}) {
  const r = Math.PI / 180;
  await lw(([x, z]) => window.__lw.teleport(x, z), [x, z]);
  await cam({ yaw: -(az + off) * r, pitch, dist, fp, fpPitch, face: Math.PI - az * r, free: null });
  await frames(settle);
  await cam({ yaw: -(az + off) * r, pitch, dist, fp, fpPitch });
  await frames(1);
}
const azTo = (x, z, tx, tz) => (Math.atan2(tx - x, -(tz - z)) * 180) / Math.PI;
/** Hold a key until something holds, then release it. `during` runs once the key is down. */
async function hold(key, fn, what, during) {
  if (during) await lw(() => (window.__lw.maxStep = 0.03));
  await page.keyboard.down(key);
  if (during) await during();
  await lw(() => (window.__lw.maxStep = 0.25));
  await until(fn, what);
  await page.keyboard.up(key);
}
const noText = () => page.addStyleTag({ content: '#toast,#hint{transition:none!important}' });

/** Dig up the current part (it is where Bolt stands), show him carrying it if asked, then install it. */
async function digAndInstall(p, { carry = false, sparks = false } = {}) {
  await stand(p.x, p.z, azTo(p.x, p.z, 0, 0), { off: 35, dist: 6, settle: 3 });
  await hold('e', () => window.__lw.S().found, 'part found', p.digShot && (async () => {
    await until(() => window.__lw.boltPose().dig > 0.5, 'digging pose');
    await shot('digging');
  }));
  await until(() => window.__lw.S().carry, 'part carried');
  if (carry && want('carry')) {
    await stand(-9, 13, azTo(-9, 13, 0, 0), { off: 28, dist: 5.5, settle: 14 });
    await shot('carry');
  }
  const front = `carry-front-${(await lw(() => window.__lw.S())).p}`;
  if (want(front)) {
    await stand(-9, 13, 100, { off: 150, dist: 4.5, settle: 14 });
    await shot(front);
  }
  await stand(0.9, 4.4, azTo(0.9, 4.4, 0, 0), { off: 38, dist: 5, pitch: 0.16, settle: 3 });
  await hold('e', () => window.__lw.S().phase !== 'play', 'installed', sparks && want('mending') ? async () => {
    await until(() => window.__lw.mending()?.beat > 1, 'the first blow of the mending');
    await shot('mending');
  } : null);
}
async function nextPuzzle(n) {
  await until(() => !document.querySelector('#reward').hidden && !document.querySelector('#rwNext').hidden, 'reward');
  await lw(() => document.querySelector('#rwNext').click());
  if (await lw(() => window.__lw.movie().id)) { // a short movie: leave it
    await leaveScene(page, () => !window.__lw.movie().id);
  }
  if (n) await askNext(page, n);
}
const memory = async (name) => {
  if (!want(name)) return;
  const url = await lw(() => window.__lw.memURL());
  fs.writeFileSync(path.join(OUT, `${mode}-${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
  log(name);
};

try {
  const u = new URL(process.env.LW_URL || 'http://localhost:4173/');
  u.searchParams.set('tier', phone ? 'phone' : 'pc');
  await page.goto(u.href, { waitUntil: 'load', timeout: 240000 });
  await until(() => window.__lw && window.__lw.frames > 2, 'game running');
  await noText();

  /* ---------- the opening ---------- */
  await lw(() => document.querySelector('#start').click());
  if (['wake-up', 'wake-up-outside', 'first-third-person'].some(want)) {
    await until(() => !document.querySelector('#cue').hidden, 'eye cue');
    await page.keyboard.press('e');
    if (phone) await lw(() => (window.__lw.op().press = true));
    await until(() => document.querySelector('#lids').classList.contains('open'), 'eyes open');
    if (want('wake-up-outside')) {
      // Bolt is not drawn while the view is his own: leave his eyes for one picture
      const b = await lw(() => { const b = window.__lw.bolt(); return { ...b, y: window.__lw.h(b.x, b.z) }; });
      await cam({ fp: false, free: { pos: [b.x + 2.6, b.y + 1.7, b.z + 1.8], look: [b.x, b.y + 0.3, b.z] } });
      await frames(1);
      await shot('wake-up-outside');
      await cam({ fp: true, free: null });
    }
    await page.waitForTimeout(700);
    await shot('wake-up');
    await until(() => window.__lw.op().pull && window.__lw.op().pull.u > 0, 'the view leaves his eyes');
    await until(() => !window.__lw.op().pull, 'third person');
    await frames(3);
    await shot('first-third-person');
  }
  await lw(() => document.querySelector('#skip').click());
  await until(() => window.__lw.S().phase === 'play', 'play');

  /* ---------- places, at dawn ---------- */
  if (want('ridge')) {
    await stand(9.3, -33.5, 195, { off: -12, dist: 7 });
    await shot('ridge');
  }
  if (want('night-passes')) {
    for (const [name, t] of [['evening', 0.5], ['night', 2.35], ['sunrise', 3.7], ['morning', 4.3]]) {
      await lw((t) => window.__lw.night(t), t);
      await frames(2);
      await shot('night-passes-' + name);
    }
    await lw(() => window.__lw.night(null));
  }
  if (want('old-groove')) {
    await stand(4.4, -24, 180, { dist: 7, pitch: 0.3 });
    await shot('old-groove');
  }
  if (want('rocket-arrive')) {
    await stand(4.2, -15.5, 195, { dist: 8 });
    await shot('rocket-arrive');
  }
  if (want('hatch')) {
    await stand(1.35, 4.1, azTo(1.35, 4.1, 0, 0), { off: 30, dist: 5 });
    await shot('hatch');
  }
  if (want('rocket-hole')) {
    await stand(-2.4, -6.2, azTo(-2.4, -6.2, 0, 0), { off: 20, dist: 6, pitch: 0.12 });
    await shot('rocket-hole');
  }
  if (want('under-engine')) {
    await stand(2.9, 2.1, azTo(2.9, 2.1, 0, 0), { off: 60, dist: 4, pitch: 0.05 });
    await shot('under-engine');
  }
  for (const [name, az] of [['plain-to-sun', 90], ['plain-from-sun', 270]]) {
    if (!want(name)) continue;
    await stand(18, 14, az);
    await page.keyboard.down('w');
    await until((x) => Math.abs(window.__lw.bolt().x - x) > 5, 'walked', 18);
    await shot(name);
    await page.keyboard.up('w');
  }
  if (want('ruined-base')) {
    await stand(46, 26, azTo(46, 26, 55.4, 32), { off: 15 });
    await shot('ruined-base');
  }
  if (want('valley')) {
    await stand(2, 70, 180, { dist: 9, pitch: 0.24 });
    await shot('valley');
  }
  if (want('first-person')) {
    await stand(6, 11, azTo(6, 11, 0, 0), { fp: true, fpPitch: 0.12, settle: 3 });
    await shot('first-person');
  }

  /* ---------- the rocket speaks ---------- */
  const says = async (text, speed, shown) => {
    await lw(([t, s]) => window.__lw.sayNow(t, s), [text, speed]);
    await until((t) => document.querySelector('#sub').textContent.includes(t), 'her line', shown);
  };
  const quiet = async () => {
    await lw(() => window.__lw.windows(null));
    await cam({ free: null });
    await until(() => !document.querySelector('#sub').dataset.who, 'the line has gone');
  };
  if (want('first-word')) {
    // the shot of the opening, held still
    await stand(1.65, -6.2, azTo(1.65, -6.2, 0, 0), { settle: 2 });
    await lw(() => {
      const s = window.__lw.shipShot();
      window.__lw.cam({ free: { pos: s.pos, look: s.look } });
      window.__lw.windows(s.three, 1, 0.45);
    });
    await says('……ボ……ル……ト？', 150, 'ト');
    await shot('first-word');
    await quiet();
  }
  for (const [name, x, z] of [['talk-near', 1.6, -6.2], ['talk-far', 20, -60]]) {
    if (!want(name)) continue;
    await stand(x, z, azTo(x, z, 0, 0), { off: 12 });
    await lw(() => window.__lw.windows(null, 1));
    await says('……ウサギ……ミミ……', 140, 'ミミ');
    await shot(name);
    await quiet();
  }

  /* ---------- puzzle 1 ---------- */
  const LATER = ['p2-rille', 'memory-3', 'p3-morning', 'p3-noon', 'p3-evening', 'p3-night', 'p4-wall', 'p4-wall-back', 'test-fire', 'repaired', 'carry-front-2', 'carry-front-3', 'carry-front-4'];
  await memory('memory-1');
  const v = await lw(() => window.__lw.view());
  if (['rabbit-photo', 'rabbit-photo-fp', 'digging', 'carry', 'carry-front-1', 'mending', ...LATER].some(want)) {
    await stand(v.x, v.z, 15, { settle: 3 });
    await until(() => window.__lw.S().matched, 'photo matched');
    await frames(12);
    await stand(v.x, v.z, 15, { settle: 1 });
    await shot('rabbit-photo');
    if (want('rabbit-photo-fp')) {
      await stand(v.x, v.z, 15, { fp: true, fpPitch: 0.14, settle: 3 });
      await shot('rabbit-photo-fp');
    }
  }
  if (['digging', 'carry', 'carry-front-1', 'mending', ...LATER].some(want)) {
    await digAndInstall({ ...(await lw(() => window.__lw.pumpAt())), digShot: want('digging') }, { carry: true, sparks: true });
    await nextPuzzle(2);
  }

  /* ---------- puzzles 2 to 4 ---------- */
  if (LATER.some(want)) {
    const t2 = await lw(() => window.__lw.t2());
    if (want('p2-rille')) {
      await stand(t2.x, t2.z, 110, { dist: 7 });
      await until(() => window.__lw.sig().clear, 'clear signal');
      await shot('p2-rille');
    }
    await digAndInstall(t2);
    await nextPuzzle(3);
    await memory('memory-3');
    const r = await lw(() => window.__lw.rabbit()), at = { x: r.x + 24, z: r.z + 10 };
    for (const [name, tau] of [['p3-morning', 0.12], ['p3-noon', 0.5], ['p3-evening', 0.74], ['p3-night', 0.9]]) {
      if (!want(name)) continue;
      await stand(at.x, at.z, azTo(at.x, at.z, r.x, r.z), { settle: 1 });
      await page.keyboard.down('q');
      await until(() => window.__lw.p3().waitK > 0.93, 'settled to wait');
      await lw((t) => {
        window.__lw.maxStep = 1e-4; // time all but stands still, or the sun would run on
        window.__lw.setSun(t);
      }, tau);
      await cam({});
      await frames(6);
      await shot(name);
      await lw(() => window.__lw.setSun(0.2)); // far from the moment when the key comes up
      await page.keyboard.up('q');
      await frames(2);
      await lw(() => (window.__lw.maxStep = 0.25));
    }
    if (['p4-wall', 'p4-wall-back', 'test-fire', 'repaired', 'carry-front-3', 'carry-front-4'].some(want)) {
      await lw(() => window.__lw.setSun(window.__lw.p3().tau3));
      await digAndInstall(await lw(() => window.__lw.p3().P3));
      await nextPuzzle(4);
      const p = await lw(() => window.__lw.p4());
      if (want('p4-wall-back')) {
        await stand(p.WALL_C.x + 4, p.WALL_C.z - 24, azTo(4, -24, 0, 0));
        await shot('p4-wall-back');
      }
      if (want('p4-wall')) {
        await stand(p.Z4.x, p.Z4.z, azTo(p.Z4.x, p.Z4.z, p.WALL_C.x, p.WALL_C.z), { off: 10 });
        await until(() => window.__lw.S().matched, 'words matched');
        await shot('p4-wall');
      }
      await digAndInstall(p.P4);
      await lw(() => (window.__lw.maxStep = 5)); // the fire burns by the clock: the flame grows by it too, however few pictures are drawn
      await until(() => window.__lw.ignite().on, 'engine burning');
      await until(() => window.__lw.ignite().t > 1.6, 'full flame');
      await shot('test-fire');
      await lw(() => (window.__lw.maxStep = 0.25));
      await nextPuzzle(0);
      if (want('repaired')) {
        await cam({ free: { pos: [-5.5, 3, -7], look: [0, 3, 0] } });
        await lw(() => (document.querySelector('#end').hidden = true));
        await frames(2);
        await shot('repaired');
      }
    }
  }
  if (errors.length) throw new Error('page error: ' + errors[0]);
  fs.writeFileSync(path.join(OUT, `${mode}.json`), JSON.stringify(costs, null, 1));
  log('done:', OUT);
} catch (e) {
  log('FAIL:', e.message);
  process.exitCode = 1;
}
await browser.close();
process.exit();
