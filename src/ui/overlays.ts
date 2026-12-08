// Full-screen overlays: the reward message after a repair, the end card, the rotate notice.
// The reward's waits count play time (they hold while the pause menu is open).
import { REWARD_PACE } from '../config/tuning';
import type { GameState } from '../game/state';
import { pdelay as delay } from '../story/timing';
import { D } from './dom';
import { rwState, typeInto } from './text';

export interface Reward {
  lines: string[]; // what Mira says
  speed: number; // ms per character
  title: string; // what happened
  up: string; // what came back (her voice level, Bolt's abilities)
  next: string; // the button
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
  D.reward.hidden = false;
  const box = D.rwLines;
  box.innerHTML = '';
  D.rwTitle.hidden = D.rwUp.hidden = D.rwNext.hidden = true;
  rwState.skip = false;
  rwState.t0 = performance.now();
  await delay(REWARD_PACE.before);
  for (const line of R.lines) {
    const p = document.createElement('p');
    box.appendChild(p);
    await typeInto(p, line, R.speed);
    if (!rwState.skip) await delay(REWARD_PACE.between);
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
  D.end.hidden = false;
  D.againOp.focus();
}

export function showRotate(on: boolean): void {
  D.rotate.hidden = !on;
}
