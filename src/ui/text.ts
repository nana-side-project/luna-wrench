// Mira's voice: text typed out a character at a time with a blip per character.
import { TEXT } from '../config/tuning';
import { RM, delay } from '../core/env';
import { blip } from '../audio/sfx';
import { G, S } from '../game/state';
import { opCtl, opWait } from '../story/timing';
import { D } from './dom';

/** Reward screen skip: a tap or key while its message types shows it all at once. */
export const rwState = { skip: false, t0: 0 };

/** Type text into an element. On the reward screen a skip shows the rest at once. */
export function typeInto(el: HTMLElement, text: string, speed: number): Promise<void> {
  return new Promise((res) => {
    if (RM) {
      el.textContent = text;
      res();
      return;
    }
    let i = 0;
    G.speaking = 1;
    const stepT = (): void => {
      if (i >= text.length || (rwState.skip && S.phase === 'reward')) {
        el.textContent = text;
        G.speaking = 0;
        res();
        return;
      }
      const ch = text[i++];
      el.textContent = text.slice(0, i);
      blip(ch, G.mlv);
      setTimeout(stepT, ch === '…' ? speed * TEXT.ellipsis : '、。'.includes(ch) ? speed * TEXT.pause : speed);
    };
    stepT();
  });
}

/** One subtitle line is on screen (a new miraLine is dropped while busy). */
export const mline = { busy: false };

/** Mira says one line in the subtitle, which lingers and then clears. */
export async function miraLine(text: string, speed?: number): Promise<void> {
  if (mline.busy) return;
  mline.busy = true;
  const el = D.sub;
  await typeInto(el, text, speed || TEXT.speed);
  await delay(TEXT.linger);
  if (el.textContent === text) el.textContent = '';
  mline.busy = false;
}

/** Mira says several lines in order, each waiting for the subtitle to be free. */
export async function miraSay(lines: string[], speed?: number): Promise<void> {
  for (const l of lines) {
    while (mline.busy) await delay(TEXT.busyPoll);
    await miraLine(l, speed);
  }
}

/** An opening line: typed, then held (ms) before resolving. Skipping the opening clears it at once. */
export function say(text: string, speed: number, hold?: number): Promise<void> {
  return new Promise((res) => {
    const el = D.sub;
    el.textContent = '';
    let i = 0;
    G.speaking = 1;
    const stepC = (): void => {
      if (opCtl.skip) {
        G.speaking = 0;
        el.textContent = '';
        res();
        return;
      }
      if (i >= text.length || RM) {
        if (RM) el.textContent = text;
        G.speaking = 0;
        void opWait(hold == null ? TEXT.sayHold : hold).then(res);
        return;
      }
      const ch = text[i++];
      el.textContent = text.slice(0, i);
      blip(ch, G.mlv);
      setTimeout(stepC, ch === '…' ? speed * TEXT.sayEllipsis : '、。'.includes(ch) ? speed * TEXT.sayPause : speed);
    };
    stepC();
  });
}
