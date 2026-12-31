// End-to-end play-through of chapter 1: start -> skip the opening -> puzzles 1-4 -> into chapter 2 -> restart. LW_KEEP=file keeps the save of a finished chapter 1.
// It does not build or serve anything: run `npm run build && npx vite preview --port 4173 --strictPort` first
// (or `npm run dev`), then `LW_URL=http://localhost:4173/ node tests/e2e/run-all.mjs`.
// Software GL runs at about 1 frame per second, so the test drives Bolt through the window.__lw debug hooks
// (teleport, look...) and only uses real keys for the holds (E to dig / install, Q to wait).
// Between puzzles 1 and 2 the first iron, in line, is played. Without LW_GATHER not a grain more is dug, and nothing may
// miss it; with LW_GATHER=1 dark sand is dug and handed in in the middle of each puzzle as well.
// Exits non-zero on any failed step or page error.
import { leaveScene } from './leave-helper.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { askNext, gatherSome, inGather } from './gather-helper.mjs';

const PW = process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);

const URL = process.env.LW_URL || 'http://localhost:4173/';
const CHROME = process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium';
const GATHER = process.env.LW_GATHER === '1';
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
page.setDefaultTimeout(SLOW); // a click waits for the next picture, and software may take long over one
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

/**
 * With reduced motion and fastText (players get time to read; the tests do not need it) a subtitle shows for only
 * ~60 ms, so keep a log of every line Mira says. Also every sight of her name while she has not said it herself: any
 * visible text or name tag with ミラ or MIRA in puzzle 1, until the reward's second line.
 */
const watchSubs = () =>
  page.evaluate(() => {
    window.__lw.fastText(true);
    window.__named = [];
    window.__tags = [];
    const look = () => {
      requestAnimationFrame(look);
      const S = window.__lw.S(), tag = document.querySelector('#rwTag').textContent, lines = [...document.querySelectorAll('#rwLines p')].map((p) => p.textContent);
      if (S.phase === 'reward') {
        const t = tag + '|' + lines.join('/');
        if (window.__tags.at(-1) !== t) window.__tags.push(t);
      }
      if (S.p !== 1 || S.phase === 'cold' || lines[1]) return;
      const walk = document.createTreeWalker(document.querySelector('#stage') || document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode()); )
        if (/ミラ|MIRA/.test(n.data) && !/STYLE|SCRIPT/.test(n.parentElement.tagName) && n.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true })) window.__named.push(n.data.trim());
      const d = document.querySelector('#sub').dataset.tag;
      if (d && /ミラ|MIRA/.test(d)) window.__named.push('tag ' + d);
    };
    look();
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
async function rewardContinue(expectTitle, during) {
  if (during) await during();
  await until(() => !document.querySelector('#reward').hidden && !document.querySelector('#rwNext').hidden, null, 'reward continue button', SLOW);
  const title = await page.textContent('#rwTitle');
  if (!title.includes(expectTitle)) throw new Error(`reward title "${title}" lacks "${expectTitle}"`);
  log('  reward:', title);
  await page.click('#rwNext');
  await skipMovie();
}
/** With LW_GATHER: a load of dark sand to the ship, before the next step. */
async function gatherIf(where) {
  if (!GATHER) return;
  const was = await S(), g = await gatherSome(page), s = await S();
  log(`  iron ${where}: ${g.ship} in the ship, the hint clock stood still for ${g.held.toFixed(1)} s`);
  if (s.p !== was.p || s.gather !== was.gather || s.matched !== was.matched || s.found) throw new Error('gathering changed the puzzle: ' + JSON.stringify(s));
  if (!s.gather && !(g.held > 0 && g.held <= 240)) throw new Error('the hint clock did not stand still: ' + g.held);
  if (!(await page.textContent('.iron-line')).includes('船' + g.ship.toLocaleString('en-US'))) throw new Error('the amounts: ' + (await page.textContent('.iron-line')));
}
/** A short movie may follow the reward (tests/e2e/movies.mjs plays them): leave it. */
async function skipMovie() {
  if (!(await page.evaluate(() => window.__lw.movie().id?.startsWith('ch1')))) return; // the first scene of chapter 2 is left alone
  await leaveScene(page, () => !window.__lw.movie().id);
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
    await until(() => !document.querySelector('#skip').hidden, null, 'the opening');
    await leaveScene(page, () => window.__lw.S().phase !== 'op');
    await until(() => window.__lw.S().phase === 'play' && window.__lw.S().opened, null, 'play after skip');
    const s = await S();
    if (s.p !== 1) throw new Error('expected puzzle 1, got ' + s.p);
    if (await page.isHidden('#photo')) throw new Error('memory photo card not shown');
  });

  const noName = async () => {
    const seen = await page.evaluate(() => [...new Set(window.__named)]);
    if (seen.length) throw new Error('her name is seen before she says it: ' + JSON.stringify(seen));
  };
  await step('puzzle 1: the first talk shows the rocket, once', async () => {
    if (!(await page.textContent('#goalT')).includes('ロケットの記憶の場所へ')) throw new Error('goal: ' + (await page.textContent('#goalT')));
    if ((await page.textContent('#pTitle')) !== 'ロケットの記憶 #1') throw new Error('photo title: ' + (await page.textContent('#pTitle')));
    const talk = async () => {
      await teleport(1.6, -6.2);
      await until(() => !document.querySelector('#prompt').hidden && document.querySelector('#promptT').textContent.includes('ロケットの声を聞く'), null, 'talk prompt');
      await page.keyboard.press('e');
    };
    await talk();
    await until(() => !!window.__lw.op().cineCam, null, 'the shot of the rocket');
    if ((await S()).phase !== 'play') throw new Error('the shot must not leave the play phase');
    await until(() => window.__subLog.some((t) => t.includes('ポンプ')), null, 'her line in the shot');
    // the page is closed in the middle of it
    await reloadAndContinue();
    const s = await S();
    if (s.p !== 1 || !(await page.isHidden('#reward'))) throw new Error('puzzle 1 does not simply go on after closing the page in the shot');
    await talk();
    await until(() => window.__subLog.length > 0, null, 'a second talk');
    if (await page.evaluate(() => !!window.__lw.op().cineCam)) throw new Error('the shot came twice');
    await noName();
  });
  await step('the compass shows the rocket at its edge while it speaks behind the camera', async () => {
    await teleport(20, -60);
    await page.evaluate(() => {
      window.__lw.fastText(false);
      window.__lw.cam({ yaw: -(Math.atan2(-20, 60) + 2.4), fp: false });
    });
    const mark = () =>
      page.evaluate(() => {
        const e = document.querySelector('#compass .rk'), r = e.getBoundingClientRect(), c = document.querySelector('#compass').getBoundingClientRect(), g = document.querySelector('#goal').getBoundingClientRect(), b = document.querySelector('#status').getBoundingClientRect();
        return { shown: r.width > 0, text: e.textContent, inside: r.left >= Math.max(c.left, b.right) && r.right <= Math.min(c.right, g.left), op: Number(getComputedStyle(e.parentElement).opacity) };
      });
    await until(() => !document.querySelector('#sub').dataset.who, null, 'quiet');
    await until(() => document.querySelector('#compass .rk').getBoundingClientRect().width === 0, null, 'the mark out of view while she is quiet');
    await page.evaluate(() => window.__lw.sayNow('……ウサギ……ミミ……'));
    await until(() => document.querySelector('#sub').dataset.range === 'far', null, 'a line over the radio');
    await until(() => Number(getComputedStyle(document.querySelector('#compass .rk').parentElement).opacity) > 0.9 && document.querySelector('#compass .rk').getBoundingClientRect().width > 0, null, 'the mark at the edge');
    const m = await mark();
    log('  ', JSON.stringify(m));
    if (!m.shown || !m.inside || !/[◀▶]/.test(m.text)) throw new Error('the mark: ' + JSON.stringify(m));
    await page.evaluate(() => window.__lw.fastText(true));
    await until(() => !document.querySelector('#sub').dataset.who, null, 'the line has gone');
  });

  await step('puzzle 1: stand where the photo was taken', async () => {
    const v = await page.evaluate(() => window.__lw.view());
    await teleport(v.x, v.z);
    await until(() => window.__lw.S().matched, null, 'photo matched');
    const goal = await page.textContent('#goalT');
    if (!goal.includes('燃料ポンプを掘り出す')) throw new Error('goal after match: ' + goal);
    if (!(await page.textContent('#goalP')).includes('黒い跡から出ている管')) throw new Error('how to go on: ' + (await page.textContent('#goalP')));
    // the sign: the pump's pipe stands in one of the scars, not under his feet, and he turns his eyes to it
    await until(() => window.__lw.pipe().up && window.__lw.noticed() > 0.9, null, 'the pipe is up and he looks at it');
    const at = await page.evaluate(() => ({ pipe: window.__lw.pipe(), pump: window.__lw.pumpAt(), scars: window.__lw.scars(), bolt: window.__lw.bolt() }));
    const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    if (far(at.pipe, at.pump) > 0.01 || Math.min(...at.scars.map((s) => far(s, at.pump))) > 0.01) throw new Error('the pump does not lie in a scar: ' + JSON.stringify(at));
    if (far(at.pipe, at.bolt) < 1.5 || far(at.pipe, at.bolt) > 6.5) throw new Error('the pipe is not near him: ' + JSON.stringify(at));
  });
  await step('puzzle 1: dig up the fuel pump, carry, install', async () => {
    const p = await page.evaluate(() => window.__lw.pumpAt());
    await teleport(p.x, p.z);
    await digUp();
    await install();
    await rewardContinue('ミラが自分の名前を思い出した');
    await noName();
    const tags = await page.evaluate(() => window.__tags);
    log('  name tag and lines:', JSON.stringify(tags));
    if (!tags[0].startsWith('ROCKET|') || !tags.at(-1).startsWith('MIRA|') || tags.some((t) => t.startsWith('MIRA|') && !t.includes('ワタシ……ミラ。'))) throw new Error('the reward tag goes ROCKET -> MIRA with her name');
    await inGather(page, 2);
    if (!(await page.isHidden('#sig')) || !(await page.isHidden('#photo'))) throw new Error('something of a puzzle is on the screen in the first iron');
    if ((await page.textContent('#goalT')) !== '船の穴を、鉄でふさぐ') throw new Error('goal in the first iron: ' + (await page.textContent('#goalT')));
    await askNext(page, 2, { keys: true });
    const g = await page.evaluate(() => ({ ...window.__lw.gather(), ...window.__lw.line() }));
    if (g.given !== 36 || g.asked !== 4 || g.lined !== 1 || g.back < 1) throw new Error('after the first iron: ' + JSON.stringify(g));
    if (await page.isHidden('#sig')) throw new Error('signal arc not shown in puzzle 2');
  });

  await step('puzzle 2: dig at the bottom of the northern rille', async () => {
    await gatherIf('in puzzle 2');
    const t2 = await page.evaluate(() => window.__lw.t2());
    await teleport(t2.x, t2.z);
    await until(() => window.__lw.sig().clear, null, 'clear signal near the antenna');
    await digUp();
    await install();
    await rewardContinue('ミラの言葉がもどった');
    await inGather(page, 3); // by itself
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
    await gatherIf('in puzzle 3');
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
    if (!(await page.textContent('#goalP')).includes('返事をしている場所')) throw new Error('how to go on: ' + (await page.textContent('#goalP')));
    await until(() => window.__lw.reply().light > 0.3 && window.__lw.reply().told > 0, null, "the core's screen answers, seen and heard");
    // the view turns to it in the frame after its first answer: only then may he be placed elsewhere
    const f0 = await page.evaluate(() => window.__lw.frames);
    await until((f) => window.__lw.frames >= f + 3, f0, 'the view has turned to the answer');
    // and Bolt's sight frames it from beside the ship (the rock has had its turn)
    await page.evaluate(() => {
      const { P3 } = window.__lw.p3(), az = Math.atan2(P3.x - 4, -(P3.z + 7));
      window.__lw.teleport(4, -7);
      window.__lw.cam({ yaw: -az - 0.14, pitch: 0.2, dist: 8, fp: false, face: Math.PI - az });
    });
    await until(() => window.__lw.sight().some((m) => m.id === 'noticed' && m.a > 0.5), null, 'a circle round the answering core');
    if (await page.evaluate(() => window.__lw.sight().some((m) => m.id === 'rabbit'))) throw new Error('the rock is still framed');
  });
  await step('puzzle 3: dig up the navigation core, carry, install', async () => {
    const p3 = await page.evaluate(() => window.__lw.p3().P3);
    await teleport(p3.x, p3.z);
    await digUp();
    await install();
    await rewardContinue('帰り道が分かった');
    await inGather(page, 4);
    if (await page.isHidden('#words')) throw new Error('words card not shown in puzzle 4');
  });

  await step('puzzle 4: a wrong cold zone first', async () => {
    await gatherIf('in puzzle 4');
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
    // lines still waiting when a quick player installs: they must not play over the countdown
    await page.evaluate(() => window.__lw.sayAll(['古い言葉、一。', '古い言葉、二。', '古い言葉、三。']));
    let sawCine = false, sawFire = false;
    await page.keyboard.down('e');
    try {
      await until(() => window.__lw.S().phase !== 'play', null, 'install finished');
    } finally {
      await page.keyboard.up('e');
    }
    const before = await page.evaluate(() => window.__subLog.length);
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
    const fireLog = await page.evaluate((n) => window.__subLog.slice(n), before);
    if (fireLog.some((t) => t.includes('古い言葉'))) throw new Error('an old line played in the test fire: ' + fireLog.join(' / '));
    if (!fireLog.some((t) => t.includes('3'))) throw new Error('the countdown was not seen: ' + fireLog.join(' / '));
    await rewardContinue('エンジンに火が入った');
  });

  await step('the evening goes on into chapter 2', async () => {
    await until(() => window.__lw.ch2().on === 'rest', null, 'chapter 2');
    const s = await S();
    log('  times:', s.times.map((t) => Math.round(t)).join(' | '));
    const g = await page.evaluate(() => window.__lw.gather());
    log('  iron:', g.given);
    if (g.pours !== (GATHER ? 5 : 2) || (GATHER ? g.given < 60 : g.given !== 36)) throw new Error('iron at the end: ' + JSON.stringify(g));
    if (!(await page.isHidden('#end'))) throw new Error('the old end card stands over it');
    if (!s.done || !s.times.every((t) => t > 0)) throw new Error('chapter 1 is not done, or a puzzle time is zero: ' + JSON.stringify(s));
    const kept = await page.evaluate(() => localStorage.getItem('lw-save-v2'));
    if (JSON.parse(kept).ext.ch2.at !== 'rest') throw new Error('it is not in the save');
    if (process.env.LW_KEEP) fs.writeFileSync(process.env.LW_KEEP, kept); // ch2-run.mjs can go on with it (LW_SAVE)
  });

  await step('from there chapter 1 begins anew at puzzle 1', async () => {
    await page.evaluate(() => document.querySelector('#again').click());
    await until(() => window.__lw.S().phase === 'play' && window.__lw.S().p === 1 && !window.__lw.S().matched, null, 'puzzle 1 again');
    if (!(await page.isHidden('#end'))) throw new Error('end card still visible');
    if (await page.isHidden('#photo')) throw new Error('photo card not shown after restart');
    const goal = await page.textContent('#goalT');
    if (!goal.includes('ロケットの記憶の場所へ')) throw new Error('goal after restart: ' + goal);
  });

  await step('the reward of puzzle 1 tapped through (no reduced motion)', async () => {
    // reload without the system's setting: the lines are typed
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await reloadAndContinue();
    const v = await page.evaluate(() => window.__lw.view());
    await teleport(v.x, v.z);
    await until(() => window.__lw.S().matched, null, 'photo matched');
    const p = await page.evaluate(() => window.__lw.pumpAt());
    await teleport(p.x, p.z);
    await digUp();
    await install();
    await rewardContinue('ミラが自分の名前を思い出した', async () => {
      await until(() => document.querySelector('#rwLines').textContent.length > 1, null, 'the first line types');
      if ((await page.textContent('#rwTag')) !== 'ROCKET') throw new Error('tag while the first line types');
      const at = Date.now();
      while (!(await page.isVisible('#rwNext')) && Date.now() - at < 60000) {
        await page.keyboard.press('Enter');
        await page.waitForTimeout(150);
      }
      if ((await page.textContent('#rwTag')) !== 'MIRA') throw new Error('tag after a tap');
    });
    await noName();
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
