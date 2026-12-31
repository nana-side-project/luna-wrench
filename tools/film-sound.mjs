// The sounds of a film: what the game asked for (__lw.sounds: [second, name, options]) goes through the real audio code into a WAV file,
// rendered offline, so it is as exact on a slow machine as on a fast one. Used by film-mend.mjs and film-movie.mjs. LW_PORT (default 4611) must be free.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Writes `file`.wav and returns the arguments that lay it under a film. bed: with the music that plays by itself. */
export async function soundOf(heard, secs, file, gain = 0, bed = true) {
  const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
  const { createServer } = await import('vite'), root = path.resolve(import.meta.dirname, '..'), port = +(process.env.LW_PORT || 4611);
  const server = await createServer({ root, configFile: false, base: '/', cacheDir: path.join(os.tmpdir(), 'lw-film-audio'), logLevel: 'error', server: { port, strictPort: true, hmr: false, watch: null } });
  await server.listen();
  const c = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium' }), p = await c.newPage();
  p.on('pageerror', (e) => console.log('sound ERROR', e.message));
  await p.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await p.goto(`http://localhost:${port}/blank.html`);
  const pcm = await p.evaluate(async ([heard, secs, bed]) => {
    let seed = 11;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sr = 48000, ctx = new OfflineAudioContext(2, Math.ceil(secs * sr), sr), at = (x) => import('/src/' + x + '.ts');
    const [sfx, mix, music] = await Promise.all(['audio/sfx', 'audio/mixer', 'audio/music'].map(at));
    let left = 16, ready;
    // music.ts waits for a running context, and while this one stands at a mark it reads 'suspended'; the piano decodes on contexts of its own
    Object.defineProperty(ctx, 'state', { get: () => 'running' });
    const loaded = new Promise((r) => (ready = r)), decode = OfflineAudioContext.prototype.decodeAudioData;
    OfflineAudioContext.prototype.decodeAudioData = async function (d) { const x = await decode.call(this, d); if (!--left) setTimeout(ready, 50); return x; };
    if (bed) sfx.onAudioStart(music.startMusic);
    sfx.startAudioOn(ctx);
    await Promise.all([mix.roomReady, bed && Promise.race([loaded, new Promise((r) => setTimeout(r, 20000))])]);
    const by = new Map(), on = (t, f) => { const q = (Math.max(1, Math.round((t * sr) / 128)) * 128) / sr; if (q < secs) by.set(q, [...(by.get(q) || []), f]); };
    const scene = { place: 'rocket', time: 'dawn', phase: 'opening', moving: false, speaking: false, carrying: false };
    for (const [t, k, o] of heard) on(Math.max(0.003, t), () => (k.startsWith('music:') ? music.cueMusic(k.slice(6), o ?? undefined) : k.startsWith('mix:') ? mix[k.slice(4)](...o) : k.startsWith('long:') ? sfx[k.slice(5)](...o) : sfx.cue(k, o)));
    if (bed) for (let t = 0.05; t < secs; t += 0.05) on(t, () => music.updateMusic(0.05, scene));
    for (const [t, fs] of by) void ctx.suspend(t).then(() => (fs.forEach((f) => f()), ctx.resume()));
    const r = await ctx.startRendering(), L = r.getChannelData(0), R = r.getChannelData(1), x = new Float32Array(L.length * 2);
    for (let i = 0; i < L.length; i++) (x[2 * i] = L[i]), (x[2 * i + 1] = R[i]);
    const u = new Uint8Array(x.buffer);
    let s = '';
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(s);
  }, [heard, secs, bed]);
  await c.close();
  await server.close();
  const raw = file + '.f32', wav = file + '.wav';
  fs.writeFileSync(raw, Buffer.from(pcm, 'base64'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', raw, '-af', `volume=${gain}dB`, '-c:a', 'pcm_s24le', wav]);
  fs.unlinkSync(raw);
  return ['-i', wav, '-c:a', 'aac', '-b:a', '160k'];
}
