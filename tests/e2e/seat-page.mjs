// A page with the trial 「いない席」 in it, on a clock moved on by hand, and two thumbs to play it with. For tests/e2e/seat.mjs, tools/seat-gap.mjs
// and tools/film-seat.mjs.
import { heldClock } from './clock.mjs';
const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');

export const launch = () => chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

export async function seatPage(browser, { url = process.env.LW_URL || 'http://localhost:4173/', query = '?tier=phone&try=seat', html = false, reduced = false, view = [844, 390], touch = true, scale = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: view[0], height: view[1] }, hasTouch: touch, deviceScaleFactor: scale, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(heldClock);
  // the other way to ask for it: written into the page itself, as in a single file
  if (html) await ctx.route((u) => u.pathname === '/' || u.pathname.endsWith('index.html'), async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace('<html', '<html data-try="seat"') }); });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url + query, { timeout: 120000 });
  await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 240000, polling: 100 });
  await page.evaluate(() => { window.__film.hold(); window.__film.timers = true; });
  const P = { page, ctx, errors, secs: 0 };

  /** n steps of `ms`; every one is worked out, only the last is drawn if asked for. Returns what the visit says of itself and what stands on the screen. */
  P.step = async (n = 1, { draw = false, ms = 50, grab = false } = {}) => {
    P.secs += (n * ms) / 1000;
    return page.evaluate(async ([n, draw, ms, grab]) => {
      let jpg = null;
      for (let i = 0; i < n; i++) {
        window.__film.blind = !(draw && i === n - 1);
        window.__film.step(ms);
        if (grab && i === n - 1) jpg = document.querySelector('#gl').toDataURL('image/jpeg', 0.93); // before the browser takes the picture away
        for (let k = 0; k < 8; k++) await 0;
      }
      const el = (s) => document.querySelector(s), on = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
      return { ...window.__lw.seat?.(), now: performance.now() / 1000, jpg, sub: on(el('#sub')) ? el('#sub').textContent : '', ask: on(el('#ask')), act: on(el('#tAct')) ? el('#tAct').textContent : null, prompt: on(el('#prompt')) ? el('#promptT').textContent : null, card: on(el('#goal')) ? el('#goal').textContent.trim() : null, ring: on(el('.mv-ring b')) ? el('.mv-ring b').textContent : null };
    }, [n, draw, ms, grab]);
  };
  P.until = async (f, what, most = 30, n = 2) => {
    for (let i = 0; i < (most * 20) / n; i++) { const s = await P.step(n); if (f(s)) return s; }
    throw new Error(`timed out: ${what} ${JSON.stringify(await P.step())}`);
  };
  /** The picture as it is now, with everything that lies over it. */
  P.shot = async (path) => {
    await page.evaluate(() => { const g = document.querySelector('#gl'), c = document.createElement('canvas'); c.id = 'copy'; c.width = g.width; c.height = g.height; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; window.__film.blind = false; window.__film.step(1); c.getContext('2d').drawImage(g, 0, 0); g.after(c); });
    const png = await page.screenshot({ path, timeout: 120000 });
    await page.evaluate(() => document.querySelector('#copy').remove());
    return png;
  };
  /** The mean and the brightest tenth of the 3D picture, 0..255. */
  P.light = () => page.evaluate(() => {
    const g = document.querySelector('#gl'), c = document.createElement('canvas');
    c.width = 211; c.height = 98;
    window.__film.blind = false; window.__film.step(1);
    const x = c.getContext('2d'); x.drawImage(g, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data, l = [];
    for (let i = 0; i < d.length; i += 4) l.push(Math.max(d[i], d[i + 1], d[i + 2]));
    l.sort((a, b) => b - a);
    return { mean: l.reduce((a, b) => a + b, 0) / l.length, top: l.slice(0, l.length / 10).reduce((a, b) => a + b, 0) / (l.length / 10), px: [...d.filter((_, i) => i % 4 !== 3)] };
  });

  // ---- two thumbs, each with a finger of its own
  const fingers = new Map();
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers].map(([id, p]) => ({ id, x: p.x, y: p.y })) });
  P.middle = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  P.down = async (id, p) => { fingers.set(id, p); await send('touchStart'); };
  P.move = async (id, p) => { fingers.set(id, p); await send('touchMove'); };
  P.up = async (id) => { if (fingers.delete(id)) await send(fingers.size ? 'touchMove' : 'touchEnd'); if (!fingers.size) return; };
  let joy = null;
  /** The stick: x to the right, y ahead, -1..1; (0, 0): the thumb leaves the glass. */
  P.stick = async (x, y) => {
    if (!x && !y) { if (joy) await P.up(1); joy = null; return; }
    if (!joy) await P.down(1, (joy = await P.middle('#joy')));
    await P.move(1, { x: joy.x + x * 46, y: joy.y - y * 46 });
  };
  P.tap = async (sel, held = 2) => {
    const p = await P.middle(sel);
    await P.down(2, p);
    const s = await P.step(held);
    await P.up(2);
    await P.step(1);
    return s;
  };
  /** He goes there with the stick alone, first to the right distance from the lamp or both together. */
  P.go = async (phi, d, { tol = 1.2, near = 0.04, stop = null, most = 60 } = {}) => {
    let s = await P.step();
    for (let i = 0; i < most * 20; i++) {
      const a = phi - s.phi, b = d - s.d;
      if ((Math.abs(a) < tol && Math.abs(b) < near) || stop?.(s)) break;
      const x = Math.abs(a) < tol ? 0 : Math.sign(a) * Math.max(0.35, Math.min(1, Math.abs(a) / 9)), y = Math.abs(b) < near ? 0 : Math.sign(b) * Math.max(0.35, Math.min(1, Math.abs(b) / 0.4));
      const l = Math.max(1, Math.hypot(x, y));
      await P.stick(x / l, y / l);
      s = await P.step(1);
    }
    await P.stick(0, 0);
    return P.step(3);
  };
  P.start = async () => { await page.evaluate(() => document.querySelector('#start').click()); return P.step(2); };
  return P;
}
