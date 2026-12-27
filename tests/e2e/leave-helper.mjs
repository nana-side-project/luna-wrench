// Leaving a scene as a player does (ui/watch.ts): the first press brings 「とばす」, one on it leaves. With Enter, or with a finger.
/** over: a function for the page, true once the scene is over. A slow machine may need more than two presses: the word goes again after a while. */
export async function leaveScene(page, over, { timeout = 90000, finger = false } = {}) {
  const press = async () => {
    if (!finger) return page.keyboard.press('Enter');
    const at = await page.evaluate(() => { const e = document.querySelector('#leave'), r = e.getBoundingClientRect(); return e.hidden ? [innerWidth / 2, innerHeight * 0.6] : [r.x + r.width / 2, r.y + r.height / 2]; });
    return page.touchscreen.tap(...at);
  };
  for (const t0 = Date.now(); !(await page.evaluate(over)); ) {
    if (Date.now() - t0 > timeout) throw new Error('timed out: the scene left');
    await press();
    await page.waitForTimeout(600);
  }
}
