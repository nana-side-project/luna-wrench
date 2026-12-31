// Pictures or a film of a short movie, on a machine far too slow to play it: the page's clock (and its timers) is held still and moved on
// by exactly one step at a time, so every pose, ease and camera is the game's own. It starts as in the game: with 「続ける」 on the reward.
//   node tools/film-movie.mjs <out folder> --after 3 [--w 844 --h 390] [--fps 2] [--sub 100: ms of one step of the clock] [--from s --to s] [--reduced] [--mp4] [--name film] [--sound] [--gain dB]
// --opening: instead of a movie the first seconds of a new game, from the tap to the ship in Bolt's eyes; --steps s: on until he may walk, and s seconds of walking. --sound: with its sounds under it (film-sound.mjs).
// --fire: the test fire, from Mira's first word to the reward (its shadows and lights as with --tier).
// --id c2-yui: the movie of chapter 2, from its own address (?from=yui).
// LW_URL: a built game, served.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { heldClock } from '../tests/e2e/clock.mjs';
import { soundOf } from './film-sound.mjs';

const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const args = process.argv.slice(2), has = (n) => args.includes('--' + n), opt = (n, d) => (has(n) ? args[args.indexOf('--' + n) + 1] : d);
const out = path.resolve(args[0]), fire = has('fire'), own = opt('id', '') === 'c2-yui', after = fire ? 4 : +opt('after', 3), W = +opt('w', 844), H = +opt('h', 2 * Math.round((W * 390) / 844 / 2)), fps = +opt('fps', 2), sub = +opt('sub', 100), from = +opt('from', 0), to = +opt('to', 999), name = opt('name', 'film');
const dir = path.join(out, name + '-frames'), tau = [0, 0, 0.2, 0.54, 0.54][after];
fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(dir)) if (/^\d+_[\d.]+\.jpg$/.test(f)) fs.unlinkSync(path.join(dir, f));
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, reducedMotion: has('reduced') ? 'reduce' : 'no-preference' })).newPage();
page.on('pageerror', (e) => console.log('ERROR', e.stack || e.message));
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 600)));
await page.addInitScript(heldClock);
if (!has('opening') && !own) await page.addInitScript(([p, tau]) => localStorage.setItem('lw-save-v2', JSON.stringify({ v: 2, chapter: 1, seen: ['ch1-A', 'ch1-B', 'ch1-C'].slice(0, p - 1), ext: {}, ch1: { p, phase: 'reward', opened: true, matched: true, found: true, carry: false, done: false, hints: 0, times: [80, 0, 0, 0], hintLv: 0, talkN: 0, fHint: false, metRocket: true, heard: true, echoHint: false, waited: false, wHint: false, tMatch: 0, waiting: false, t0: 0, B: { x: 0, y: 0, z: 5 }, el: 10, tau, rw: true } })), [after, tau]);
await page.goto((process.env.LW_URL || 'http://localhost:4173/') + '?tier=' + opt('tier', 'phone') + (own ? '&from=yui' : ''));
const until = (fn) => page.waitForFunction(fn, null, { timeout: 240000, polling: 50 });
await until(() => window.__lw?.frames > 1);
if (has('opening')) {
  await until(() => window.__lw.landingNow().state === 'ready'); // as on a phone after a few seconds on the title
  await page.evaluate(() => (window.__film.hold(), (window.__film.timers = true), window.__lw.sounds(true), document.querySelector('#start').click()));
} else if (own) {
  await page.evaluate(async () => (await window.__lw.yuiAt(3), await window.__lw.yuiAt(45), window.__lw.yuiAt(null))); // both sets, as on a phone after `rest`
  await page.evaluate(() => (window.__lw.sounds(true), (document.querySelector('#continue') ?? document.querySelector('#start')).click()));
  await until(() => /BOLT-7/.test(document.querySelector('.mv-word.on')?.textContent) && window.__lw.movie().id); // its title stands in the black: the sets are ready
  await page.evaluate(() => (window.__film.hold(), (window.__film.timers = true), 0));
} else {
  await page.evaluate(() => (document.querySelector('#continue').click(), 0));
  await until(() => !document.querySelector('#reward').hidden && !document.querySelector('#rwNext').hidden);
  if (!fire) await until(() => window.__lw.landingNow().state === 'ready');
  await page.evaluate((fire) => (window.__film.hold(), (window.__film.timers = true), window.__lw.sounds(true), fire ? ((document.querySelector('#reward').hidden = true), window.__lw.testFire()) : document.querySelector('#rwNext').click()), fire);
}
const t0 = await page.evaluate(() => performance.now());
const every = Math.max(1, Math.round(1000 / fps / sub));
let shot = 0, eyes = 0, last = 0, walks = 0;
for (let n = 1; ; n++) {
  const t = (n * sub) / 1000, take = t >= from && t <= to && n % every === 0;
  const s = await page.evaluate(([ms, take]) => ((window.__film.blind = !take), window.__film.step(ms), { id: window.__lw.movie().id || (window.__lw.S().phase === 'cine' && 'cine'), ask: !document.querySelector('#cue')?.hidden, free: window.__lw.op().canMove }), [sub, take]);
  if (has('opening') && s.ask && !eyes) eyes = await page.evaluate(() => (window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE', bubbles: true })), performance.now()));
  if (has('steps') && s.free && !walks) walks = await page.evaluate((t) => (window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', bubbles: true })), t), t + 0.9);
  if (walks ? t > walks + +opt('steps', 6) : has('steps') ? false : has('opening') ? eyes && t > +opt('secs', 34) : own ? s.id !== 'c2-yui' : n > 5 && !s.id) break;
  last = t;
  if (t > to) break;
  if (take) await page.screenshot({ path: path.join(dir, `${String(++shot).padStart(4, '0')}_${t.toFixed(2)}.jpg`), type: 'jpeg', quality: 90 });
}
const heard = (await page.evaluate(() => window.__lw.sounds(false))).map(([t, k, o]) => [+(t - t0 / 1000).toFixed(2), k, o]);
console.log(`${shot} pictures, over after ${((await page.evaluate(() => performance.now())) - t0) / 1000} s`);
fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(heard));
await b.close();
const sound = has('sound') ? await soundOf(heard.filter(([t]) => t > from - 0.1).map(([t, k, o]) => [t - from, k, o]), Math.min(to, last) - from, path.join(out, name), opt('gain', 0), has('opening')) : [];
if (has('mp4')) execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(1000 / sub / every), '-pattern_type', 'glob', '-i', path.join(dir, '*.jpg'), ...sound, '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, name + '.mp4')]);
