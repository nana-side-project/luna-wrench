// End-to-end play-through of chapter 1: start -> skip the opening -> puzzles 1-4 -> end card -> restart.
// It does not build or serve anything: run `npm run build && npx vite preview --port 4173 --strictPort` first
// (or `npm run dev`), then `LW_URL=http://localhost:4173/ node tests/e2e/run-all.mjs`.
// Software GL runs at about 1 frame per second, so the test drives Bolt through the window.__lw debug hooks
// (teleport, look...) and only uses real keys for the holds (E to dig / install, Q to wait).
// Exits non-zero on any failed step or page error.
import fs from 'node:fs';
import path from 'node:path';

const PW = process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);

const URL = process.env.LW_URL || 'http://localhost:4173/';
const CHROME = process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium';
const SLOW = 240000; // generous: software GL is slow

const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const errors = [];

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
const page = await ctx.newPage();
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log('[pageerror]', e.message);
});
page.on('console', (m) => {
  if (m.type() === 'error') console.log('[console.error]', m.text());
});

const S = () => page.evaluate(() => window.__lw.S());
const until = (fn, arg, what, timeout = SLOW) =>
  page.waitForFunction(fn, arg, { timeout, polling: 100 }).catch((e) => {
    throw new Error(`timed out waiting for: ${what} (${e.message.split('\n')[0]})`);
  });
const checkErrors = () => {
  if (errors.length) throw new Error('page error: ' + errors[0]);
};
async function step(name, fn) {
  log('▶', name);
  await fn();
  checkErrors();
  log('  ok', name);
}

/** With reduced motion a subtitle shows for only ~60 ms, so keep a log of every line Mira says. */
const watchSubs = () =>
  page.evaluate(() => {
    window.__subLog = [];
    new MutationObserver(() => {
      const t = document.querySelector('#sub').textContent;
      if (t) window.__subLog.push(t);
    }).observe(document.querySelector('#sub'), { childList: true, characterData: true, subtree: true });
  });

/** Reload the page (the game autosaves on leaving) and continue from the cold screen's 「つづきから」. */
async function reloadAndContinue() {
  await page.reload({ waitUntil: 'load', timeout: SLOW });
  await until(() => window.__lw && window.__lw.frames > 1, null, 'game running after reload');
  await watchSubs();
  if (!(await page.isVisible('#continue'))) throw new Error('「つづきから」 not offered after reload');
  if (!(await page.isVisible('#restart'))) throw new Error('「はじめから」 not offered after reload');
  if (!(await page.isHidden('#start'))) throw new Error('single start button still visible with a save');
  await page.click('#continue');
  await until(() => window.__lw.S().phase === 'play' && window.__lw.S().opened, null, 'play after continue');
}

/** Teleport Bolt and wait a couple of frames so the game sees him there. */
async function teleport(x, z) {
  const f0 = await page.evaluate(([x, z]) => {
    window.__lw.teleport(x, z);
    return window.__lw.frames;
  }, [x, z]);
  await until((f) => window.__lw.frames >= f + 2, f0, 'frames after teleport');
}

/** Hold a key until a condition holds in the page, then release it. */
async function holdKeyUntil(key, fn, arg, what) {
  await page.keyboard.down(key);
  try {
    await until(fn, arg, what);
  } finally {
    await page.keyboard.up(key);
  }
}

/** Dig where Bolt stands until the current part is found, then wait for it to reach his hands. */
async function digUp() {
  await holdKeyUntil('e', () => window.__lw.S().found, null, 'part found');
  await until(() => window.__lw.S().carry, null, 'part carried');
}

/** Carry to the rocket and install; wait for the reward screen. */
async function install() {
  await teleport(0, 4.6);
  await until(() => !document.querySelector('#prompt').hidden && document.querySelector('#promptT').textContent.includes('取り付ける'), null, 'install prompt');
  await holdKeyUntil('e', () => window.__lw.S().phase !== 'play', null, 'install finished');
}

/** Wait for the reward's continue button, check the reward text, and press it. */
async function rewardContinue(expectTitle) {
  await until(() => !document.querySelector('#reward').hidden && !document.querySelector('#rwNext').hidden, null, 'reward continue button', SLOW);
  const title = await page.textContent('#rwTitle');
  if (!title.includes(expectTitle)) throw new Error(`reward title "${title}" lacks "${expectTitle}"`);
  log('  reward:', title);
  await page.click('#rwNext');
}

try {
  await step('load', async () => {
    await page.goto(URL, { waitUntil: 'load', timeout: SLOW });
    await until(() => window.__lw && window.__lw.frames > 1, null, 'game running');
    await page.evaluate(() => localStorage.clear());
    await watchSubs();
    const cold = await page.isVisible('#start');
    if (!cold) throw new Error('cold screen start button not visible');
  });

  await step('start -> skip the opening', async () => {
    await page.click('#start');
    await until(() => !document.querySelector('#skip').hidden, null, 'skip button');
    await page.click('#skip');
    await until(() => window.__lw.S().phase === 'play' && window.__lw.S().opened, null, 'play after skip');
    const s = await S();
    if (s.p !== 1) throw new Error('expected puzzle 1, got ' + s.p);
    if (await page.isHidden('#photo')) throw new Error('memory photo card not shown');
  });

  await step('puzzle 1: stand where the photo was taken', async () => {
    const v = await page.evaluate(() => window.__lw.view());
    await teleport(v.x, v.z);
    await until(() => window.__lw.S().matched, null, 'photo matched');
    const goal = await page.textContent('#goalT');
    if (!goal.includes('燃料ポンプを掘り出す')) throw new Error('goal after match: ' + goal);
  });
  await step('puzzle 1: dig up the fuel pump, carry, install', async () => {
    const p = await page.evaluate(() => window.__lw.pumpAt());
    await teleport(p.x, p.z);
    await digUp();
    await install();
    await rewardContinue('ミラが自分の名前を思い出した');
    await until(() => window.__lw.S().p === 2 && window.__lw.S().phase === 'play', null, 'puzzle 2 started');
    if (await page.isHidden('#sig')) throw new Error('signal arc not shown in puzzle 2');
  });

  await step('puzzle 2: dig at the bottom of the northern rille', async () => {
    const t2 = await page.evaluate(() => window.__lw.t2());
    await teleport(t2.x, t2.z);
    await until(() => window.__lw.sig().clear, null, 'clear signal near the antenna');
    await digUp();
    await install();
    await rewardContinue('墜落の理由が分かった');
    await until(() => window.__lw.S().p === 3 && window.__lw.S().phase === 'play', null, 'puzzle 3 started');
    if (await page.isHidden('#clock')) throw new Error('lunar clock not shown in puzzle 3');
  });

  await step('save: reload in puzzle 3 and continue', async () => {
    await reloadAndContinue();
    const s = await S();
    if (s.p !== 3 || s.matched) throw new Error(`restored wrong state: p${s.p} matched=${s.matched}`);
    if (await page.isHidden('#clock')) throw new Error('clock not restored');
    if (await page.isHidden('#photo')) throw new Error('memory #3 not restored');
    if ((await page.textContent('#pTitle')) !== 'ミラの記憶 #3') throw new Error('photo title not restored');
    if (!(await page.textContent('#goalT')).includes('影')) throw new Error('goal not restored');
  });

  await step('puzzle 3: hold Q until the shadow matches, release', async () => {
    const near = () => {
      const p = window.__lw.p3();
      let d = p.tau3 - p.tau;
      d -= Math.round(d);
      return Math.abs(d) < 0.008;
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      await holdKeyUntil('q', near, null, 'sun within .008 of the moment');
      const p = await page.evaluate(() => window.__lw.p3());
      log(`  released at tau ${p.tau.toFixed(4)} (moment ${p.tau3}), clock ${await page.textContent('#clockT')}`);
      const ok = await page
        .waitForFunction(() => window.__lw.S().matched, null, { timeout: 60000, polling: 100 })
        .then(() => true)
        .catch(() => false);
      if (ok) break;
      log('  overshot: winding the sun back a little and trying again');
      await page.evaluate(() => window.__lw.setSun(window.__lw.p3().tau3 - 0.04));
    }
    const s = await S();
    if (!s.matched) throw new Error('shadow never matched');
    const tip = await page.evaluate(() => window.__lw.p3());
    if (Math.abs(tip.tau - tip.tau3) > 1e-9) throw new Error('sun did not settle on the moment: ' + tip.tau);
  });
  await step('puzzle 3: dig up the navigation core, carry, install', async () => {
    const p3 = await page.evaluate(() => window.__lw.p3().P3);
    await teleport(p3.x, p3.z);
    await digUp();
    await install();
    await rewardContinue('帰り道が分かった');
    await until(() => window.__lw.S().p === 4 && window.__lw.S().phase === 'play', null, 'puzzle 4 started');
    if (await page.isHidden('#words')) throw new Error('words card not shown in puzzle 4');
  });

  await step('puzzle 4: a wrong cold zone first', async () => {
    const z = await page.evaluate(() => window.__lw.zones()[0]);
    await teleport(z.x, z.z);
    await until(
      () => window.__subLog.some((t) => t.includes('地球が見えるわ') || t.includes('地球がこっちを見てる')),
      null,
      "Mira's wrong-place line",
    );
    const w = await page.evaluate(() => window.__lw.p4().words);
    log('  words lit:', JSON.stringify(w));
    if (!w[0] || !w[1] || w[2]) throw new Error('expected cold + frost but Earth visible, got ' + JSON.stringify(w));
    if ((await S()).matched) throw new Error('matched in the wrong zone');
  });
  await step('puzzle 4: the shadow behind the wall rock', async () => {
    const p = await page.evaluate(() => window.__lw.p4());
    await teleport(p.Z4.x, p.Z4.z);
    await until(() => window.__lw.S().matched, null, 'words matched');
    const w = await page.evaluate(() => window.__lw.p4().words);
    if (!w.every(Boolean)) throw new Error('not all words lit: ' + JSON.stringify(w));
  });
  await step('puzzle 4: dig up the igniter, install -> test fire -> reward', async () => {
    const p = await page.evaluate(() => window.__lw.p4().P4);
    await teleport(p.x, p.z);
    await digUp();
    await teleport(0, 4.6);
    await until(() => document.querySelector('#promptT').textContent.includes('取り付ける'), null, 'install prompt');
    let sawCine = false, sawFire = false;
    await page.keyboard.down('e');
    try {
      await until(() => window.__lw.S().phase !== 'play', null, 'install finished');
    } finally {
      await page.keyboard.up('e');
    }
    // watch the cutscene until the reward screen comes up
    const deadline = Date.now() + SLOW;
    while (Date.now() < deadline) {
      const st = await page.evaluate(() => ({ phase: window.__lw.S().phase, fire: window.__lw.ignite().on || window.__lw.ignite().off > 0, cine: !!window.__lw.op().cineCam }));
      sawCine ||= st.phase === 'cine' || st.cine;
      sawFire ||= st.fire;
      if (!(await page.isHidden('#reward'))) break;
      await page.waitForTimeout(50);
    }
    log(`  test fire: cutscene ${sawCine ? 'seen' : 'NOT seen'}, flame ${sawFire ? 'seen' : 'not caught (reduced motion makes it 60 ms)'}`);
    if (!sawCine) throw new Error('test-fire cutscene did not run');
    await rewardContinue('エンジンに火が入った');
  });

  await step('end card with four times', async () => {
    await until(() => !document.querySelector('#end').hidden, null, 'end card');
    const times = await page.$$eval('#end .stats dd', (d) => d.map((x) => x.textContent));
    log('  stats:', times.join(' | '));
    for (let i = 0; i < 4; i++) if (!/^\d+:\d\d$/.test(times[i])) throw new Error(`time ${i + 1} malformed: ${times[i]}`);
    const s = await S();
    if (!s.done || s.phase !== 'end') throw new Error('state not at end: ' + s.phase);
    if (!s.times.every((t) => t > 0)) throw new Error('a puzzle time is zero: ' + JSON.stringify(s.times));
  });

  await step('「1問目から遊ぶ」 restarts at puzzle 1', async () => {
    await page.click('#again');
    await until(() => window.__lw.S().phase === 'play' && window.__lw.S().p === 1 && !window.__lw.S().matched, null, 'puzzle 1 again');
    if (!(await page.isHidden('#end'))) throw new Error('end card still visible');
    if (await page.isHidden('#photo')) throw new Error('photo card not shown after restart');
    const goal = await page.textContent('#goalT');
    if (!goal.includes('ミラの記憶の場所へ')) throw new Error('goal after restart: ' + goal);
  });

  checkErrors();
  log('PASS: chapter 1 played through');
  await browser.close();
  process.exit(0);
} catch (e) {
  log('FAIL:', e.message);
  try {
    // never into the repo root: test-results/ is gitignored
    const shot = process.env.LW_FAIL_SHOT || path.join(process.env.LW_SHOTS || 'test-results', 'e2e-failure.png');
    fs.mkdirSync(path.dirname(shot), { recursive: true });
    await page.screenshot({ path: shot, timeout: 60000 });
    log('  screenshot saved to ' + shot);
  } catch {
    /* ignore */
  }
  await browser.close();
  process.exit(1);
}
