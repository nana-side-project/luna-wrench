// Films of the dark crater (docs/design/dark-crater.md). --scene end: the globe on his back he steps into the ring, and light stands in all
// seven blades, to the end of the scene. --scene tease: the spot of sun from the rim, the leap, the floor, a mirror turned; it shows no
// answer. The page's clock is moved on one picture at a time, as in film-mend.mjs; the sounds are rendered by the real audio code and laid under it.
//   node tools/film-dark.mjs <out folder> [--scene end|tease] [--name film-end] [--w 960] [--fps 30] [--gain dB] [--dry]
// LW_URL: a built game or the dev server; the sound needs LW_PORT (default 4611) free.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { heldClock } from '../tests/e2e/clock.mjs';
import { soundOf } from './film-sound.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const args = process.argv.slice(2), opt = (n, d) => (args.includes('--' + n) ? args[args.indexOf('--' + n) + 1] : d);
const out = path.resolve(args[0]), SCENE = opt('scene', 'end'), name = opt('name', 'film-' + SCENE), W = +opt('w', 960), H = 2 * Math.round((W * 390) / 844 / 2), fps = +opt('fps', 30), URL = process.env.LW_URL || 'http://localhost:4173/';
const DRY = args.includes('--dry'); // only a picture of every second, to see whether it is worth the time
const dir = path.join(out, name + '-pictures');
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: W, height: H }, reducedMotion: 'no-preference' })).newPage();
page.on('pageerror', (e) => console.log('ERROR', e.stack || e.message));
await page.addInitScript(heldClock);
await page.addInitScript((end) => {
  Object.defineProperty(AudioContext.prototype, 'outputLatency', { get: () => 0 });
  if (!end) return;
  // light stands in the bowl, the small mirror looks into the ring; he has the globe, and stands before its mouth
  const data = { a: [204.228, -39.686], b: 103.39, c: [2, -23.55, 174.3], free: 1, g: [2.4, -27.7, 20], carried: null, seen: ['blade', 'vein', 'inner', 'lamp', 'say:vein', 'say:inner', 'say:frost', 'say:globe', 'say:face', 'how', 'down'], over: false };
  localStorage.setItem('try-dark2:lw-save-v2', JSON.stringify({ v: 2, chapter: 2, tau: 0.73, fuel: 0, puzzles: { 'c2-light': { state: 'active', flags: {}, hintStep: 0, hintClock: 0, time: 0, data } }, abilities: {}, bolt: { x: -31 + 2.4, z: 285.2 + 26.5, face: 0.2 }, seen: [], stats: { times: {}, talks: 0, lastPlayed: 0 }, settings: { hintSpeed: 'off', muted: false, firstPerson: false, reducedMotion: false, camSpeed: 1 }, ext: {} }));
}, SCENE === 'end');
await page.goto(URL + '?tier=phone&try=dark');
await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 240000, polling: 100 });
await page.evaluate(() => { window.__film.hold(); window.__film.timers = true; (document.querySelector('#continue:not([hidden])') ?? document.querySelector('#start')).click(); });
let shot = 0, film = 0;
const rolls = [], frame = 1000 / fps;
/** One picture on; kept if the film runs. */
const step = async (keep) => {
  const draw = keep && (!DRY || shot % fps === 0), r = await page.evaluate(async ([ms, keep]) => {
    window.__film.blind = !keep;
    window.__film.step(ms);
    for (let k = 0; k < 8; k++) await 0;
    const v = window.__lw.visit();
    return { now: performance.now() / 1000, az: v.light.B.az, A: v.light.A, on: v.on, blades: v.blades, deed: v.deed, down: v.down, him: v.him, great: v.great, phase: window.__lw.S().phase, jpg: keep ? document.querySelector('#gl').toDataURL('image/jpeg', 0.93) : null };
  }, [frame, draw]);
  if (keep) {
    shot++;
    if (r.jpg) fs.writeFileSync(path.join(dir, String(shot).padStart(4, '0') + '.jpg'), Buffer.from(r.jpg.split(',')[1], 'base64'));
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
const hold = async (keys, secs, stop) => { for (const k of keys) await page.keyboard.down(k); const r = await on(secs, true, stop); for (const k of keys) await page.keyboard.up(k); return r; };
/** The spot of the rim goes there, as two fingers on the keys would take it. */
const to = async (az, el, secs, stop, near = 1) => {
  let held = [], r = await step(true);
  for (let i = 0; i < secs * fps; i++) {
    const x = ((az - r.A.az + 540) % 360) - 180, y = el - (Math.atan(r.A.slope) * 180) / Math.PI, want = [x > near ? 'd' : x < -near ? 'a' : null, y > near ? 'w' : y < -near ? 's' : null].filter(Boolean);
    if (!want.length || stop?.(r)) break;
    for (const k of held) if (!want.includes(k)) await page.keyboard.up(k);
    for (const k of want) if (!held.includes(k)) await page.keyboard.down(k);
    held = want;
    r = await step(true);
  }
  for (const k of held) await page.keyboard.up(k);
};
const face = (az) => page.evaluate((az) => window.__lw.cam({ yaw: (-az * Math.PI) / 180 }), az);
const sounds = () => page.evaluate(() => window.__lw.sounds(true));
if (SCENE === 'end') {
  await on(2, false);
  await press('f'); // 持つ
  await on(1, false);
  await face(174);
  await on(1, false);
  await sounds();
  roll();
  await on(1.2);
  await hold(['w'], 7, (r) => r.phase === 'cine');
  await on(80, true, (r) => r.phase === 'play');
  await on(2);
} else {
  await on(2, false); // he only stands there, and there is nothing to hear
  await sounds();
  roll();
  await on(8, true, (r) => r.phase === 'play' && r.deed);
  await on(1.6);
  // ---- the rim: the spot of sun goes where he likes
  await press('e');
  await on(2);
  await to(190, -47, 6);
  await on(0.3);
  await to(214, -30, 7);
  await on(0.8);
  await to(228, -44, 6);
  await on(1);
  await to(185.97, -20.6, 9, null, 0.4);
  await on(4);
  await to(172, -24, 5);
  await on(1.2);
  await press('e');
  // ---- the leap
  await page.evaluate(() => { const l = window.__lw.dark().light; l.A = { az: 204.228, slope: Math.tan((-39.686 * Math.PI) / 180) }; window.__lw.darkAt(8.6, 47.6, 205); window.__lw.cam({ yaw: (-205 * Math.PI) / 180, pitch: 0.2 }); });
  await on(1.2, false);
  roll();
  await on(0.5);
  await page.keyboard.down('w');
  await on(0.35);
  await page.keyboard.down(' ');
  await on(0.2);
  await page.keyboard.up(' ');
  await on(12, true, (r) => !r.down && r.him.v < 25.5);
  // ---- the floor: he runs to the mirror
  await on(3.4);
  await page.keyboard.up('w');
  await on(1.6);
  await page.evaluate(() => { window.__lw.darkAt(-5.2, 7.9, 235); });
  await on(1, false);
  await press('e');
  await on(1.3, false);
  roll();
  await on(1);
  await hold(['a'], 1.5);
  await on(1.4);
  await hold(['d'], 4, (r) => Math.abs(((r.az - 330 + 540) % 360) - 180) < 4);
  await on(1.4);
  await hold(['a'], 4, (r) => r.on.includes('G'));
  await on(4.5);
}
const all = await page.evaluate(() => window.__lw.sounds(false));
await b.close();
const heard = rolls.flatMap((r) => all.filter(([t]) => t >= r.from - 0.02 && t <= r.to).map(([t, k, o]) => [r.at + t - r.from, k, o]));
fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify({ secs: shot / fps, rolls, heard }, null, 1));
console.log(`${shot} pictures, ${(shot / fps).toFixed(1)} s, ${heard.length} sounds`);
if (DRY) process.exit(0);
const sound = await soundOf(heard, shot / fps, path.join(out, name), opt('gain', 0));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(dir, '%04d.jpg'), ...sound, '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, name + '.mp4')]);
console.log(path.join(out, name + '.mp4'));
