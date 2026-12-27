// A film of Bolt mending the ship, made on a machine that is far too slow to play it: the page's clock is held still and moved on
// by exactly one picture at a time, so every pose, ease and camera is the game's own. The sounds the game asked for are written down
// with their second, rendered through the real audio code and laid under the pictures.
//   node tools/film-mend.mjs <out folder> [--part 1 | --plates tear: the hand-in that closes the tear, with his blows on its last three plates, or first: the first plate] [--w 960] [--fps 30] [--from s --to s --every n] [--taps 0.5,0.9] [--fire s: so much of the test fire after part 4] [--reduced] [--name film] [--gain dB]
//   ... --bench width | basket | throw | pull [--level 2]: instead, a tool is made at the workbench, from the page with its cards to what comes after (these pictures are of the whole page)
// LW_URL: a built game; the sound needs LW_PORT (default 4611) free. Without sound: --silent. Pictures only: --stills.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { heldClock } from '../tests/e2e/clock.mjs';

const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const args = process.argv.slice(2), has = (n) => args.includes('--' + n), opt = (n, d) => (has(n) ? args[args.indexOf('--' + n) + 1] : d);
const out = path.resolve(args[0]), part = +opt('part', 1), W = +opt('w', 960), H = 2 * Math.round((W * 390) / 844 / 2), fps = +opt('fps', 30), every = +opt('every', 1), fire = +opt('fire', 2), from = +opt('from', 0), to = +opt('to', 99), name = opt('name', 'film');
const plates = opt('plates', null), bench = opt('bench', null), level = +opt('level', 1);
const taps = has('taps') ? opt('taps').split(',').map(Number) : null, URL = process.env.LW_URL || 'http://localhost:4173/', dir = path.join(out, name + '-frames');
fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(dir)) if (/^\d+\.jpg$/.test(f)) fs.unlinkSync(path.join(dir, f));

const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: W, height: H }, reducedMotion: has('reduced') ? 'reduce' : 'no-preference' })).newPage();
page.on('pageerror', (e) => console.log('ERROR', e.stack || e.message));
await page.addInitScript(heldClock);
if (plates) await page.addInitScript((tear) => localStorage.setItem('lw-save-v2', JSON.stringify({ v: 2, chapter: 1, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: tear ? { tools: { v: 1, up: true, visits: 1, lv: { width: 1 } }, iron: { v: 1, given: 12, toolAt: 12, back: 36, dug: 48 }, plates: { v: 1, bits: 1, good: 0 } } : { iron: { v: 1, back: 14, dug: 14 } }, ch1: { p: 2, gather: true, lined: 0, phase: 'play', opened: true, matched: false, found: false, carry: false, done: false, hints: 0, times: [80, 0, 0, 0], metRocket: true, t0: 0, B: { x: 3, y: 0, z: -4 }, el: 10, tau: 0, rw: false } })), plates === 'tear');
else if (part > 1) await page.addInitScript((p) => localStorage.setItem('lw-save-v2', JSON.stringify({ v: 2, chapter: 1, seen: ['ch1-A', 'ch1-B', 'ch1-C'], ext: {}, ch1: { p, phase: 'play', opened: true, matched: true, found: true, carry: true, done: false, hints: 0, times: [80, 0, 0, 0], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: true, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: 0, y: 0, z: 5 }, el: 10, tau: [0, 0, 0.2, 0.54][p - 1], rw: false } })), part);
await page.addInitScript(() => Object.defineProperty(AudioContext.prototype, 'outputLatency', { get: () => 0 })); // the film has no loudspeaker to wait for
const step = (ms, n = 1) => page.evaluate(([ms, n]) => { for (let i = 0; i < n; i++) window.__film.step(ms); return { ...window.__lw.S(), m: window.__lw.mending() }; }, [ms, n]);
const key = (type) => page.evaluate((type) => window.dispatchEvent(new KeyboardEvent(type, { key: 'e', code: 'KeyE', bubbles: true })), type);
/** The first part as in every game: he digs it up. */
async function dugUp() {
  await page.evaluate(() => (window.__lw.fastText(true), document.querySelector('#start').click()));
  await until(() => !document.querySelector('#skip').hidden);
  await page.evaluate(() => document.querySelector('#skip').click());
  await until(() => window.__lw.S().phase === 'play');
  await page.evaluate(() => window.__film.hold());
  // he digs the part up, as always
  await page.evaluate(() => { const p = window.__lw.pumpAt(); window.__lw.teleport(p.x, p.z - 0.8); window.__lw.cam({ face: 0 }); });
  await step(200, 2);
  await key('keydown');
  for (let i = 0; i < 60 && !(await step(240)).carry; i++);
  await key('keyup');
  if (!(await step(100)).carry) throw new Error('no part in his arms');
  await page.evaluate(() => { window.__lw.teleport(0, 5); window.__lw.fastText(false); });
  await step(100, 3);
}
/** At the open workbench, with enough in the ship. The first rake is made in the first iron, the others in puzzle 2. */
async function atBench() {
  await page.evaluate(() => (window.__lw.fastText(true), document.querySelector('#start').click()));
  await until(() => !document.querySelector('#skip').hidden);
  await page.evaluate(() => document.querySelector('#skip').click());
  await until(() => window.__lw.S().phase === 'play');
  await page.evaluate(() => window.__film.hold());
  await page.evaluate(([id, lv]) => {
    const L = window.__lw;
    L.toGather(1);
    if (id !== 'width' || lv > 1) L.endLine();
    if (id !== 'width') L.setTools({ width: 1, ...(id === 'pull' && { basket: 1, throw: 1 }), [id]: lv - 1 });
    else L.setTools({ width: lv - 1 });
  }, [bench, level]);
  await page.evaluate(() => (window.__film.blind = true));
  await step(200, bench === 'width' && level === 1 ? 5 : 60);
  // what Mira says as puzzle 2 begins is said before the film
  for (let i = 0, said = false; bench !== 'width' && i < 200; i++) {
    const on = await page.evaluate(() => { const e = document.querySelector('#sub'); return !!e.textContent.trim() && !e.hidden && getComputedStyle(e).opacity > 0; });
    if (said && !on) break;
    said ||= on;
    await step(100);
    await page.waitForTimeout(150);
  }
  await page.evaluate((first) => { const L = window.__lw; L.giveShip(first ? 12 : 900); if (!first) L.giveIron(14); L.toBench(); }, bench === 'width' && level === 1);
  await step(100, 10);
  await page.evaluate(() => window.__lw.openBench());
  await step(50, 24);
  await page.evaluate(() => (window.__film.blind = false));
  await page.waitForTimeout(600);
}
const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 180000, polling: 50 });
await page.goto(URL + '?tier=phone');
await until(() => window.__lw?.frames > 1);
if (bench) await atBench();
else if (part === 1 && !plates) await dugUp();
else {
  // a game with the part in his arms
  await page.evaluate(() => document.querySelector('#continue').click());
  await until(() => window.__lw.S().opened);
  await page.evaluate(() => window.__film.hold());
  if (plates) await page.evaluate(() => { const L = window.__lw, a = 2.52, r = 4.9; L.teleport(Math.sin(a) * r, Math.cos(a) * r); L.cam({ yaw: a - 0.35, face: a + Math.PI }); }); // he has come from the dark sand
  else for (let i = 0; i < 12 && !(await step(100)).carry; i++);
  await step(100, 30); // the light with which the page has warmed up its shaders is gone by then
}
await page.evaluate(() => (window.__lw.sounds(true), (window.__film.timers = true))); // the test fire goes by timers
if (!bench) await key('keydown');
if (taps) await key('keyup');
const t0 = await page.evaluate(() => performance.now() / 1000), frame = 1000 / fps;
const list = [...(taps ?? [])];
let n = 0, shot = 0, left = 1.2;
const CHOOSE = 0.8;
for (; ; n++) {
  const t = (n + 1) / fps;
  while (list.length && list[0] <= t) (list.shift(), await key('keydown'), await key('keyup'));
  const take = t >= from && t <= to && n % every === 0;
  if (bench) {
    if (Math.abs(t - CHOOSE) < 0.5 / fps) await page.evaluate((id) => document.querySelector(`.bench-page [data-tool=${id}]`).click(), bench);
    const r = await page.evaluate(([ms, take]) => { window.__film.blind = !take; window.__film.step(ms); return { open: window.__lw.tools().open, m: window.__lw.crafting(), busy: !!document.querySelector('.bench-page :is(.now,.next)') }; }, [frame, take]);
    if (take) await page.screenshot({ path: path.join(dir, String(++shot).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 93 });
    if (n % 30 === 0) console.log(t.toFixed(2), JSON.stringify(r));
    if (t > CHOOSE + 0.2 && !r.m && !r.busy && (left -= 1 / fps) <= 0) break;
    if (t > to) break;
    continue;
  }
  const r = await page.evaluate(([ms, take]) => {
    window.__film.blind = !take; // pictures nobody takes are not drawn
    window.__film.step(ms);
    const l = window.__lw.line(), m = window.__lw.mending() ?? (!document.querySelector('#prompt').hidden || window.__lw.gather().pouring || l.driving || l.mode === 'end' ? { line: l.mode, t: l.t, sub: document.querySelector('#sub').textContent } : null) ?? (window.__lw.S().phase === 'cine' ? { fire: window.__lw.ignite() } : null);
    return { m, jpg: m && take ? document.querySelector('#gl').toDataURL('image/jpeg', 0.93) : null };
  }, [frame, take]);
  if (!r.m || t > to || r.m.fire?.t > fire) break;
  if (r.jpg) fs.writeFileSync(path.join(dir, String(++shot).padStart(4, '0') + '.jpg'), Buffer.from(r.jpg.split(',')[1], 'base64'));
  if (n % 30 === 0) console.log(t.toFixed(2), JSON.stringify(r.m));
}
const heard = (await page.evaluate(() => window.__lw.sounds(false))).map(([t, k, o]) => [t - t0 - 1 / fps, k, o]);
await b.close();
fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify({ secs: n / fps, heard }, null, 1));
console.log(`${shot} pictures, ${(n / fps).toFixed(2)} s, ${heard.length} sounds`);
if (has('stills')) process.exit(0);

let sound = [];
if (!has('silent')) {
  const { createServer } = await import('vite'), root = path.resolve(import.meta.dirname, '..'), port = +(process.env.LW_PORT || 4611);
  const server = await createServer({ root, configFile: false, base: '/', cacheDir: path.join(os.tmpdir(), 'lw-film-audio'), logLevel: 'error', server: { port, strictPort: true, hmr: false, watch: null } });
  await server.listen();
  const c = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium' }), p = await c.newPage();
  p.on('pageerror', (e) => console.log('sound ERROR', e.message));
  await p.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await p.goto(`http://localhost:${port}/blank.html`);
  const pcm = await p.evaluate(async ([heard, secs]) => {
    let seed = 11;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sr = 48000, ctx = new OfflineAudioContext(2, Math.ceil(secs * sr), sr), at = (x) => import('/src/' + x + '.ts');
    const [sfx, mix, music] = await Promise.all(['audio/sfx', 'audio/mixer', 'audio/music'].map(at));
    let left = 0, ready;
    const loaded = new Promise((r) => (ready = r)), decode = ctx.decodeAudioData.bind(ctx);
    ctx.decodeAudioData = async (d) => { left++; const x = await decode(d); if (!--left) setTimeout(ready, 50); return x; };
    sfx.onAudioStart(music.startMusic);
    sfx.startAudioOn(ctx);
    await Promise.all([mix.roomReady, Promise.race([loaded, new Promise((r) => setTimeout(r, 20000))])]);
    const by = new Map(), on = (t, f) => { const q = (Math.max(1, Math.round((t * sr) / 128)) * 128) / sr; if (q < secs) by.set(q, [...(by.get(q) || []), f]); };
    const scene = { place: 'rocket', time: 'dawn', phase: 'opening', moving: false, speaking: false, carrying: false };
    for (const [t, k, o] of heard) on(Math.max(0.003, t), () => (k.startsWith('music:') ? music.cueMusic(k.slice(6), o ?? undefined) : sfx.cue(k, o)));
    for (let t = 0.05; t < secs; t += 0.05) on(t, () => music.updateMusic(0.05, scene));
    for (const [t, fs] of by) void ctx.suspend(t).then(() => (fs.forEach((f) => f()), ctx.resume()));
    const r = await ctx.startRendering(), L = r.getChannelData(0), R = r.getChannelData(1), x = new Float32Array(L.length * 2);
    for (let i = 0; i < L.length; i++) (x[2 * i] = L[i]), (x[2 * i + 1] = R[i]);
    const u = new Uint8Array(x.buffer);
    let s = '';
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(s);
  }, [heard, n / fps]);
  await c.close();
  await server.close();
  const raw = path.join(out, name + '.f32'), wav = path.join(out, name + '.wav');
  fs.writeFileSync(raw, Buffer.from(pcm, 'base64'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', raw, '-af', `volume=${opt('gain', 0)}dB`, '-c:a', 'pcm_s24le', wav]);
  fs.unlinkSync(raw);
  sound = ['-i', wav, '-c:a', 'aac', '-b:a', '160k'];
}
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps / every), '-i', path.join(dir, '%04d.jpg'), ...sound, '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, name + '.mp4')]);
console.log(path.join(out, name + '.mp4'));
