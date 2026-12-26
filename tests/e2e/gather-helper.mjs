// Between two puzzles lies the gathering time (docs/ARCHITECTURE.md, "The gathering time"): every script that presses
// 「続ける」 and wants the next puzzle passes through it here.
const at = (page, fn, arg, what, timeout) =>
  page.waitForFunction(fn, arg, { timeout, polling: 50 }).catch(() => {
    throw new Error('timed out waiting for: ' + what);
  });

/** Wait until the gathering time before puzzle n has begun (movies are the caller's business). */
export async function inGather(page, n, timeout = 240000) {
  await at(page, (n) => window.__lw.gather().next === n && window.__lw.S().phase === 'play' && !window.__lw.movie().id, n, `the gathering time before puzzle ${n}`, timeout);
}
/**
 * From the gathering time into puzzle n. keys: as a player does it, beside the ship with an empty back and E (else through
 * the debug hook, from anywhere).
 */
export async function askNext(page, n, { keys = false, timeout = 240000 } = {}) {
  await inGather(page, n, timeout);
  if (keys) {
    await page.evaluate(() => window.__lw.teleport(0, 4.6));
    await at(page, () => window.__lw.gather().inter === 'ask' && window.__lw.gather().t > 0.8 && !document.querySelector('#prompt').hidden && document.querySelector('#promptT').textContent.includes('次の部品のことを聞く'), null, 'the prompt to ask', timeout);
    await page.keyboard.press('e');
  } else await page.evaluate(() => void window.__lw.askMira());
  await at(page, (n) => window.__lw.S().p === n && !window.__lw.S().gather && window.__lw.S().phase === 'play', n, `puzzle ${n}`, timeout);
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
  const back = (await g()).back;
  await page.evaluate(() => window.__lw.teleport(0, 4.6));
  await at(page, () => window.__lw.gather().inter === 'give' && !document.querySelector('#prompt').hidden, null, 'the prompt to hand in', timeout);
  await page.keyboard.down('e');
  await at(page, () => window.__lw.gather().back === 0, null, 'handed in', timeout);
  await page.keyboard.up('e');
  const now = await g();
  if (now.ship !== was.ship + back || now.dug !== was.dug + back - was.back || now.misses !== was.misses) throw new Error('the iron does not add up: ' + JSON.stringify({ was, now }));
  return now;
}
