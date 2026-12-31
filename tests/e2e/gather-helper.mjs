// Between puzzles 1 and 2 lies the first iron, in line (docs/ARCHITECTURE.md, "The first iron, in line"); puzzles 3 and 4
// begin by themselves. Every script that presses 「続ける」 and wants the next puzzle passes through here.
const at = (page, fn, arg, what, timeout) =>
  page.waitForFunction(fn, arg, { timeout, polling: 50 }).catch(() => {
    throw new Error('timed out waiting for: ' + what);
  });

/** Wait until what comes before puzzle n has begun: the first iron (n = 2), or puzzle n itself (movies are the caller's business). */
export async function inGather(page, n, timeout = 240000) {
  await at(page, (n) => {
    const L = window.__lw, s = L.S();
    return s.p === n && s.gather === (n === 2) && s.phase === 'play' && !L.movie().id;
  }, n, n === 2 ? 'the first iron' : `puzzle ${n}`, timeout);
}
/** ... and on into puzzle n. keys: the first iron is played as a player does it (else a debug hook does it at once). */
export async function askNext(page, n, { keys = false, timeout = 240000 } = {}) {
  await inGather(page, n, timeout);
  if (n > 2) return;
  if (keys) await playLine(page, { timeout });
  else await page.evaluate(() => window.__lw.endLine());
  await at(page, () => window.__lw.S().p === 2 && !window.__lw.S().gather && window.__lw.S().phase === 'play' && window.__lw.line().mode === 'off', null, 'puzzle 2', timeout);
}

const step = (page, s, timeout) => at(page, (s) => window.__lw.line().step === s, s, `the step: ${s}`, timeout);
/** Dig with E until he has `n` grains on his back. */
async function digTo(page, n, timeout) {
  while ((await page.evaluate(() => window.__lw.gather().back)) < n) {
    if (!(await page.evaluate(() => window.__lw.toIron(6)))) throw new Error('no dark sand left');
    await at(page, () => window.__lw.gather().dark, null, 'dark sand before him', timeout);
    await page.keyboard.down('e');
    await at(page, (n) => window.__lw.gather().back >= n || !window.__lw.gather().dark, n, 'scoops', timeout);
    await page.keyboard.up('e');
  }
}
/** At the ship, hold E until he has let go of what is wanted. */
async function give(page, timeout) {
  await page.evaluate(() => window.__lw.teleport(4.5, 1));
  await at(page, () => window.__lw.gather().inter === 'give' && !document.querySelector('#prompt').hidden, null, 'the prompt to hand in', timeout);
  const was = await page.evaluate(() => window.__lw.gather().given);
  await page.keyboard.down('e');
  await at(page, (n) => window.__lw.gather().given > n && !window.__lw.gather().pouring, was, 'handed in', timeout);
  await page.keyboard.up('e');
  // he drives the plate home and comes down where he stood: whoever is put elsewhere meanwhile is brought back
  await at(page, () => !window.__lw.line().driving, null, 'his plates are on her', timeout);
}
/** The steps of the first iron, each as a player does it: with E, his feet and a tap on the card. on: called at every step. */
export const LINE_STEPS = {
  dig: (page, timeout) => digTo(page, 12, timeout),
  bring: give,
  async raise(page, timeout) {
    await page.evaluate(() => window.__lw.toBench());
    await at(page, () => window.__lw.tools().here === 'raise' && window.__lw.gather().inter === 'bench', null, 'he can put the bench together', timeout);
    await page.keyboard.press('e');
    await at(page, () => window.__lw.tools().up, null, 'the bench is being put together', timeout);
  },
  // the first tool is made in a scene of some 7 seconds, hundreds of frames on a slow machine: more than Playwright waits by itself
  async open(page, timeout = 240000) {
    // it opens by itself the first time; whoever closed it opens it again
    if (!(await page.evaluate(() => window.__lw.tools().open))) {
      await page.evaluate(() => window.__lw.toBench());
      await at(page, () => window.__lw.tools().here === 'open' && window.__lw.gather().inter === 'bench', null, 'he can open the bench', timeout);
      await page.keyboard.press('e');
    }
    await at(page, () => document.querySelector('.bench-page.on'), null, 'its page', timeout);
    for (let i = 0; i < 40 && !(await page.evaluate(() => window.__lw.tools().made)); i++) {
      await page.waitForTimeout(300); // a tap counts once the finger has rested
      await page.evaluate(() => document.querySelector('.bench-page.on [data-tool=width]')?.focus());
      await page.keyboard.press('Enter');
    }
    await at(page, () => window.__lw.tools().made === 1 && !window.__lw.tools().open, null, 'the tool is made, and the page closes by itself', timeout);
  },
  async comb(page, timeout) {
    // over the dark sand with the rake behind him, streak after streak
    for (let k = 0; (await page.evaluate(() => window.__lw.line().step)) === 'comb'; k++) {
      if (k > 30) throw new Error('no dark sand to comb');
      await page.evaluate(() => { const p = window.__lw.toIron(9), a = Math.atan2(p.z, p.x); for (const d of [0, 2.5, 5, 7.5]) window.__lw.rakeTo(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d); });
      const f = await page.evaluate(() => window.__lw.frames);
      await at(page, (f) => window.__lw.frames > f + 1, f, 'a frame', timeout);
    }
  },
  seal: give,
};
export async function playLine(page, { timeout = 240000, on = null } = {}) {
  await at(page, () => window.__lw.line().mode === 'work', null, 'the view leaves the tear', timeout);
  for (const s of ['dig', 'bring', 'raise', 'open', 'comb', 'seal']) {
    await step(page, s, timeout);
    await on?.(s);
    await LINE_STEPS[s](page, timeout);
  }
}

/** Dig dark sand with E (at least `scoops` times), carry it to the ship and hand all of it in, as a player does. */
export async function gatherSome(page, scoops = 3, timeout = 240000) {
  const g = () => page.evaluate(() => window.__lw.gather()), was = await g();
  if (!(await page.evaluate(() => window.__lw.toIron()))) throw new Error('no dark sand left');
  await at(page, () => window.__lw.gather().dark, null, 'dark sand before him', timeout);
  // a place is empty after three scoops: on to the next
  for (let n = 0; n < scoops; n = (await g()).scoops - was.scoops) {
    await page.evaluate(() => window.__lw.gather().dark || window.__lw.toIron());
    await at(page, () => window.__lw.gather().dark, null, 'more dark sand', timeout);
    await page.keyboard.down('e');
    await at(page, ([w, s]) => window.__lw.gather().scoops >= w + s || !window.__lw.gather().dark, [was.scoops, scoops], 'scoops', timeout);
    await page.keyboard.up('e');
  }
  await page.evaluate(() => window.__lw.teleport(0, 4.6));
  await at(page, () => window.__lw.gather().inter === 'give' && !document.querySelector('#prompt').hidden, null, 'the prompt to hand in', timeout);
  await page.keyboard.down('e');
  await at(page, () => window.__lw.gather().back === 0, null, 'handed in', timeout);
  await page.keyboard.up('e');
  const now = await g();
  // what came up meanwhile: the scoops, the last of which may still come up after he let go, and what his rake brought on the way
  if (now.ship !== was.ship + was.back + now.dug - was.dug || now.dug <= was.dug || now.misses !== was.misses) throw new Error('the iron does not add up: ' + JSON.stringify({ was, now }));
  return now;
}
