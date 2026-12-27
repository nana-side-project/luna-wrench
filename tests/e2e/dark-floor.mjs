// The first trial of chapter 2, the light in the dark, played from the start button to the grains over the ice, with keys and nothing
// else: down the ramp, his face in the mirror, three plates by the lamp, the fallen mirror, two mirrors turned, the ice. On the way it
// stands lost for a while (Mira has to help), lets go of a mirror in the wrong place, throws sand into a beam, and loads the page anew three times,
// once in the middle of the last scene.
// Then it looks that the finished game knows nothing of all this.
//   LW_URL=http://localhost:4173/ node tests/e2e/dark-floor.mjs [folder for pictures]
// The page's clock is moved on by hand (clock.mjs), so a slow machine plays at the pace of a real one, and the time told at the end is the player's.
import fs from 'node:fs';
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL = process.env.LW_URL || 'http://localhost:4173/', shots = process.argv[2];
if (shots) fs.mkdirSync(shots, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, reducedMotion: 'no-preference' }), errors = [];
await ctx.addInitScript(heldClock);
let page, secs = 0;
const ok = (yes, what) => { if (!yes) throw new Error('not so: ' + what); console.log(`  ${secs.toFixed(0).padStart(4)} s  ${what}`); };
async function open(q) {
  await page?.close();
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL + q, { timeout: 120000 });
  await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 240000, polling: 100 });
  await page.evaluate(() => { window.__film.hold(); window.__film.timers = true; });
}
/** n steps of 1/20 s; every one is worked out, only the last is drawn if asked for. */
const step = async (n = 1, draw = false) => { secs += n / 20; return page.evaluate(([n, draw]) => { for (let i = 0; i < n; i++) { window.__film.blind = !(draw && i === n - 1); window.__film.step(50); } const v = window.__lw.visit(); return { ...v, bolt: window.__lw.bolt(), phase: window.__lw.S().phase, sub: document.querySelector('#sub').textContent }; }, [n, draw]); };
const until = async (f, what, most = 60) => { for (let i = 0; i < most * 5; i++) { const s = await step(4); if (f(s)) return s; } throw new Error(`timed out: ${what} ${JSON.stringify(await step())}`); };
let pics = 0;
const shot = async (name) => { if (!shots) return; await step(1, true); await page.evaluate(() => { const g = document.querySelector('#gl'), c = document.createElement('canvas'); c.id = 'copy'; c.width = g.width; c.height = g.height; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; window.__film.blind = false; window.__film.step(16); c.getContext('2d').drawImage(g, 0, 0); g.after(c); }); await page.screenshot({ path: `${shots}/${String(++pics).padStart(2, '0')}-${name}.png`, timeout: 120000 }); await page.evaluate(() => document.querySelector('#copy').remove()); };
/** From the crater's own directions: u east, v north of its middle. */
const L = (u, v) => ({ x: -25 + u, z: 262 - v });
const press = async (k) => { await page.keyboard.down(k); await step(2); await page.keyboard.up(k); };
/** He walks there: the view turns to it, W is held. stop: what ends the walk before. */
async function go(u, v, near = 0.8, stop = null) {
  const p = L(u, v);
  await page.keyboard.down('w');
  for (let i = 0; ; i++) {
    const s = await step(2);
    const d = Math.hypot(p.x - s.bolt.x, p.z - s.bolt.z);
    if (d < near || stop?.(s)) break;
    if (i > 900) throw new Error(`does not get to ${u}, ${v}: ${JSON.stringify(s.bolt)}`);
    await page.evaluate((a) => window.__lw.cam({ yaw: a + Math.PI }), Math.atan2(p.x - s.bolt.x, p.z - s.bolt.z));
  }
  await page.keyboard.up('w');
  return step(4);
}
/** He turns with the view, on the spot, until the lamp shows what is looked for. */
async function look(f, what, most = 14) {
  for (let i = 0; i < most * 5; i++) {
    const s = await step(4);
    if (f(s)) return s;
    await page.evaluate(() => { const a = window.__lw.bolt().yaw + 0.12; window.__lw.cam({ yaw: a }); });
    await page.keyboard.down('w'); await step(1); await page.keyboard.up('w');
  }
  throw new Error('not found: ' + what);
}
/** A mirror turned with the stick until it stands within `off` of a direction. */
async function aim(which, to, key, off) {
  const apart = (a) => Math.abs(Math.atan2(Math.sin(a - to), Math.cos(a - to)));
  await page.keyboard.down(key);
  for (let i = 0; apart((await step()).turn[which]) > off; i++) if (i > 400) throw new Error('the mirror does not turn');
  await page.keyboard.up(key);
}
try {
  await open('?tier=phone&try=dark');
  await page.evaluate(() => document.querySelector('#start').click());
  await until((s) => s.phase === 'play' && s.chapter === 2, 'the rim');
  ok((await step()).lamp === 0, 'he stands on the rim, in the sun, the lamp out');
  await shot('rim');
  for (const [u, v] of [[-5, 18.2], [-10, 13.4], [-15, 8.6], [-18.4, 5.4]]) await go(u, v);
  let s = await go(-14, 3);
  ok(s.lamp > 0.9 && s.bolt.x < -30, 'down on the floor, the lamp on');
  await shot('floor');
  await go(3, 1.2, 1, (s) => s.seen);
  await until((s) => s.phase === 'play' && s.seen, 'his face in the mirror', 40);
  ok(true, 'he has seen himself, and knows what to look for: ' + (await step()).goal.t);
  ok((await step()).plates === 0 && (await step()).deed !== 'aimNear', 'nothing is found without looking, and the mirror cannot be turned yet');
  s = await until((s) => s.told > 0, 'help from Mira', 60);
  ok(await page.evaluate(() => !document.querySelector('#ask')?.hidden), 'whoever stands lost hears her, and may ask');
  // on the spot by the mirror, once round: they twinkle, but none is found from here
  for (let i = 0; i < 50; i++) { await page.evaluate(() => window.__lw.cam({ yaw: window.__lw.bolt().yaw + 0.14 })); await page.keyboard.down('w'); await step(1); await page.keyboard.up('w'); s = await step(2); }
  ok(s.plates === 0, 'a turn on the spot finds nothing: he has to go there');
  await page.evaluate(() => { const b = window.__lw.bolt(); window.__lw.cam({ yaw: Math.atan2(-37 - b.x, 263 - b.z) + Math.PI, face: Math.atan2(-37 - b.x, 263 - b.z) }); });
  s = await step(40);
  ok(s.plates === 0 && s.goal.t.startsWith('光ったほう'), 'the lamp rests on the twinkle: now the goal is to go there');
  // to the west, by the lamp
  await go(-6, 0.5, 1, (s) => s.plates > 0);
  if ((await step()).plates < 1) await look((s) => s.plates > 0, 'the first plate');
  ok(true, 'the first plate answers the lamp');
  await go(-6.5, 3.2, 1);
  await look((s) => s.plates > 1, 'the second plate');
  ok(true, 'the second');
  await go(-4, 4.2, 1.6);
  await step(20);
  await open('?tier=phone&try=dark');
  await page.evaluate(() => document.querySelector('#continue').click());
  s = await until((s) => s.phase === 'play', 'the game goes on');
  ok(s.plates === 2 && s.seen && s.lampWant !== 0, 'loaded anew: two plates are still found');
  await go(-4.5, -2.5, 1);
  await look((s) => s.plates > 2, 'the third plate');
  ok(true, 'the third');
  await go(-2.6, -9.6, 1);
  await go(3.4, -9.6, 0.8);
  ok((await until((s) => s.deed === 'raise', 'the fallen mirror')).goal.t.includes('鏡'), 'at the fallen mirror');
  await press('e');
  await until((s) => s.up > 0.4, 'the mirror comes up');
  await shot('raising');
  s = await until((s) => s.phase === 'play' && s.up === 1, 'the mirror stands', 30);
  ok(s.state[0] === 'solved' && s.state[1] === 'active', 'it stands');
  // to the lit one
  await go(3.6, -6, 0.8);
  await go(4.6, -1.4, 0.7);
  ok((await step()).deed === 'aimNear', 'at the mirror in the light');
  await press('e');
  await step(20);
  await aim('near', -0.9, 'a', 0.1);
  s = await until((s) => s.sub.startsWith('岩に当たってる'), 'her word for it', 40);
  ok(s.on[2] === 0, 'straight to the ice there is the boulder: she sees it with him, while he still holds the mirror');
  await until((s) => !s.sub, 'she has said it', 20);
  await press('e');
  s = await step(30);
  ok(s.aim === null && !s.sub, 'let go there, and she does not say it twice');
  // sand into the beam from the rim
  await go(2.5, 5, 0.8);
  await page.evaluate(() => { const b = window.__lw.bolt(); const a = Math.atan2(-19 - b.x, 258 - b.z); window.__lw.cam({ yaw: a + Math.PI, face: a }); });
  await step(6);
  ok((await step()).deed === 'throw', 'with free hands he may throw sand');
  await press('e');
  s = await step(26);
  ok(s.said.sand, 'the ball bursts in the light, and shows its way');
  await shot('sand');
  await go(4.4, 1.4, 0.7);
  await press('e');
  await step(20);
  // the stick held: over the far mirror and on; it flashes, and does not stay
  await page.keyboard.down('a');
  await step(150);
  ok((await step()).on[2] === 0, 'turning on and on finds nothing by itself');
  await page.keyboard.up('a');
  await aim('near', 0, 'a', 0.12);
  s = await until((s) => s.on[2] === 1, 'the light reaches the second mirror', 10);
  ok(s.turn.near === 0 || Math.abs(s.turn.near) < 1e-6, 'it comes to rest by itself');
  await shot('second');
  await step(60);
  s = await step();
  ok(Math.hypot(s.bolt.x + 20, s.bolt.z - 262) < 3.5 && s.deed === 'throw', 'a press too many at the mirror that stands right does not turn it away again');
  await open('?tier=phone&try=dark');
  await page.evaluate(() => document.querySelector('#continue').click());
  s = await until((s) => s.phase === 'play', 'the game goes on');
  ok(s.on[2] === 1 && s.up === 1, 'loaded anew: the light still stands');
  await go(8.6, -3, 1);
  await go(8.4, -8, 0.8);
  await go(7.2, -11, 0.6);
  ok((await step()).deed === 'aimFar', 'at the second mirror');
  await press('e');
  await step(20);
  await aim('far', -Math.PI / 2, 'a', 0.12);
  await until((s) => s.phase === 'cine', 'the light goes to the ice', 10);
  await step(40);
  await open('?tier=phone&try=dark');
  await page.evaluate(() => document.querySelector('#continue').click());
  s = await until((s) => s.phase === 'cine' && s.busy, 'the last scene, from its beginning', 20);
  ok(true, 'the page closed in the last scene: he sees it when he comes back, and need not turn the mirror again');
  await until((s) => s.ice > 8, 'light in the ice', 40);
  await shot('ice');
  s = await until((s) => s.phase === 'play', 'the end of the scene', 60);
  ok(s.over && s.state[1] === 'solved' && s.won > 0.9, 'light stands in the ice');
  await step(40);
  await shot('after');
  await page.evaluate(() => window.__lw.visitDo('finale'));
  await step(60);
  await page.keyboard.press('Enter');
  await step(24);
  await page.keyboard.press('Enter');
  s = await until((s) => s.phase === 'play', 'the scene left', 4);
  ok(s.phase === 'play' && s.ice >= 0 && s.on.every((x) => x === 1), 'the last scene can be left, and leaves the same light behind');
  const all = secs;
  const keys = await page.evaluate(() => Object.keys(localStorage));
  ok(keys.length > 0 && keys.every((k) => k.startsWith('try-dark:')), "the trial has not touched the player's own game");
  // the finished game
  await open('?tier=phone');
  s = await step(2);
  ok(s.state.every((x) => x === 'locked' || x === undefined) && (await page.evaluate(() => document.querySelector('#continue')?.hidden !== false || !document.querySelector('#continue'))), 'the finished game knows no such chapter');
  await page.evaluate(() => { document.querySelector('#start').click(); });
  s = await step(20);
  ok(s.chapter === 1 && s.phase !== 'play', 'its start button begins chapter 1');
  if (errors.length) throw new Error('errors on the page: ' + errors.join(' | '));
  console.log(`dark floor: ok, ${(all / 60).toFixed(1)} minutes of play`);
} catch (e) {
  console.log('FAIL', e.message, errors.join(' | '));
  if (shots) await shot('fail').catch(() => {});
  process.exitCode = 1;
}
await b.close();
