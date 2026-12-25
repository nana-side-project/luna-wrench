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
