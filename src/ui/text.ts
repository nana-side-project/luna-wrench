// Subtitles: text typed out a character at a time with a blip per character, under a name tag that says who speaks.
// Typing holds while the game is paused. Every line, whoever says it, is wrapped in story/speech.ts, which lights the
// ship. From chapter 2 on, lines come through ui/mira-voice.ts (speakLine); Yui's lines are warm white.
import { CONTROL, TEXT, TEXT_CH2 } from '../config/tuning';
import { blip, monotone, radioClick } from '../audio/sfx';
import { isSilent } from '../audio/voice';
import { G, S, SETTINGS, isPaused, onResume, playNow, reduced } from '../game/state';
import { inLaterChapter } from '../game/chapters';
import { touch } from '../input/controls';
import { greeting, miraTag, unnamed } from '../game/names';
import { speech, speechBegin, speechEnd, speechTick, type Speaker } from '../story/speech';
import { fastText, opCtl, opHold, pdelay } from '../story/timing';
import { D } from './dom';
import { talkPrompt } from './hud';
import { LineQueue, beatMs, readMs, type LinePlace, type Waiting } from './line-queue';
import { crackleView, voice, type VoiceLine } from './mira-voice';
import { keepWord, stillToSay } from './words';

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
export interface LineOpts extends LinePlace {
  /** the scene sets the pace: it stays as long as its scenes are cut for, not as long as a line in play */
  beat?: boolean;
  who?: Speaker;
  hesitate?: boolean;
  /** it is said as a machine says it (CONTROL): in these blocks, which together are the text, one on every beat, on one note */
  blocks?: readonly string[];
  /** called before each character (or block) sounds, with its place in the text (reduced motion: once, with the last one) */
  onChar?: (i: number) => void;
  /** it goes with a picture that moves by the clock: on a device that draws slowly it writes several letters at once and never falls behind (opening lines) */
  steady?: boolean;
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
  D.stage.classList.add('sub-on'); // on a phone the hint now waits until the line has gone (main.css)
  el.classList.add('low'); // low on the screen, clear of Bolt: hints and what he can do stand above him
  if (talkPrompt()) D.prompt.hidden = true; // hud.ts keeps it so while the line stands
  if (who === 'mira') greeting.first = false;
  if (speech.place !== 'near' && who !== 'ship') radioClick();
}
/** The subtitle is empty again. */
function shutSub(more = false): void {
  const el = D.sub;
  el.textContent = '';
  delete el.dataset.who;
  delete el.dataset.tag;
  delete el.dataset.range;
  delete el.dataset.rest;
  if (!more) D.stage.classList.remove('sub-on');
  if (S.phase !== 'reward') speechEnd();
}
/** What appears next at place `i` of a line: a letter, or the block that begins there. */
function piece(text: string, i: number, blocks?: readonly string[]): string {
  let at = 0;
  for (const b of blocks ?? []) {
    if (at === i) return b;
    at += b.length;
  }
  return blocks ? text.slice(i) : text[i]!;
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
      const ch = piece(text, i, o.blocks);
      i += ch.length;
      el.textContent = voice.crackle > 0 ? crackleView(text, i, voice.crackle, Math.random) : text.slice(0, i);
      subRest(el, text.slice(i));
      if (o.blocks) {
        speechTick();
        monotone(ch);
        setTimeout(stepT, CONTROL.beat);
        return;
      }
      if (!isSilent(ch)) speechTick();
      blip(ch, G.mlv, who, text[i]);
      setTimeout(stepT, ch === '…' ? speed * TEXT.ellipsis : '、。'.includes(ch) ? speed * TEXT.pause : speed);
    };
    stepT();
  });
}

/**
 * busy: a subtitle line is on screen, or the next of several is about to come; lastEnd: playNow() when one last ended;
 * gen: bumped when the subtitle is cleared or another line cuts in, so a line still typing stops writing. wait: a movie
 * from the menu is on, and what the game was saying goes on after it. scene: bumped by dropLines().
 */
export const mline = { busy: false, lastEnd: -1e9, gen: 0, wait: false, scene: 0 };

/**
 * The line being said. mine: the subtitle is busy with the lines that wait below; text: the one she is saying; wholeAt:
 * playNow() when it stood there whole (0: not yet); stop: ends it before its time.
 */
const cur = { mine: false, text: '', wholeAt: 0, stop: null as (() => void) | null };
const waiting = new LineQueue<LineOpts>();

/** Clear the subtitle at once (a skipped cinematic). */
export function clearSub(): void {
  mline.gen++;
  if (mline.busy) mline.lastEnd = playNow();
  mline.busy = false; // the next line need not wait until the old one would have gone
  G.speaking = 0;
  shutSub();
  cur.stop?.();
}

/** A new scene begins: the line on screen goes, and what she still had to say is never said. */
export function dropLines(): void {
  mline.scene++;
  waiting.clear();
  clearSub();
}

/** How long typing a line takes at `speed` ms per character (the same pauses as typeInto). */
export function typingMs(text: string, speed: number, blocks?: readonly string[]): number {
  if (blocks) return blocks.length * CONTROL.beat;
  let ms = 0;
  for (const ch of text) ms += ch === '…' ? speed * TEXT.ellipsis : '、。'.includes(ch) ? speed * TEXT.pause : speed;
  return ms;
}

/**
 * How long a finished line stays on screen, by the rules in line-queue.ts; `linger` is the least. With reduced motion the
 * line appears whole at once; it then stays as long as the typed line would have been on screen, so it can still be
 * read. Only the browser tests ask for the prototype's short cap in chapter 1 (__lw.fastText).
 */
function lingerMs(text: string, speed: number, beat = false, linger: number = beat ? TEXT.beat : TEXT.linger, blocks?: readonly string[]): number {
  const typing = typingMs(text, speed, blocks), all = (beat ? beatMs : readMs)(text.length), stay = blocks && beat ? CONTROL.beat - TEXT.gap : Math.max(linger, all - typing); // in a scene a machine's next line comes on the next beat
  if (!reduced()) return stay;
  if (fastText.on && !SETTINGS.reducedMotion && !inLaterChapter()) return Math.min(stay, TEXT_CH2.ch1ReducedCap);
  return stay + typing;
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

/** One line in the subtitle now: typed, read, gone. False when it was cleared before it had gone by itself. */
async function sayOne(text: string, speed: number, o: LineOpts): Promise<boolean> {
  mline.busy = true;
  cur.wholeAt = 0;
  const el = D.sub, who = o.who ?? 'mira';
  openSub(who, o.hesitate);
  const parts = o.blocks ? [text] : inTwoRows(text), gen = mline.gen, place = speech.place;
  const stopped = new Promise<void>((res) => (cur.stop = res));
  const body = async (): Promise<void> => {
    for (const [i, part] of parts.entries()) {
      if (i) {
        el.textContent = '';
        speechBegin(who);
        speech.place = place; // one line, one place
      }
      await typeInto(el, part, speed, o);
      if (mline.gen !== gen) return;
      const last = i === parts.length - 1;
      if (last) {
        cur.wholeAt = playNow();
        if (who === 'mira' && !mline.wait) keepWord(text); // a movie watched again brings no new words
      }
      const ms = lingerMs(part, speed, o.beat, last || !o.beat ? undefined : TEXT.half, o.blocks);
      await pdelay(ms, ms);
      if (mline.gen !== gen) return;
    }
  };
  await Promise.race([body(), stopped]);
  if (mline.gen !== gen) return false; // cleared meanwhile (a skipped cinematic): another line may already stand there
  mline.gen++; // whatever of it still runs (its reading time was ended by a press) stops
  cur.stop = null;
  shutSub(cur.mine && waiting.length > 0 && !mline.wait);
  mline.busy = false;
  mline.lastEnd = playNow();
  return true;
}

/** What a line belongs to: once a part is matched, found or heard, what was said about looking for it is over. */
const moment = (): string => [S.p, S.gather, S.matched, S.found, S.heard, S.done].join();

const loop = { on: false };
/** Says what waits, line after line. */
async function runLines(): Promise<void> {
  if (loop.on) return;
  loop.on = true;
  while (waiting.length) {
    if (mline.wait || (mline.busy && !cur.mine)) {
      cur.mine = false;
      await pdelay(TEXT.busyPoll); // a movie, or a line of ui/mira-voice.ts, has the subtitle
      continue;
    }
    const w = waiting.take(playNow(), mline.scene, moment());
    if (!w) break;
    cur.mine = true;
    cur.text = w.text;
    const said = await sayOne(w.text, w.speed || TEXT.speed, w.o);
    cur.text = '';
    const heard = said || (cur.wholeAt > 0 && playNow() - cur.wholeAt >= TEXT.heard);
    // cut short by a movie or a reaction: it is said again after it, unless it was an answer to the moment itself
    if (heard || w.o.brief || w.scene !== mline.scene) w.done();
    else waiting.putBack(w);
    if (!waiting.length || mline.wait) continue;
    mline.busy = true; // more is coming
    if (said) await pdelay(TEXT.gap);
  }
  if (cur.mine) {
    cur.mine = mline.busy = false;
    D.stage.classList.remove('sub-on');
  }
  loop.on = false;
}

function ask(lines: string[], speed: number | undefined, o: LineOpts): Promise<void> {
  const all: Promise<void>[] = [], fresh: Waiting<LineOpts>[] = [];
  for (const text of lines) {
    if (text === cur.text) continue; // she is saying it
    const w: Waiting<LineOpts> = { text, speed, o, scene: mline.scene, moment: moment(), t: playNow(), n: 0, done: () => {} };
    all.push(new Promise((res) => (w.done = res)));
    fresh.push(w);
  }
  if (waiting.add(fresh) && o.now && cur.text) clearSub();
  void runLines();
  return Promise.all(all).then(() => {});
}

/**
 * One line of hers. It waits for the one on the screen (`now`: that one gives way, and comes back if nobody can have
 * read it) and is never lost, unless its moment passes first. Resolves when it has gone.
 */
export const miraLine = (text: string, speed?: number, o: LineOpts = {}): Promise<void> => ask([text], speed, o);
/** Several lines of hers in order, as miraLine(). */
export const miraSay = (lines: string[], speed?: number, o: LineOpts = {}): Promise<void> => ask(lines, speed, o);

/** A game that goes on: of these lines, those she had not said yet when it was left (「ミラのことば」 knows). */
export function sayRest(lines: string[], speed?: number): void {
  const rest = stillToSay(lines);
  if (rest.length) void miraSay(rest, speed);
}

/** She may answer something now without cutting short a line that nobody has read yet. */
export const mayAnswer = (): boolean => !mline.busy || (!!cur.text && cur.wholeAt > 0 && playNow() - cur.wholeAt >= TEXT.heard);

/** Bolt asks for her while a line stands: once it can have been read it goes. True when nothing else waits to be said. */
export function goOn(): boolean {
  if (!mline.busy) return true;
  if (!cur.text || !cur.wholeAt || playNow() - cur.wholeAt < TEXT.press) return false;
  cur.text = '';
  cur.stop?.();
  return !waiting.length;
}

/**
 * Chapter 2 on: say one queued line (ui/mira-voice.ts calls this). Mira types at 60 ms a character, Yui at 75 ms in
 * warm white with a thin amber underline. Waits for any line already on screen.
 */
export async function speakLine(line: VoiceLine): Promise<void> {
  while (mline.busy) await pdelay(TEXT.busyPoll);
  const yui = line.who === 'yui';
  D.sub.classList.toggle('ch2-yui', yui);
  await sayOne(line.text, line.speed || (yui ? TEXT_CH2.yui : TEXT_CH2.mira), { who: line.who, hesitate: line.hesitate, beat: line.prio === 'story' });
  D.sub.classList.remove('ch2-yui');
}

/** An opening line: typed, then held (ms) before resolving; it stays until the next one. Skipping the opening clears it at once. */
export function say(text: string, speed: number, hold: number = TEXT.sayHold, o: LineOpts = {}): Promise<void> {
  const who = o.who ?? 'mira';
  return new Promise((res) => {
    const el = D.sub;
    openSub(who, o.hesitate);
    let i = 0, due = playNow();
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
        if (who === 'mira') keepWord(text);
        // whole at once (reduced motion): it stays as long as it would have taken to type, and its hold
        void opHold(rm ? hold + typingMs(text, speed, o.blocks) : hold).then(() => {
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
      const ch = piece(text, i, o.blocks);
      i += ch.length;
      el.textContent = text.slice(0, i);
      subRest(el, text.slice(i));
      if (o.blocks || !isSilent(ch)) speechTick();
      const wait = o.blocks ? CONTROL.beat : ch === '…' ? speed * TEXT.sayEllipsis : '、。'.includes(ch) ? speed * TEXT.sayPause : speed;
      due += wait;
      if (o.steady && playNow() >= due) return stepC(); // late: the next letter is due already
      if (o.blocks) monotone(ch);
      else blip(ch, G.mlv, who, text[i]);
      setTimeout(stepC, o.steady ? due - playNow() : wait);
    };
    stepC();
  });
}
