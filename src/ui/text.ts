// Subtitles: text typed out a character at a time with a blip per character, under a name tag that says who speaks.
// Typing holds while the game is paused. Every line, whoever says it, is wrapped in story/speech.ts, which lights the
// ship. From chapter 2 on, lines come through ui/mira-voice.ts (speakLine); Yui's lines are warm white.
import { TEXT, TEXT_CH2 } from '../config/tuning';
import { blip, radioClick } from '../audio/sfx';
import { isSilent } from '../audio/voice';
import { G, S, SETTINGS, isPaused, onResume, playNow, reduced } from '../game/state';
import { inLaterChapter } from '../game/chapters';
import { touch } from '../input/controls';
import { greeting, miraTag, unnamed } from '../game/names';
import { speech, speechBegin, speechEnd, speechTick, type Speaker } from '../story/speech';
import { fastText, opCtl, opHold, pdelay } from '../story/timing';
import { D } from './dom';
import { hintWaits, talkPrompt } from './hud';
import { crackleView, voice, type VoiceLine } from './mira-voice';

/** Reward screen skip: a tap or key while its message types shows it all at once. */
export const rwState = { skip: false, t0: 0 };
onResume((ms) => {
  rwState.t0 += ms;
});

/**
 * The part of the subtitle not typed yet takes its room from the start (drawn invisibly by CSS from data-rest), so a line
 * of two rows is broken once and neither the words nor the band behind them move while it types. textContent stays only
 * what has been typed.
 */
function subRest(el: HTMLElement, rest: string): void {
  if (el === D.sub && el.dataset.rest !== rest) el.dataset.rest = rest;
}

/** What a line may bring along: who says it, and whether it begins with a hesitation. */
export interface LineOpts {
  who?: Speaker;
  hesitate?: boolean;
  /** called before each character sounds, with its place in the text (reduced motion: once, with the last one) */
  onChar?: (i: number) => void;
}

/** A line begins in the subtitle: whose it is, where it is heard from, and where on the screen it goes. */
function openSub(who: Speaker, hesitate = false): void {
  const el = D.sub, d = el.dataset;
  el.textContent = '';
  speechBegin(who, { hesitate });
  d.who = who;
  d.range = speech.place;
  if (who === 'mira') d.tag = miraTag();
  else delete d.tag;
  el.classList.toggle('unnamed', who === 'mira' && unnamed());
  el.classList.toggle('late', hesitate);
  D.stage.classList.add('sub-on'); // on a phone hint and prompt now wait until the line has gone (main.css)
  // low on the screen, clear of Bolt, unless the hint or the prompt stands there. Decided once: a line never moves
  const low = hintWaits() || (D.hint.hidden && (D.prompt.hidden || talkPrompt()));
  if (low && talkPrompt()) D.prompt.hidden = true; // hud.ts keeps it so while the line stands
  el.classList.toggle('low', low);
  D.stage.classList.toggle('sub-low', low); // a hint or prompt that comes meanwhile stands above it
  if (who === 'mira') greeting.first = false;
  if (speech.place !== 'near' && who !== 'ship') radioClick();
}
/** The subtitle is empty again. */
function shutSub(): void {
  const el = D.sub;
  el.textContent = '';
  delete el.dataset.who;
  delete el.dataset.tag;
  delete el.dataset.range;
  delete el.dataset.rest;
  D.stage.classList.remove('sub-on', 'sub-low');
  if (S.phase !== 'reward') speechEnd();
}
/** A word that stands there without being typed (the countdown), until clearSub(). */
export function showSub(text: string): void {
  if (!D.sub.dataset.who) openSub('mira');
  D.sub.textContent = text;
  speechTick();
}

/** Type text into an element. On the reward screen a skip shows the rest at once. */
export function typeInto(el: HTMLElement, text: string, speed: number, o: LineOpts = {}): Promise<void> {
  const who = o.who ?? 'mira';
  if (el !== D.sub) speechBegin(who); // the reward screen: her windows light behind it too
  return new Promise((res) => {
    if (reduced()) {
      subRest(el, '');
      el.textContent = text; // whole at once: the speech ends when the line goes
      res();
      return;
    }
    let i = 0;
    G.speaking = 1;
    const gen = mline.gen;
    const stepT = (): void => {
      if (el === D.sub && mline.gen !== gen) {
        res(); // the subtitle was cleared (a skipped cinematic): stop writing into it; another line may be there by now
        return;
      }
      if (i >= text.length || (rwState.skip && S.phase === 'reward')) {
        subRest(el, '');
        el.textContent = text;
        G.speaking = 0;
        speechEnd();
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
      if (!isSilent(ch)) speechTick();
      blip(ch, G.mlv, who, text[i]);
      setTimeout(stepT, ch === '…' ? speed * TEXT.ellipsis : '、。'.includes(ch) ? speed * TEXT.pause : speed);
    };
    stepT();
  });
}

/**
 * One subtitle line is on screen (a new miraLine is dropped while busy); lastEnd: playNow() when one last ended;
 * gen: bumped by clearSub() so a line still typing stops writing. wait: a movie from the menu is on, and what the game
 * was saying goes on after it. scene: bumped by dropLines().
 */
export const mline = { busy: false, lastEnd: -1e9, gen: 0, wait: false, scene: 0 };

/** Clear the subtitle at once (a skipped cinematic). */
export function clearSub(): void {
  mline.gen++;
  if (mline.busy) mline.lastEnd = playNow();
  mline.busy = false; // the next line need not wait until the old one would have gone
  G.speaking = 0;
  shutSub();
}

/** A new scene begins: the line on screen goes, and what miraSay() still had to say is never said. */
export function dropLines(): void {
  mline.scene++;
  clearSub();
}

/** How long typing a line takes at `speed` ms per character (the same pauses as typeInto). */
export function typingMs(text: string, speed: number): number {
  let ms = 0;
  for (const ch of text) ms += ch === '…' ? speed * TEXT.ellipsis : '、。'.includes(ch) ? speed * TEXT.pause : speed;
  return ms;
}

/**
 * How long a finished line stays on screen. With reduced motion the line appears whole at once; it then stays as long
 * as the typed line would have been on screen (typing time + TEXT.linger), so it can still be read. Only the browser
 * tests ask for the prototype's short cap in chapter 1 (__lw.fastText).
 */
export function lingerMs(text: string, speed: number, linger: number = TEXT.linger): number {
  if (!reduced()) return linger;
  if (fastText.on && !SETTINGS.reducedMotion && !inLaterChapter()) return Math.min(linger, TEXT_CH2.ch1ReducedCap);
  return linger + typingMs(text, speed);
}

/**
 * A line that would need three rows on this screen, cut at the 「。」 nearest its middle; else the line itself. Measured
 * in the subtitle's own box before anything of it shows.
 */
function inTwoRows(text: string): string[] {
  const el = D.sub;
  if (!touch.mode || !text.slice(0, -1).includes('。')) return [text];
  subRest(el, text);
  el.textContent = '\u200b'; // the tag and the rest are drawn only for a line that is not empty
  const cs = getComputedStyle(el), tag = parseFloat(getComputedStyle(el, '::before').height) || 0;
  const rows = Math.round((el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - tag) / parseFloat(cs.lineHeight));
  el.textContent = '';
  if (rows <= 2) return [text];
  let cut = -1;
  for (let i = 0; i < text.length - 1; i++) if (text[i] === '。' && (cut < 0 || Math.abs(i + 1 - text.length / 2) < Math.abs(cut - text.length / 2))) cut = i + 1;
  return [text.slice(0, cut), text.slice(cut)];
}

/** One line in the subtitle, which lingers and then clears. */
export async function miraLine(text: string, speed?: number, o: LineOpts = {}): Promise<void> {
  if (mline.busy) return;
  mline.busy = true;
  const el = D.sub, spd = speed || TEXT.speed, who = o.who ?? 'mira';
  openSub(who, o.hesitate);
  const parts = inTwoRows(text), gen = mline.gen, place = speech.place;
  for (const [i, part] of parts.entries()) {
    if (i) {
      el.textContent = '';
      speechBegin(who);
      speech.place = place; // one line, one place
    }
    await typeInto(el, part, spd, o);
    const last = i === parts.length - 1, ms = lingerMs(part, spd, last ? TEXT.linger : TEXT.half);
    await pdelay(ms, ms);
    if (mline.gen !== gen) return; // cleared meanwhile (a skipped cinematic): another line may already stand there
    if (last && el.textContent === part) shutSub();
  }
  mline.busy = false;
  mline.lastEnd = playNow();
}

/** Mira says several lines in order, each waiting for the subtitle to be free. A line cut short by a movie from the menu is said again after it. */
export async function miraSay(lines: string[], speed?: number): Promise<void> {
  const scene = mline.scene;
  for (const l of lines) {
    for (let gen = -1; gen !== mline.gen; ) {
      while (mline.scene === scene && (mline.busy || mline.wait)) await pdelay(TEXT.busyPoll);
      if (mline.scene !== scene) return;
      gen = mline.gen;
      await miraLine(l, speed);
    }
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
  await miraLine(line.text, line.speed || (yui ? TEXT_CH2.yui : TEXT_CH2.mira), { who: line.who, hesitate: line.hesitate });
  D.sub.classList.remove('ch2-yui');
}

/** An opening line: typed, then held (ms) before resolving; it stays until the next one. Skipping the opening clears it at once. */
export function say(text: string, speed: number, hold: number = TEXT.sayHold, o: LineOpts = {}): Promise<void> {
  const who = o.who ?? 'mira';
  return new Promise((res) => {
    const el = D.sub;
    openSub(who, o.hesitate);
    let i = 0;
    G.speaking = 1;
    const stepC = (): void => {
      if (opCtl.skip) {
        G.speaking = 0;
        shutSub();
        res();
        return;
      }
      const rm = reduced();
      if (i >= text.length || rm) {
        subRest(el, '');
        if (rm) {
          el.textContent = text;
          o.onChar?.(text.length - 1);
        } else speechEnd();
        G.speaking = 0;
        // whole at once (reduced motion): it stays as long as it would have taken to type, and its hold
        void opHold(rm ? hold + typingMs(text, speed) : hold).then(() => {
          if (rm) speechEnd();
          res();
        });
        return;
      }
      if (isPaused()) {
        setTimeout(stepC, 100);
        return;
      }
      o.onChar?.(i);
      const ch = text[i++];
      el.textContent = text.slice(0, i);
      subRest(el, text.slice(i));
      if (!isSilent(ch)) speechTick();
      blip(ch, G.mlv, who, text[i]);
      setTimeout(stepC, ch === '…' ? speed * TEXT.sayEllipsis : '、。'.includes(ch) ? speed * TEXT.sayPause : speed);
    };
    stepC();
  });
}
