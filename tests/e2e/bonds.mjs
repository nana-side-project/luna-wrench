// What iron does in the puzzles of chapter 1, and that nothing of it is there without iron (docs/ARCHITECTURE.md, "Iron in
// the puzzles"): a ball clears the signal (2), the basket carries the part, the small rabbit rock stands up while he waits
// (3), frost glitters where a ball comes down in the cold (4, all six cold places alike).
//   LW_URL=http://localhost:4173/ [LW_SHOTS=dir] node tests/e2e/bonds.mjs [ball strap ears cold]
import { askNext } from './gather-helper.mjs';

const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', shots = process.env.LW_SHOTS, SLOW = 150000, only = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' });
let page, failed = 0;
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const check = (ok, what, more = '') => { if (!ok) failed++; log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(more)); };
const at = (fn, arg, what) => page.waitForFunction(fn, arg, { timeout: SLOW, polling: 30 }).catch(() => { throw new Error('timed out waiting for: ' + what); });
const L = (fn, arg) => page.evaluate(fn, arg), bonds = () => L(() => window.__lw.bonds());
const frames = async (n) => { const f = await L(() => window.__lw.frames); await at((x) => window.__lw.frames >= x, f + n, 'frames'); };
const shot = async (n) => shots && page.screenshot({ path: `${shots}/bonds-${n}.png` });
const button = () => L(() => document.querySelector('#tThrow').className);
const heard = (name) => L((n) => window.__lw.sounds().filter((s) => s[1] === n).length, name);
const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

async function open() {
  page = await ctx.newPage();
  page.on('pageerror', (e) => { failed++; console.log('[pageerror]', e.message); });
  await page.goto(url + '?tier=phone', { timeout: SLOW });
  await at(() => window.__lw?.frames > 1, null, 'the page');
  await L(() => window.__lw.fastText(true));
}
await open();
await L(() => document.querySelector('#start').click());
await at(() => !document.querySelector('#skip').hidden, null, 'skip');
await L(() => document.querySelector('#skip').click());
await at(() => window.__lw.S().phase === 'play', null, 'puzzle 1');
await L(() => window.__lw.toGather(1));
await askNext(page, 2);
await at(() => !window.__lw.op().cineCam, null, 'her call');

const PARTS = {
  async ball() {
    log('puzzle 2, a ball passes the signal on');
    await L(() => { const l = window.__lw; l.maxStep = 0.12; l.teleport(4, -21); l.cam({ yaw: Math.atan2(4, -21), face: Math.atan2(-4, 21) }); l.iron(0); });
    await frames(3);
    check(/idle/.test(await button()) && !/new/.test(await button()), 'without iron the button is not lit', await button());
    check(!(await bonds()).clear, 'without iron the signal is muffled');
    await L(() => window.__lw.giveIron(20));
    await frames(2);
    check(/new/.test(await button()), 'with iron its rim is lit until the first throw', await button());
    await shot('ball-button');
    await L(() => {
      const l = window.__lw, after = () => { const b = l.balls()[0]; if (b?.way !== 'lie') return void requestAnimationFrame(after); l.teleport(b.x, b.z); };
      l.sounds(true);
      l.throwNow(25);
      requestAnimationFrame(after); // he is there the moment it lies: by itself it soon rolls to her
    });
    await at(() => window.__lw.bonds().ball, null, 'a ball up there');
    // every frame is kept by the page itself: this machine is too slow to ask for each
    await L(() => {
      const kept = (window.__seen = []), step = () => { const b = window.__lw.bonds(); kept.push([b.ball, b.clear, b.heard, b.flash]); if (b.ball) requestAnimationFrame(step); };
      step();
    });
    await frames(4);
    await shot('ball-beat');
    await at(() => !window.__lw.bonds().ball, null, 'the end of its flight');
    await frames(2);
    const up = (await L(() => window.__seen)).filter((x) => x[0]), beats = up.filter((x, i) => i && x[3] > up[i - 1][3]).length;
    let b = await bonds();
    check(up.length > 5 && up.every((x) => x[1] && x[2]), 'clear and heard as long as it flies', up);
    check(beats >= 4, `it beats while it flies (${beats} times)`, up);
    check(b.heard && !b.clear, 'afterwards it is muffled again, and he has heard it', b);
    check(!(await L(() => { const h = document.querySelector('#hint'); return !h.hidden && h.textContent.includes('跳んだ'); })), 'no words about a jump');
    check(!/new/.test(await button()), 'the rim is lit no longer', await button());
    // he runs after his first ball and picks it up: he has thrown all the same
    await at(() => !window.__lw.balls().length, null, 'he has it again');
    await frames(3);
    const g = await L(() => window.__lw.gather());
    check(g.back === 20 && !g.hits && !/new/.test(await button()), 'nor when he has picked his first ball up again', [g.back, g.hits, await button()]);
    // within 12 m of the antenna the signal is clear anyway, and nothing changes
    await L(() => { const l = window.__lw, t = l.t2(); l.giveIron(20); l.teleport(t.x + 4, t.z + 4); l.throwNow(); });
    await at(() => window.__lw.balls().some((x) => x.way === 'fly'), null, 'a throw beside the antenna');
    await frames(1);
    b = await bonds();
    check(b.clear && !b.ball, 'beside the antenna a ball changes nothing', b);
    await at(() => !window.__lw.balls().some((x) => x.way !== 'lie'), null, 'it lies');
    await L(() => { window.__lw.maxStep = 0.25; });
  },
  async ears() {
    log('puzzle 3, the small rabbit rock');
    await L(() => { const l = window.__lw; l.toGather(3); l.startP3(); l.setTools({ basket: 3 }); l.maxStep = 0.25; });
    await at(() => window.__lw.S().p === 3 && window.__lw.S().phase === 'play' && !window.__lw.op().cineCam, null, 'puzzle 3');
    await L(() => { const l = window.__lw; l.iron(0); });
    const wait = async (x, z, sun, n) => {
      await L(([x, z, sun, n]) => { const l = window.__lw; l.teleport(x, z); l.iron(n); l.setSun(sun); const r = l.rabbit(), a = Math.atan2(r.x - x, r.z - z); l.cam({ yaw: a + Math.PI, face: a, pitch: 0.24, dist: 8 }); }, [x, z, sun, n]);
      await frames(2);
      await page.keyboard.down('q');
      await at(() => window.__lw.S().waiting, null, 'he waits');
      await frames(6);
      const r = await L(() => ({ ...window.__lw.bonds().ears, back: window.__lw.gather().back, sun: window.__lw.sunDir(), bolt: window.__lw.bolt() }));
      return r;
    };
    const stop = async () => { await page.keyboard.up('q'); await frames(8); };
    let r = await wait(-14, 8, 0.1, 11);
    check(r.up === 0, 'with less than a dozen grains nothing happens', r);
    await stop();
    for (const [i, x, z, sun, n, size] of [[0, -14, 8, 0.1, 12, 0.9], [1, 10, 14, 0.6, 40, 1.4], [2, -40, -20, 0.8, 259, 1.4], [3, 20, -40, 0.12, 260, 1.8], [4, 32, 20, 0.7, 700, 1.8]]) {
      r = await wait(x, z, sun, n);
      const d = Math.hypot(r.x - r.bolt.x, r.z - r.bolt.z);
      check(r.up === 1 && r.size === size, `${n} grains: it stands ${size} m high`, r);
      check(r.off < 1e-3, 'turned the same way as the great one', r.off);
      check(near(r.to, Math.atan2(-r.sun.x, -r.sun.z)) < 0.1 && r.dark > 0.3, 'its shadow falls where every shadow falls', r);
      // the day runs on while he waits: from west by north to where it points at Earth no shadow of it may fall on him
      const past = [270, 300, 330, 0, 20, 40].map((az) => { const c = Math.sin((az * Math.PI) / 180), s = -Math.cos((az * Math.PI) / 180), bx = r.bolt.x - r.x, bz = r.bolt.z - r.z; return bx * c + bz * s < 0 ? 9 : Math.abs(bx * s - bz * c); });
      check(Math.min(...past) > 0.6, 'its shadow passes him by all day', past);
      check(r.back === n, 'no grain is used', r.back);
      check(d > 1 && d < 3.6, 'it stands beside him', d);
      await shot('ears-' + i);
      await stop();
      check((await bonds()).ears.up === 0, 'it flows back when he lets go');
    }
  },
  async cold() {
    log('puzzle 4, cold and iron');
    await L(() => { const l = window.__lw; l.toGather(3); l.maxStep = 0.12; });
    await at(() => window.__lw.S().p === 4 && window.__lw.S().phase === 'play' && !window.__lw.op().cineCam, null, 'puzzle 4');
    const zones = await L(() => window.__lw.zones());
    const drop = async (x, z) => { // a throw at the ship from beyond it, that comes down there
      await L(() => window.__lw.sounds(true));
      await L(([x, z]) => window.__lw.dropBall(x, z), [x, z]);
      await at(() => window.__lw.sounds().some((s) => s[1] === 'ballDown'), null, 'it comes down');
      await frames(1);
      return heard('frostUp');
    };
    for (const [i, z] of zones.entries()) {
      await L(([x, z]) => { const l = window.__lw, a = Math.atan2(x, z); l.teleport(x + Math.sin(a) * 6, z + Math.cos(a) * 6); l.cam({ yaw: a, face: a + Math.PI, pitch: 0.4, dist: 7 }); }, [z.x, z.z]);
      const n = await drop(z.x, z.z);
      check(n === 1, `cold place ${i + 1}: frost glitters`, n);
      if (i === 4) await shot('cold');
    }
    await L(() => window.__lw.teleport(16, 22));
    check((await drop(14, 18)) === 0, 'elsewhere it does not');
  },
  async strap() {
    log('the basket carries the part');
    const speed = async () => {
      await L(() => { const l = window.__lw; l.teleport(14, 20); l.cam({ yaw: 2.5, face: 2.5 + Math.PI }); });
      await page.keyboard.down('s');
      await frames(12);
      const v = (await L(() => window.__lw.bolt())).v;
      await page.keyboard.up('s');
      await frames(3);
      return v;
    };
    await L(() => { const l = window.__lw; l.startP2(); l.maxStep = 0.1; l.setTools({ basket: 0, width: 1 }); l.iron(30); });
    const free = await speed();
    // dug up: out of the hole it goes straight over his shoulder onto the rim
    await L(() => {
      const l = window.__lw, t = l.t2();
      l.setTools({ basket: 1 });
      l.maxStep = 0.05;
      l.teleport(t.x, t.z + 1.2);
      l.cam({ yaw: 0, face: Math.PI });
      const kept = (window.__seen = []), step = () => { const b = l.bonds(); if (b.part) kept.push([b.part.x, b.part.y, b.part.z, b.strapped]); if (kept.filter((x) => x[3]).length < 20) requestAnimationFrame(step); };
      step();
    });
    await page.keyboard.down('e');
    await at(() => window.__lw.S().found, null, 'dug up');
    await page.keyboard.up('e');
    await at(() => window.__seen.filter((x) => x[3]).length > 19, null, 'on the rim');
    const way = await L(() => window.__seen), leap = Math.max(...way.slice(1).map((x, i) => Math.hypot(x[0] - way[i][0], x[1] - way[i][1], x[2] - way[i][2])));
    check(leap < 0.7 && way.every((x) => Math.hypot(x[0], x[2]) < 2.5) && way.at(-1)[2] > 0.3, 'dug up it goes from the hole onto the rim without a leap', way);
    await L(() => { window.__lw.maxStep = 0.1; window.__lw.setTools({ basket: 0 }); });
    const arms = await speed();
    let b = await bonds();
    check(b.arms && !b.strapped && b.part.y > 0.8, 'without a basket he holds it in his arms', b);
    check(arms < free - 1, 'and walks slower', [arms, free]);
    await shot('strap-arms');
    await L(() => window.__lw.setTools({ basket: 1 }));
    const back = await speed();
    await frames(8);
    b = await bonds();
    check(!b.arms && b.strapped, 'with the first basket it is strapped on', b);
    check(Math.abs(back - free) < 0.3, 'and he runs as if he carried nothing', [back, free]);
    check(/idle/.test(await button()), 'he cannot throw meanwhile', await button());
    const face = await L(() => { const l = window.__lw; l.teleport(14, 20); l.cam({ yaw: 0.4, face: 0.4 + Math.PI }); return 0.4 + Math.PI; });
    await frames(3);
    b = await bonds();
    check(b.part.x * Math.sin(face) + b.part.z * Math.cos(face) < -0.3, 'it lies behind him', b.part);
    await shot('strap-back');
    // near her there is only the fitting, no handing in
    await L(() => { const l = window.__lw; l.teleport(4.2, 2.6); l.cam({ yaw: 1, face: 1 + Math.PI }); });
    await at(() => window.__lw.gather().inter === 'install', null, 'the part can be fitted, the sand waits');
    // a reload finds it where it was
    await L(() => { const l = window.__lw; l.teleport(14, 20); });
    await frames(3);
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await page.close();
    await open();
    await L(() => document.querySelector('#continue').click());
    await at(() => window.__lw.S().carry && window.__lw.S().phase === 'play', null, 'the saved game');
    await frames(3);
    b = await bonds();
    check(b.strapped && !b.arms && b.part, 'after a reload it lies there still', b);
    // the mending begins with it in his hands
    await L(() => { window.__lw.maxStep = 0.05; void window.__lw.mendPlay(window.__lw.S().p); });
    await at(() => window.__lw.mending(), null, 'the mending');
    check(!(await bonds()).strapped, 'to mend her with it he takes it into his hands', await bonds());
    await L(() => { window.__lw.maxStep = 0.25; });
  },
};
for (const [name, run] of Object.entries(PARTS)) if (!only.length || only.includes(name)) await run().catch(async (e) => { failed++; log('  FAIL', name, e.message); await shot('fail-' + name); });
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exitCode = failed ? 1 : 0;
