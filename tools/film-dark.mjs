// Films of the dark crater (docs/design/dark-crater.md). --scene end: the globe on his back he steps into the ring, and light stands in all
// seven blades, to the end of the scene. --scene tease: the spot of sun from the rim, the leap, the floor, a mirror turned; it shows no
// answer. The page's clock is moved on one picture at a time, as in film-mend.mjs; the sounds are rendered by the real audio code and laid under it.
// --scene photo: the one picture without a place (story-script.md 2-4), 512 x 384, a rock of the crater floor in a lamp's light with the gold hem far
// behind it: written to <out folder>/floor-photo.jpg; it is src/assets/textures/floor-photo.jpg.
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
fs.mkdirSync(out, { recursive: true });
if (SCENE !== 'photo') fs.rmSync(dir, { recursive: true, force: true }), fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: SCENE === 'photo' ? { width: 512, height: 384 } : { width: W, height: H }, reducedMotion: 'no-preference' })).newPage();
page.on('pageerror', (e) => console.log('ERROR', e.stack || e.message));
await page.addInitScript(heldClock);
await page.addInitScript((end) => {
  Object.defineProperty(AudioContext.prototype, 'outputLatency', { get: () => 0 });
  if (!end) return;
  // light stands in the bowl, the small mirror looks into the ring; he has the globe, and stands before its mouth
  const data = { a: [204.228, -39.686], b: 135, c: [2, -23.55, 174.3], free: 1, g: [2.4, -27.7, 20], carried: null, seen: ['blade', 'vein', 'inner', 'lamp', 'say:vein', 'say:inner', 'say:frost', 'say:globe', 'say:face', 'how', 'down'], over: false };
  localStorage.setItem('try-dark3:lw-save-v2', JSON.stringify({ v: 2, chapter: 2, tau: 0.73, fuel: 0, puzzles: { 'c2-light': { state: 'active', flags: {}, hintStep: 0, hintClock: 0, time: 0, data } }, abilities: {}, bolt: { x: -31 + 2.4, z: 285.2 + 26.5, face: 0.2 }, seen: [], stats: { times: {}, talks: 0, lastPlayed: 0 }, settings: { hintSpeed: 'off', muted: false, firstPerson: false, reducedMotion: false, camSpeed: 1 }, ext: {} }));
}, SCENE === 'end');
await page.goto(URL + `?tier=${SCENE === 'photo' ? 'high' : 'phone'}&try=dark`);
await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 240000, polling: 100 });
await page.evaluate(() => { window.__film.hold(); window.__film.timers = true; (document.querySelector('#continue:not([hidden])') ?? document.querySelector('#start')).click(); });
if (SCENE === 'photo') {
  // as it was before anybody had set up a mirror here: no sun below the rim, only his lamp, held low by the rock's west side
  const jpg = await page.evaluate(async () => {
    const L = window.__lw, F = window.__film, on = async (n, ms, blind) => { for (let i = 0; i < n; i++) { F.blind = blind; F.step(ms); for (let k = 0; k < 8; k++) await 0; } };
    await on(80, 50, true);
    L.dark({ lampWant: 1, lamp: 1 });
    L.dark().light.A = { az: 20, slope: 0.3 };
    L.darkAt(-34, -7.5, 85);
    await on(30, 50, true);
    const set = L.darkSet(), c = set.camera, at = (u, v, h) => c.position.clone().set(-31 + u, -34 + h, 285.2 - v), pos = at(-35, -8, 1.4), look = at(-20, -6, 5.5), away = (o) => o.traverse((x) => x.layers.disable(0));
    L.op().cineCam = { pos, look, move: { t0: 0, dur: 0, from: pos, fromLook: look } };
    let him = set.scene.getObjectByName('Bolt_Head');
    while (him.parent !== set.scene) him = him.parent;
    for (const o of [him, set.things.heap, set.things.A.root, set.things.B.root, set.things.C.root, set.things.G.root, set.air.shafts, ...set.scene.children.filter((x) => x.isSprite)]) away(o);
    set.things.group.traverse((x) => { if (x.name === 'Scratches') away(x); });
    for (let i = 0; i < 3; i++) { c.fov = 62; c.updateProjectionMatrix(); await on(1, 1, i < 2); }
    // an old picture: blue and white like his eye saw it, a little grain; only the gold far behind has kept its colour
    const g = document.createElement('canvas'), W = (g.width = 512), H = (g.height = 384), x = g.getContext('2d');
    x.drawImage(document.querySelector('#gl'), 0, 0, W, H);
    const p = x.getImageData(0, 0, W, H), d = p.data, smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < d.length; i += 4) {
      const n = i / 4, X = n % W, Y = Math.floor(n / W), l = 0.35 * d[i] + 0.45 * d[i + 1] + 0.2 * d[i + 2], gold = smooth(1.25, 1.7, d[i] / (d[i + 2] + 8)) * smooth(0.46, 0.36, Y / H) * smooth(24, 70, l);
      const dim = 1 - 0.42 * smooth(0.55, 1.15, Math.hypot((X / W - 0.5) * 1.5, (Y / H - 0.52) * 1.5)), grain = (r() - 0.5) * 9;
      const cool = [0.80 * l, 0.98 * l + 2, 1.16 * l + 9];
      for (let k = 0; k < 3; k++) d[i + k] = (cool[k] + (d[i + k] * 1.12 - cool[k]) * gold) * dim * 1.12 + grain;
    }
    x.putImageData(p, 0, 0);
    return g.toDataURL('image/jpeg', 0.86);
  });
  fs.writeFileSync(path.join(out, 'floor-photo.jpg'), Buffer.from(jpg.split(',')[1], 'base64'));
  await b.close();
  process.exit(0);
}
let shot = 0, film = 0;
const rolls = [], frame = 1000 / fps;
/** One picture on; kept if the film runs. */
const step = async (keep) => {
  const draw = keep && (!DRY || shot % fps === 0), r = await page.evaluate(async ([ms, keep]) => {
    window.__film.blind = !keep;
    window.__film.step(ms);
    for (let k = 0; k < 8; k++) await 0;
    const v = window.__lw.visit();
    return { now: performance.now() / 1000, az: v.light.B.az, A: v.light.A, on: v.on, blades: v.blades, deed: v.deed, down: v.down, him: v.him, great: v.great, wish: v.wish, over: v.over, phase: window.__lw.S().phase, jpg: keep ? document.querySelector('#gl').toDataURL('image/jpeg', 0.93) : null };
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
  await on(40, true, (r) => r.wish === 1); // the light, the view at rest: now the hand is the player's
  await on(1.4);
  await press('e'); // 手を上げる
  await on(60, true, (r) => r.over && r.phase === 'play');
  await on(2);
} else {
  await on(2, false); // he only stands there, and there is nothing to hear
  await sounds();
  roll();
  await on(8, true, (r) => r.phase === 'play' && r.deed);
  await on(1.6);
  // ---- the rim: the spot of sun goes over the dark, and finds the one thing that glints there
  await press('e');
  await on(1.4);
  await to(190, -45, 3);
  await on(0.4);
  await to(197, -34, 4);
  await on(0.4);
  await to(204.228, -39.686, 6, (r) => r.on.includes('B'), 0.4);
  await on(3.4);
  await press('e');
  // ---- the leap
  await page.evaluate(() => { const l = window.__lw.dark().light; l.A = { az: 204.228, slope: Math.tan((-39.686 * Math.PI) / 180) }; window.__lw.darkAt(8.6, 47.6, 205); window.__lw.cam({ yaw: (-205 * Math.PI) / 180, pitch: 0.2 }); });
  await on(1.2, false);
  roll();
  await on(0.3);
  await page.keyboard.down('w');
  await on(0.35);
  await page.keyboard.down(' ');
  await on(0.2);
  await page.keyboard.up(' ');
  await on(12, true, (r) => !r.down && r.him.v < 25.5);
  // ---- the floor: he runs to the mirror
  await on(2.2);
  await page.keyboard.up('w');
  await on(0.8);
  await page.evaluate(() => { window.__lw.darkAt(-5.6, 7.9, 190); });
  await on(1, false);
  await press('e');
  await on(1.3, false);
  roll();
  await on(1.4);
  // ---- to the left: a black tip behind the ridge burns
  await hold(['a'], 4, (r) => r.blades[3]);
  await on(5.5);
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
