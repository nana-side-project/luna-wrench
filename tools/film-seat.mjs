// A film of 「いない席」 (docs/design/seat.md), from the dark to the silence, or with --tease only as far as the hole, which tells nobody the
// answer. The page's clock is moved on one picture at a time; the sounds are rendered by the real audio code and laid under it.
//   node tools/film-seat.mjs <out folder> [--tease] [--words] [--w 844] [--fps 30] [--gain dB]
// --words: with what she says and the word カチ, but without the buttons.
// LW_URL: a built game or the dev server; the sound needs LW_PORT (default 4611) free.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { launch, seatPage } from '../tests/e2e/seat-page.mjs';
import { soundOf } from './film-sound.mjs';
const args = process.argv.slice(2), opt = (n, d) => (args.includes('--' + n) ? args[args.indexOf('--' + n) + 1] : d), tease = args.includes('--tease'), words = args.includes('--words');
const out = path.resolve(args[0]), name = tease ? 'film-seat-tease' : 'film-seat', W = +opt('w', 844), H = 2 * Math.round((W * 390) / 844 / 2), fps = +opt('fps', 30), dir = path.join(out, name + '-pictures');
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
const b = await launch(), P = await seatPage(b, { view: [W, H] });
await P.page.evaluate(() => { Object.defineProperty(AudioContext.prototype, 'outputLatency', { get: () => 0 }); window.__lw.sounds(true); });
let shot = 0, still = false, from = null;
const mix = [[0, 'mix:setCloseRoom', [true]]];
if (words) await P.page.addStyleTag({ content: '#joy,.tbtns,#status,#vol,#goal,#ask,#fps{visibility:hidden!important}#stage #sub{animation:none!important}' });
/** One picture on, and kept. */
const step = async () => {
  const s = await P.step(1, { draw: true, ms: 1000 / fps, grab: !words }), { now, jpg } = s;
  from ??= now;
  if (s.still !== still) mix.push([now - from, 'mix:setStill', (still = s.still) ? [true, 0.12] : [false, 3]]);
  fs.writeFileSync(path.join(dir, String(++shot).padStart(4, '0') + '.jpg'), words ? await P.page.screenshot({ type: 'jpeg', quality: 93, timeout: 120000 }) : Buffer.from(jpg.split(',')[1], 'base64'));
  if (shot % 60 === 0) console.log((shot / fps).toFixed(1) + ' s', `${s.phi.toFixed(0)} degrees, ${s.d.toFixed(2)} m`);
  return s;
};
const on = async (secs, stop) => { let s; for (let i = 0; i < secs * fps; i++) if (((s = await step()), stop?.(s))) break; return s; };
await P.page.evaluate(() => document.querySelector('#start').click());
await on(3.4);
await P.stick(0, 0.8); await on(4, (s) => s.d > 2.3);
await P.stick(0, 0); await on(6.5);
await P.stick(0.8, 0.04); await on(9, (s) => s.phi > -46);
await P.stick(0, 0); await on(1.6);
await P.stick(0.75, 0); await on(9, (s) => s.phi > -6);
await P.stick(0, 0); await on(1.8);
if (tease) {
  // on past the hole, small and near the wall, and away from it: what it wants is not shown
  await P.stick(0.75, 0.5); await on(9, (s) => s.phi > 47);
  await P.stick(0, 0); await on(5);
} else {
  await P.stick(0.6, -0.5); await on(6, (s) => s.phi > 17);
  await P.stick(0, 0); await on(2.6);
  await P.stick(0.1, 0.55); await on(4, (s) => s.d > 2.66);
  await P.stick(0, 0); await on(2);
  await P.down(2, await P.middle('#tAct')); await on(1.4); await P.up(2);
  await on(12);
}
const all = await P.page.evaluate(() => window.__lw.sounds(false));
await b.close();
const secs = shot / fps, heard = [...mix, ...all.map(([t, k, o]) => [k === 'long:roomTone' ? Math.max(0, t - from) : t - from, k, o])].filter(([t]) => t >= 0 && t < secs).sort((x, y) => x[0] - y[0]);
const sound = await soundOf(heard, secs, path.join(out, name), opt('gain', 0));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(dir, '%04d.jpg'), ...sound, '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, name + '.mp4')]);
fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(heard, null, 1));
console.log(`${path.join(out, name + '.mp4')}: ${secs.toFixed(1)} s, ${heard.length} sounds`);
