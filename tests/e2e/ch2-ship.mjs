// Chapter 2 beside the ship, on a held clock and without pictures (about a minute on a free machine):
// - `rest` left in the middle ends as `rest` watched to its end
// - `prints`: however he walks, he turns round between 38 and 26 m south of the ship, and with his boot in an old print
// - `crack`: the word 「直す」 stands exactly where a press mends (2000 places); the press mends without iron; the plate stays
// - taking a station back in the middle, twice, leaves nothing behind
// Needs a server at LW_URL (default http://localhost:4173/). LW_SHOTS=dir saves a few pictures.
import path from 'node:path';
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const URL = process.env.LW_URL || 'http://localhost:4173/', SHOTS = process.env.LW_SHOTS || '';
const t0 = Date.now(), fails = [];
const check = (ok, what) => {
  if (!ok) fails.push(what);
  console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s] ${ok ? 'ok' : 'FAILED'}: ${what}`);
};
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
page.setDefaultTimeout(240000);
page.on('pageerror', (e) => fails.push('page error: ' + e.message));
await page.addInitScript(heldClock);
const ev = (f, a) => page.evaluate(f, a);
/** Seconds of the game, 20 pictures each; ends early when `until` (a function for the page) is true. Gives the seconds. */
const step = (secs, until = null) =>
  ev(async ([n, u]) => {
    const over = u && (0, eval)(`(${u})`);
    __film.blind = true;
    for (let i = 0; i < n; i++) {
      if (over?.()) return i / 20;
      __film.step(50);
      for (let k = 0; k < 14; k++) await 0;
      if (i % 20 === 19) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    }
    return n / 20;
  }, [Math.round(secs * 20), until && String(until)]);
const shot = async (name) => {
  if (!SHOTS) return;
  await ev(() => ((__film.blind = false), __film.step(16)));
  await page.screenshot({ path: path.join(SHOTS, `e2e-ch2ship-${name}.png`) });
};
const now = () => ev(() => ({ ...__lw.ch2(), crack: __lw.crack(), fit: __lw.fit(), lamp: __lw.lamp() }));
const go = async (to, fresh = true) => {
  await ev(([t, f]) => __lw.goCh2(t, f), [to, fresh]);
  await step(0.3);
};
/** Enter, twice: the word 「とばす」 comes, and it is left. */
const leave = async (over) => {
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Enter');
    if ((await step(1.5, over)) < 1.5) return;
  }
};

await page.goto(URL + '?tier=phone&from=rest', { waitUntil: 'load', timeout: 240000 });
await page.waitForFunction(() => window.__lw?.frames > 1, null, { polling: 100 });
await ev(() => {
  __film.hold();
  __film.timers = true;
  __film.blind = true;
  (document.querySelector('#continue:not([hidden])') ?? document.querySelector('#start')).click();
});
const inRest = () => __lw.ch2().on === 'rest', afterRest = () => __lw.ch2().at !== 'rest';
await step(3, inRest);

/* ---------- rest ---------- */
const secs = await step(40, afterRest), kept = ({ bolt, veil, phase, crack, at }) => JSON.stringify({ bolt: bolt.map((x) => +x.toFixed(2)), veil, phase, gauge: crack.gauge, lids: crack.lids, boot: crack.boot, at });
check(secs > 20 && secs < 28, `rest takes ${secs} s`);
const watched = kept(await now());
await go('rest');
await step(5);
await leave(afterRest);
const left = kept(await now());
check(left === watched, `left in the middle it ends as watched: ${left} / ${watched}`);

/* ---------- prints ---------- */
const WALKS = { 'straight on': [['w', 9]], 'zigzag': [['wa', 1.4], ['wd', 1.6], ['wa', 1.4], ['wd', 1.6], ['w', 5]], 'south first': [['s', 4], ['w', 14]], 'to the side, then on': [['d', 4], ['w', 12]] };
let first = true;
for (const [name, way] of Object.entries(WALKS)) {
  await go('prints');
  await step(6, () => !!document.querySelector('.mv-word.on')?.textContent.includes('タップ'));
  await page.keyboard.press('ArrowUp'); // any key opens his eyes
  await step(8, () => __lw.ch2().phase === 'play');
  await step(0.2); // a key counts from the next picture on
  if (first) check((await now()).crack.gauge.small, 'the small flame is lit when he wakes');
  let turned = false;
  for (const [keys, s] of way) {
    for (const k of keys) await page.keyboard.down(k);
    turned = (await step(s, () => __lw.ch2().phase !== 'play')) < s;
    for (const k of keys) await page.keyboard.up(k);
    if (turned) break;
  }
  if (!turned) turned = (await step(12, () => __lw.ch2().phase !== 'play')) < 12;
  if (first) (await step(0.9), await shot('boot'));
  await step(4, () => __lw.ch2().bolt[2] < 40); // the picture of his boot is taken at another old print, in the sun
  const at = await now();
  check(turned && at.bolt[2] >= 26 && at.bolt[2] <= 38, `prints, ${name}: he turns round at z ${at.bolt[2].toFixed(1)}`);
  first = false;
}
check((await step(24, () => __lw.ch2().at === 'crack')) < 24, 'after the look back it goes on to the crack by itself');

/* ---------- crack ---------- */
await step(0.5);
let s = await now();
check(s.crack.open && !s.crack.plate && s.puzzles['c2-crack'] === 'active' && s.lamp.k === 0, 'the crack is there, his lamp is off in the sun');
const places = await ev(() => {
  let wrong = 0, mends = 0;
  for (let i = 0; i < 2000; i++) {
    const a = i * 2.39996, r = 1.5 + 7 * Math.sqrt(i / 2000), { word, may } = __lw.mendHere(Math.sin(a) * r, Math.cos(a) * r);
    mends += may;
    wrong += (word === '直す') !== may;
  }
  return { wrong, mends };
});
check(places.wrong === 0 && places.mends > 40 && places.mends < 400, `「直す」 stands where a press mends, at ${places.mends} of 2000 places, wrong at ${places.wrong}`);
// just outside a press does nothing; inside it mends
const a = ((73 + 20.05) * Math.PI) / 180, put = (r) => ev(([x, z]) => __lw.boltPut({ x, z, face: 0 }), [Math.sin(a) * r, Math.cos(a) * r]);
await put(5.3);
await step(1);
s = await now();
check(s.lamp.k === 1, 'his lamp is on in her shadow');
await page.keyboard.press('e');
await step(0.3);
check(!(await ev(() => __lw.mending())), 'too far away a press does not mend');
await put(4.6);
await step(0.2);
check(await ev(() => !document.querySelector('#prompt').hidden && document.querySelector('#prompt').textContent.includes('直す')), 'the word is on the screen');
await page.keyboard.press('e');
await step(3);
check(!!(await ev(() => __lw.mending())), 'a press there mends, without any iron');
await shot('mending');
// it is taken back in the middle, twice, and begins again
await go('crack');
await go('crack');
s = await now();
check(s.phase === 'play' && !(await ev(() => __lw.mending())) && s.crack.open && !s.crack.plate, 'taken back in the middle: he walks, the crack is open');
await put(4.4);
await step(0.3);
await page.keyboard.press('e');
await step(2);
await leave(() => !__lw.mending());
await step(0.5);
s = await now();
check(s.puzzles['c2-crack'] === 'solved' && s.crack.plate && !s.crack.open, 'left in the middle of the work the plate sits all the same');
check((await step(12, () => __lw.ch2().at === 'south')) < 12, 'then the south begins');
s = await now();
check(s.crack.plate, 'the plate stays on her');
await go('crack', false);
check((await step(2, () => __lw.ch2().at === 'south')) < 2, 'from a save with the crack closed it goes on at once');
await shot('after');

await browser.close();
console.log(fails.length ? `FAILED: ${fails.length}\n${fails.join('\n')}` : 'all well');
process.exit(fails.length ? 1 : 0);
