// 鉄集めの遊びが、いまも動くかを機械で確かめる（遊べる版 c0e6cd8 を preview で立てておく。README の「いま遊ぶには」）。
// はじめての鉄を、人と同じキー操作で最後まで通し、道具を全部持たせて、砂を1回投げる。絵も残す。
//   LW_URL=http://localhost:4173/ LW_OUT=<絵を置くフォルダ> node extras/iron-sand/play-check.mjs
// 遅い機械（GPUなし）で5〜10分。Playwright と Chromium の場所は PLAYWRIGHT と CHROMIUM で変えられる。
import { mkdirSync } from 'node:fs';
import { inGather, playLine } from './source/tests/e2e/gather-helper.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/', OUT = process.env.LW_OUT || 'test-results/iron-sand';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 960, height: 444 }, reducedMotion: 'reduce' })).newPage();
const errors = [], t0 = Date.now(), say = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
page.on('pageerror', (e) => errors.push(e.message));
const until = (f, a) => page.waitForFunction(f, a, { timeout: 180000, polling: 50 });
const frames = async (n) => { const f = await page.evaluate(() => window.__lw.frames); await until((x) => window.__lw.frames >= x, f + n); };
const shot = async (name) => { await frames(4); await page.screenshot({ path: `${OUT}/${name}.png` }); say('絵：' + name); };
try {
  await page.goto(url + '?tier=phone', { timeout: 120000 });
  await until(() => window.__lw?.frames > 1);
  await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#start').click(); });
  await until(() => !document.querySelector('#skip').hidden);
  await page.evaluate(() => document.querySelector('#skip').click());
  await until(() => window.__lw.S().phase === 'play');
  await page.evaluate(() => { window.__lw.maxStep = 0.25; window.__lw.toGather(1); });
  await inGather(page, 2);
  await playLine(page, { on: (s) => say('はじめての鉄：' + s) });
  const end = await page.evaluate(() => ({ closed: window.__lw.S().lined, plates: window.__lw.line().plates.seated.length, rake: window.__lw.tools().lv.width }));
  if (end.closed !== 1 || end.plates !== 4 || end.rake !== 1) throw new Error('裂け目がふさがっていない：' + JSON.stringify(end));
  say('裂け目がふさがった', JSON.stringify(end));
  await until(() => window.__lw.line().mode === 'off');
  await page.evaluate(() => { window.__lw.setTools({ width: 3, basket: 3, throw: 2, pull: 1 }); window.__lw.giveIron(300); window.__lw.toBench(); });
  await until(() => window.__lw.tools().here === 'open');
  await page.evaluate(() => window.__lw.openBench());
  await until(() => document.querySelector('.bench-page.on'));
  await shot('bench');
  await page.evaluate(() => window.__lw.openBench(false));
  await frames(3);
  const ship = await page.evaluate(() => { const n = window.__lw.gather().ship; window.__lw.teleport(14, 12); window.__lw.throwNow(); return n; });
  await until(() => window.__lw.balls().length > 0);
  await page.screenshot({ path: `${OUT}/throw.png` });
  await until((n) => window.__lw.gather().ship > n, ship);
  say('投げた砂が、船に入った', ship, '→', await page.evaluate(() => window.__lw.gather().ship));
  if (errors.length) throw new Error('ページのエラー：' + errors.join(' / '));
  say('OK');
} catch (e) {
  await page.screenshot({ path: OUT + '/fail.png' }).catch(() => {});
  console.error('だめ：', e.message, errors);
  process.exitCode = 1;
} finally { await b.close(); }
