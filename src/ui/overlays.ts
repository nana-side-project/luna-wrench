// Full-screen overlays: the reward message after a repair, the end card, the rotate notice.
// The reward's waits count play time (they hold while the pause menu is open).
import { REWARD_PACE } from '../config/tuning';
import type { GameState } from '../game/state';
import { pdelay as delay } from '../story/timing';
import { speechEnd } from '../story/speech';
import { D } from './dom';
import { memoryButtons, menuHooks } from './menu';
import { rwState, typeInto } from './text';
import { keepWord } from './words';

export interface Reward {
  lines: string[]; // what Mira says
  speed: number; // ms per character
  title: string; // what happened
  up: string; // what came back (her voice level, Bolt's abilities)
  next: string; // the button
  tag?: string; // who speaks (default MIRA)
  tagAfter?: number; // from the end of this line on (1 = the first) the tag reads MIRA
  view?: () => () => void; // a picture to be seen behind her lines; what it returns puts it away, once the screen is dark again
}

/** A skip is accepted while the message is still typing, but not in its first moment. */
export const rwSkipOK = (): boolean => D.rwNext.hidden && performance.now() - rwState.t0 > REWARD_PACE.skipGuardMs;

export function initOverlays(): void {
  D.reward.addEventListener('pointerdown', () => {
    if (rwSkipOK()) rwState.skip = true;
  });
}

/** Show the reward screen and type Mira's lines; the continue button appears at the end. */
export async function showReward(R: Reward): Promise<void> {
  const away = R.view?.();
  D.reward.classList.toggle('open', !!away);
  D.reward.hidden = false;
  const box = D.rwLines;
  box.innerHTML = '';
  D.rwTag.textContent = R.tag ?? 'MIRA';
  D.rwTitle.hidden = D.rwUp.hidden = D.rwNext.hidden = true;
  rwState.skip = false;
  rwState.t0 = performance.now();
  await delay(REWARD_PACE.before);
  for (const [i, line] of R.lines.entries()) {
    const p = document.createElement('p');
    box.appendChild(p);
    await typeInto(p, line, R.speed);
    keepWord(line);
    if (i + 1 === R.tagAfter) D.rwTag.textContent = 'MIRA';
    if (!rwState.skip) await delay(REWARD_PACE.between);
  }
  speechEnd();
  if (away) {
    D.reward.classList.remove('open');
    setTimeout(away, REWARD_PACE.dark);
  }
  D.rwTitle.textContent = R.title;
  D.rwTitle.hidden = false;
  D.rwUp.textContent = R.up;
  D.rwUp.hidden = false;
  D.rwNext.textContent = R.next;
  D.rwNext.hidden = false;
  D.rwNext.focus();
}

/** m:ss */
export const fmt = (x: number): string => {
  const s = Math.round(x);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** The end card with the time each puzzle took and how many hints Mira gave. */
export function showEnd(S: GameState): void {
  S.times.forEach((t, i) => {
    if (D.stT[i]) D.stT[i].textContent = fmt(t);
  });
  D.stHints.textContent = S.hints + '回';
  const label = D.endMem.firstElementChild!, movies = memoryButtons('ch2-mbtn');
  for (const b of movies) b.addEventListener('click', () => menuHooks.recall(b.dataset.memory!));
  D.endMem.replaceChildren(label, ...movies);
  D.endMem.hidden = !movies.length;
  D.end.hidden = false;
  D.againOp.focus();
}

export function showRotate(on: boolean): void {
  D.rotate.hidden = !on;
}
