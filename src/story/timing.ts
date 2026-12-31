// Waits for scripted sequences (the opening, the chapter-2 sequencer). Every opening wait ends at once when the
// opening is skipped, and reduced motion shortens it. Waits count play time: they hold while the game is paused
// (the pause menu, the rotate notice), so a paused cutscene picks up exactly where it was.
import { OPENING } from '../config/tuning';
import { isPaused, playNow, reduced } from '../game/state';

/** Set to skip the opening: every pending wait resolves and step() throws OPSKIP. */
export const opCtl = { skip: false };
export const OPSKIP = {};

/** Wait ms (frame-checked, so it ends at once on skip). */
export const opWait = (ms: number): Promise<void> =>
  new Promise((r) => {
    const t0 = playNow();
    const chk = (): void => {
      if (opCtl.skip || playNow() - t0 >= (reduced() ? Math.min(ms, OPENING.reducedMotionWait) : ms)) r();
      else requestAnimationFrame(chk);
    };
    chk();
  });

/** Browser tests: chapter 1's old short waits with reduced motion (window.__lw.fastText). Never set for a player. */
export const fastText = { on: false };
/** Wait ms in full, also with reduced motion: time to read, and lights that must be seen. Ends at once on a skip. */
export const opHold = (ms: number): Promise<void> =>
  new Promise((r) => {
    const t0 = playNow(), all = fastText.on && reduced() ? Math.min(ms, OPENING.reducedMotionWait) : ms;
    const chk = (): void => {
      if (opCtl.skip || playNow() - t0 >= all) r();
      else requestAnimationFrame(chk);
    };
    chk();
  });

/** Wait until fn() is true (or the opening is skipped). Not checked while paused. */
export const until = (fn: () => boolean): Promise<void> =>
  new Promise((r) => {
    const chk = (): void => {
      if (opCtl.skip || (!isPaused() && fn())) r();
      else requestAnimationFrame(chk);
    };
    chk();
  });

/** Await a step of the opening; abandon the sequence if it was skipped. */
export async function step(p: Promise<unknown>): Promise<void> {
  await p;
  if (opCtl.skip) throw OPSKIP;
}

/** Wait ms (at most 60 with reduced motion, unless `whole`: lights that must be seen come and go) of time in which the page is seen: a scene stands still behind another app or a call. */
export function seenDelay(ms: number, whole = false): Promise<void> {
  let left = reduced() && !(whole && !fastText.on) ? Math.min(ms, 60) : ms;
  return new Promise((res) => {
    const run = (): void => {
      if (document.hidden) {
        document.addEventListener('visibilitychange', run, { once: true });
        return;
      }
      const t0 = performance.now();
      const stop = (): void => {
        document.removeEventListener('visibilitychange', onHide);
        clearTimeout(timer);
      };
      const onHide = (): void => {
        left = Math.max(0, left - (performance.now() - t0));
        stop();
        run();
      };
      const timer = setTimeout(() => {
        stop();
        res();
      }, left);
      document.addEventListener('visibilitychange', onHide);
    };
    run();
  });
}

/**
 * Wait ms of play time (timer-based, so it also runs in a background tab like core/env's delay): it holds while the
 * game is paused, and with reduced motion it lasts at most 60 ms (the same rule as delay()).
 */
export function pdelay(ms: number, cap = 60): Promise<void> {
  const lim = reduced() ? Math.min(ms, cap) : ms;
  return new Promise((res) => {
    const t0 = playNow();
    const chk = (): void => {
      const left = lim - (playNow() - t0);
      if (left <= 0 && !isPaused()) res();
      else setTimeout(chk, isPaused() ? 100 : Math.max(1, left));
    };
    if (lim <= 0) chk();
    else setTimeout(chk, lim);
  });
}
