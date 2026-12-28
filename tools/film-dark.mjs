// A film of the last turn in the dark crater (docs/design/dark-crater.md): the globe stands in the ring, the small mirror looks at it;
// he turns the lower mirror to the ice, and light stands in all seven blades. The page's clock is moved on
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
// everything stands but the lower mirror; he is at it
await page.addInitScript(() => {
  const data = { a: [204.228, -39.686], b: 130, c: [2, -23.55, 175.1], free: 1, g: [3.1, -33.5, 20], carried: null, seen: ['blade', 'vein', 'say:blade', 'say:vein', 'say:inner', 'say:frost', 'say:globe', 'say:face', 'how', 'down'], over: false };
  localStorage.setItem('try-dark2:lw-save-v2', JSON.stringify({ v: 2, chapter: 2, tau: 0.73, fuel: 0, puzzles: { 'c2-light': { state: 'active', flags: {}, hintStep: 0, hintClock: 0, time: 0, data } }, abilities: {}, bolt: { x: -37.5, z: 277.5, face: 1.6 }, seen: [], stats: { times: {}, talks: 0, lastPlayed: 0 }, settings: { hintSpeed: 'off', muted: false, firstPerson: false, reducedMotion: false, camSpeed: 1 }, ext: {} }));
  Object.defineProperty(AudioContext.prototype, 'outputLatency', { get: () => 0 });
});
await page.goto(URL + '?tier=phone&try=dark');
await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 240000, polling: 100 });
await page.evaluate(() => { window.__film.hold(); window.__film.timers = true; document.querySelector('#continue').click(); });
let shot = 0, film = 0;
const rolls = [], frame = 1000 / fps;
/** One picture on; kept if the film runs. */
const step = async (keep) => {
  const r = await page.evaluate(async ([ms, keep]) => {
    window.__film.blind = !keep;
    window.__film.step(ms);
    for (let k = 0; k < 8; k++) await 0;
    const v = window.__lw.visit();
    return { now: performance.now() / 1000, az: v.light.B.az, great: v.great, phase: window.__lw.S().phase, jpg: keep ? document.querySelector('#gl').toDataURL('image/jpeg', 0.93) : null };
  }, [frame, keep]);
  if (keep) {
    fs.writeFileSync(path.join(dir, String(++shot).padStart(4, '0') + '.jpg'), Buffer.from(r.jpg.split(',')[1], 'base64'));
    if (!rolls.at(-1).from) rolls.at(-1).from = r.now;
    rolls.at(-1).to = r.now;
    if (shot % 60 === 0) console.log((shot / fps).toFixed(1) + ' s', r.phase, r.great.toFixed(1));
  }
  return r;
};
const on = async (secs, keep = true, stop) => { let r; for (let i = 0; i < secs * fps; i++) if (((r = await step(keep)), stop?.(r))) break; return r; };
const press = async (k) => { await page.keyboard.down(k); await step(false); await page.keyboard.up(k); };
/** A cut in the film: the sounds between do not count. */
const roll = () => rolls.push({ at: shot / fps, from: 0, to: 0 });
const apart = (a, to) => Math.abs(((a - to + 540) % 360) - 180);
await on(3, false);
await page.evaluate(() => window.__lw.sounds(true));
await press('e');
await on(1.4, false);
roll();
await on(1);
await page.keyboard.down('a');
await on(6, true, (r) => apart(r.az, 103.39) < 1.3);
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
