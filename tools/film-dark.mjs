// A film of the light travelling to the ice on the dark crater floor (docs/design/dark-floor.md): he turns the near mirror, the light
// jumps to the far one; he turns that, and the way of the light is seen once more from the rim to the ice. The page's clock is moved on
// one picture at a time, as in film-mend.mjs; the sounds are rendered by the real audio code and laid under it.
//   node tools/film-dark.mjs <out folder> [--name film-light] [--w 960] [--fps 30] [--gain dB]
// LW_URL: a built game or the dev server; the sound needs LW_PORT (default 4611) free.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { heldClock } from '../tests/e2e/clock.mjs';
import { soundOf } from './film-sound.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const args = process.argv.slice(2), opt = (n, d) => (args.includes('--' + n) ? args[args.indexOf('--' + n) + 1] : d);
const out = path.resolve(args[0]), name = opt('name', 'film-light'), W = +opt('w', 960), H = 2 * Math.round((W * 390) / 844 / 2), fps = +opt('fps', 30), URL = process.env.LW_URL || 'http://localhost:4173/';
const dir = path.join(out, name + '-pictures');
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: W, height: H }, reducedMotion: 'no-preference' })).newPage();
page.on('pageerror', (e) => console.log('ERROR', e.stack || e.message));
await page.addInitScript(heldClock);
// the mirrors stand; he is at the near one
await page.addInitScript(() => {
  const p = (state, data) => ({ state, flags: {}, hintStep: 0, hintClock: 0, time: 0, data });
  const said = ['frost', 'floor', 'up', 'glint', 'plate0', 'plate1', 'plate2', 'down', 'fallen', 'raised', 'aim', 'how'];
  localStorage.setItem('try-dark:lw-save-v2', JSON.stringify({ v: 2, chapter: 2, tau: 0.73, fuel: 0, puzzles: { 'c2-reflectors': p('solved', { seen: true, plates: 3, up: true, said }), 'c2-mirrors': p('active', { near: -1.3, far: 2.4, linked: false }) }, abilities: {}, bolt: { x: -19.4, z: 263.6, face: -2.6 }, seen: [], stats: { times: {}, talks: 0, lastPlayed: 0 }, settings: { hintSpeed: 'off', muted: false, firstPerson: false, reducedMotion: false, camSpeed: 1 }, ext: {} }));
  Object.defineProperty(AudioContext.prototype, 'outputLatency', { get: () => 0 });
});
await page.goto(URL + '?tier=phone&try=dark');
await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 240000, polling: 100 });
await page.evaluate(() => { window.__film.hold(); window.__film.timers = true; document.querySelector('#continue').click(); });
let shot = 0, film = 0;
const rolls = [], frame = 1000 / fps;
/** One picture on; kept if the film runs. */
const step = async (keep) => {
  const r = await page.evaluate(([ms, keep]) => {
    window.__film.blind = !keep;
    window.__film.step(ms);
    const v = window.__lw.visit();
    return { now: performance.now() / 1000, turn: v.turn, on: v.on, ice: v.ice, phase: window.__lw.S().phase, jpg: keep ? document.querySelector('#gl').toDataURL('image/jpeg', 0.93) : null };
  }, [frame, keep]);
  if (keep) {
    fs.writeFileSync(path.join(dir, String(++shot).padStart(4, '0') + '.jpg'), Buffer.from(r.jpg.split(',')[1], 'base64'));
    if (!rolls.at(-1).from) rolls.at(-1).from = r.now;
    rolls.at(-1).to = r.now;
    if (shot % 60 === 0) console.log((shot / fps).toFixed(1) + ' s', r.phase, r.ice.toFixed(1));
  }
  return r;
};
const on = async (secs, keep = true, stop) => { let r; for (let i = 0; i < secs * fps; i++) if (((r = await step(keep)), stop?.(r))) break; return r; };
const press = async (k) => { await page.keyboard.down(k); await step(false); await page.keyboard.up(k); };
/** A cut in the film: the sounds between do not count. */
const roll = () => rolls.push({ at: shot / fps, from: 0, to: 0 });
const apart = (a, to) => Math.abs(Math.atan2(Math.sin(a - to), Math.cos(a - to)));
await on(3, false);
await page.evaluate(() => window.__lw.sounds(true));
await press('e');
await on(1.4, false);
roll();
await on(0.7);
await page.keyboard.down('a');
await on(6, true, (r) => apart(r.turn.near, 0) < 0.13);
await page.keyboard.up('a');
await on(4, true, (r) => r.on[2] === 1);
await on(3.0);
// to the far one
await page.evaluate(() => window.__lw.darkAt(4.9, -10.9, 2.4, 2.4 + Math.PI));
await on(1.5, false);
await press('e');
await on(1.4, false);
roll();
await on(0.6);
await page.keyboard.down('a');
await on(6, true, (r) => apart(r.turn.far, -Math.PI / 2) < 0.13);
await page.keyboard.up('a');
await on(4, true, (r) => r.phase === 'cine');
await on(80, true, (r) => r.phase === 'play');
await on(1.5);
const all = await page.evaluate(() => window.__lw.sounds(false));
await b.close();
const heard = rolls.flatMap((r) => all.filter(([t]) => t >= r.from - 0.02 && t <= r.to).map(([t, k, o]) => [r.at + t - r.from, k, o]));
fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify({ secs: shot / fps, rolls, heard }, null, 1));
console.log(`${shot} pictures, ${(shot / fps).toFixed(1)} s, ${heard.length} sounds`);
const sound = await soundOf(heard, shot / fps, path.join(out, name), opt('gain', 0));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(dir, '%04d.jpg'), ...sound, '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, name + '.mp4')]);
console.log(path.join(out, name + '.mp4'));
