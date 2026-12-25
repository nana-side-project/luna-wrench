// Mira's voice: text typed out a character at a time with a blip per character. Typing holds while the game is
// paused. From chapter 2 on, lines come through ui/mira-voice.ts (speakLine); Yui's lines are warm white.
import { TEXT, TEXT_CH2 } from '../config/tuning';
import { blip } from '../audio/sfx';
import type { VoiceName } from '../audio/voice';
import { G, S, SETTINGS, isPaused, onResume, playNow, reduced } from '../game/state';
import { inLaterChapter } from '../game/chapters';
import { touch } from '../input/controls';
import { opCtl, opWait, pdelay } from '../story/timing';
import { D } from './dom';
import { crackleView, voice, type VoiceLine } from './mira-voice';

/** Reward screen skip: a tap or key while its message types shows it all at once. */
export const rwState = { skip: false, t0: 0 };
onResume((ms) => {
  rwState.t0 += ms;
});

/**
 * Touch screens: the part of the subtitle not typed yet takes its room from the start (drawn invisibly by CSS from
 * data-rest), so a line of two rows is broken once and the words never jump while it types. textContent stays only
 * what has been typed.
 */
function subRest(el: HTMLElement, rest: string): void {
  if (el === D.sub && (touch.mode || el.dataset.rest)) el.dataset.rest = touch.mode ? rest : '';
}

/** Type text into an element. On the reward screen a skip shows the rest at once. */
export function typeInto(el: HTMLElement, text: string, speed: number, who: VoiceName = 'mira'): Promise<void> {
  return new Promise((res) => {
    if (reduced()) {
      subRest(el, '');
      el.textContent = text;
      res();
      return;
    }
    let i = 0;
    G.speaking = 1;
    const gen = mline.gen;
    const stepT = (): void => {
      if (el === D.sub && mline.gen !== gen) {
        G.speaking = 0; // the subtitle was cleared (a skipped cinematic): stop writing into it
        res();
        return;
      }
      if (i >= text.length || (rwState.skip && S.phase === 'reward')) {
        subRest(el, '');
        el.textContent = text;
        G.speaking = 0;
        res();
        return;
      }
      if (isPaused()) {
        setTimeout(stepT, 100);
        return;
      }
      const ch = text[i++];
      el.textContent = voice.crackle > 0 ? crackleView(text, i, voice.crackle, Math.random) : text.slice(0, i);
      subRest(el, text.slice(i));
      blip(ch, G.mlv, who, text[i]);
      setTimeout(stepT, ch === '…' ? speed * TEXT.ellipsis : '、。'.includes(ch) ? speed * TEXT.pause : speed);
    };
    stepT();
  });
}

/**
 * One subtitle line is on screen (a new miraLine is dropped while busy); lastEnd: playNow() when one last ended;
 * gen: bumped by clearSub() so a line still typing stops writing.
 */
export const mline = { busy: false, lastEnd: -1e9, gen: 0 };

/** Clear the subtitle at once (a skipped cinematic). */
export function clearSub(): void {
  mline.gen++;
  D.sub.textContent = '';
}

/** How long typing a line takes at `speed` ms per character (the same pauses as typeInto). */
export function typingMs(text: string, speed: number): number {
  let ms = 0;
  for (const ch of text) ms += ch === '…' ? speed * TEXT.ellipsis : '、。'.includes(ch) ? speed * TEXT.pause : speed;
  return ms;
}

/**
 * How long a finished line stays on screen. With reduced motion the line appears whole at once; it then stays as long
 * as the typed line would have been on screen (typing time + TEXT.linger), so it can still be read. That applies
 * from chapter 2 on and whenever the menu's 動きを減らす is on. Chapter 1 with only the OS setting keeps the
 * prototype's rule (the linger is a delay(), so at most 60 ms).
 */
export function lingerMs(text: string, speed: number): number {
  if (!reduced()) return TEXT.linger;
  if (!SETTINGS.reducedMotion && !inLaterChapter()) return Math.min(TEXT.linger, TEXT_CH2.ch1ReducedCap);
  return TEXT.linger + typingMs(text, speed);
}

/** Mira says one line in the subtitle, which lingers and then clears. */
export async function miraLine(text: string, speed?: number, who?: VoiceName): Promise<void> {
  if (mline.busy) return;
  mline.busy = true;
  const el = D.sub;
  const spd = speed || TEXT.speed;
  await typeInto(el, text, spd, who);
  const ms = lingerMs(text, spd);
  await pdelay(ms, ms);
  if (el.textContent === text) el.textContent = '';
  mline.busy = false;
  mline.lastEnd = playNow();
}

/** Mira says several lines in order, each waiting for the subtitle to be free. */
export async function miraSay(lines: string[], speed?: number): Promise<void> {
  for (const l of lines) {
    while (mline.busy) await pdelay(TEXT.busyPoll);
    await miraLine(l, speed);
  }
}

/**
 * Chapter 2 on: say one queued line (ui/mira-voice.ts calls this). Mira types at 60 ms a character, Yui at 75 ms in
 * warm white with a thin amber underline. Waits for any line already on screen.
 */
export async function speakLine(line: VoiceLine): Promise<void> {
  while (mline.busy) await pdelay(TEXT.busyPoll);
  const yui = line.who === 'yui';
  D.sub.classList.toggle('ch2-yui', yui);
  await miraLine(line.text, line.speed || (yui ? TEXT_CH2.yui : TEXT_CH2.mira), yui ? 'yui' : 'mira');
  D.sub.classList.remove('ch2-yui');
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
      const rm = reduced();
      if (i >= text.length || rm) {
        subRest(el, '');
        if (rm) el.textContent = text;
        G.speaking = 0;
        void opWait(hold == null ? TEXT.sayHold : hold).then(res);
        return;
      }
      if (isPaused()) {
        setTimeout(stepC, 100);
        return;
      }
      const ch = text[i++];
      el.textContent = text.slice(0, i);
      subRest(el, text.slice(i));
      blip(ch, G.mlv, 'mira', text[i]);
      setTimeout(stepC, ch === '…' ? speed * TEXT.sayEllipsis : '、。'.includes(ch) ? speed * TEXT.sayPause : speed);
    };
    stepC();
  });
}
