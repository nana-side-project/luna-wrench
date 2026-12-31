// MiraVoice (chapter2.md 3.6, 9 #7): one queue for everything Mira (and Yui in flashbacks) says from chapter 2 on.
// - Priorities: story > wrong-attempt reply > hint (ask/automatic) > Mira's eye (gaze) > ambient.
// - Story lines are never throttled: they go next, right after the current line.
// - The same kind of wrong-attempt reply is said at most once per 8 s (a repeat inside that is dropped).
// - Gaze and ambient lines wait until 12 s after any line; a gaze line queued for more than 10 s is dropped
//   (no stale reactions), an ambient one after 30 s.
// - crackle 0..1 (CommsNet near the comms edge) mixes noise into the subtitle while it types; the text is unchanged.
// The queue itself has no DOM: the game wires `voiceOut.speak` to ui/text.ts (miraLine/typeInto tempo: Mira 60 ms
// a character, Yui 75 ms). Chapter 1 keeps calling miraLine/miraSay directly; the queue waits while those speak.
import { MIRA_VOICE } from '../config/tuning';
import type { Speaker } from '../story/speech';

export type VoicePrio = 'story' | 'wrong' | 'hint' | 'gaze' | 'ambient';
const RANK: Record<VoicePrio, number> = { story: 0, wrong: 1, hint: 2, gaze: 3, ambient: 4 };

export interface VoiceLine {
  text: string;
  prio: VoicePrio;
  /** wrong-attempt replies: the kind (e.g. 'relay-blocked'); the same kind waits 8 s */
  kind?: string;
  who?: Speaker;
  /** it begins with a hesitation: one window, and the tag's mark, join late */
  hesitate?: boolean;
  /** ms per character (default: Mira 60, Yui 75) */
  speed?: number;
  /** asked when its turn comes: false = the moment it was meant for is over, and it is not said */
  fits?: () => boolean;
}
interface Item extends VoiceLine {
  t: number;
  seq: number;
  done: () => void;
}

/** crackle: subtitle noise 0..1 (set by CommsNet); busy: a queued line is being said. */
export const voice = { crackle: 0, busy: false, lastEnd: -1e9 };

/** Wiring (the game sets these; the defaults let the queue run headless in tests). */
export const voiceOut = {
  /** say one line; resolves when it has been typed and has lingered */
  speak: (line: VoiceLine): Promise<void> => {
    void line;
    return Promise.resolve();
  },
  /** seconds on a clock that stands still while the game is paused */
  now: (): number => performance.now() / 1000,
  /** a subtitle line not from this queue is on screen (chapter 1's miraLine) */
  externalBusy: (): boolean => false,
  /** when such a line last ended (seconds, same clock) */
  externalEnd: (): number => -1e9,
};

const queue: Item[] = [];
const lastWrong = new Map<string, number>();
let seq = 0;

const lastAnyEnd = (): number => Math.max(voice.lastEnd, voiceOut.externalEnd());

/** Queue a line. Resolves when it has been said, or at once if it was dropped. */
export function sayLine(line: VoiceLine): Promise<void> {
  const now = voiceOut.now();
  if (line.prio === 'wrong' && line.kind) {
    const last = lastWrong.get(line.kind);
    if ((last != null && now - last < MIRA_VOICE.wrongGap) || queue.some((q) => q.prio === 'wrong' && q.kind === line.kind)) return Promise.resolve();
  }
  return new Promise<void>((res) => {
    queue.push({ ...line, t: now, seq: seq++, done: res });
    pump();
  });
}

/** Several story lines in order. */
export async function sayStory(lines: string[], who: Speaker = 'mira', speed?: number): Promise<void> {
  for (const text of lines) await sayLine({ text, prio: 'story', who, speed });
}

function pick(now: number): number {
  let best = -1;
  for (let i = 0; i < queue.length; i++) {
    const q = queue[i];
    if ((q.prio === 'gaze' || q.prio === 'ambient') && now - lastAnyEnd() < MIRA_VOICE.quietGap) continue;
    if (best < 0 || RANK[q.prio] < RANK[queue[best].prio] || (RANK[q.prio] === RANK[queue[best].prio] && q.seq < queue[best].seq)) best = i;
  }
  return best;
}

function dropStale(now: number): void {
  for (let i = queue.length - 1; i >= 0; i--) {
    const q = queue[i], age = now - q.t;
    if ((q.prio === 'gaze' && age > MIRA_VOICE.staleGaze) || (q.prio === 'ambient' && age > MIRA_VOICE.staleAmbient)) {
      queue.splice(i, 1);
      q.done();
    }
  }
}

function pump(): void {
  if (voice.busy || voiceOut.externalBusy()) return;
  const now = voiceOut.now();
  dropStale(now);
  const i = pick(now);
  if (i < 0) return;
  const it = queue.splice(i, 1)[0];
  if (it.fits && !it.fits()) {
    it.done();
    pump();
    return;
  }
  if (it.prio === 'wrong' && it.kind) {
    const last = lastWrong.get(it.kind);
    if (last != null && now - last < MIRA_VOICE.wrongGap) {
      it.done();
      pump();
      return;
    }
    lastWrong.set(it.kind, now);
  }
  voice.busy = true;
  voiceOut.speak(it).then(
    () => finish(it),
    () => finish(it),
  );
}
function finish(it: Item): void {
  voice.busy = false;
  voice.lastEnd = voiceOut.now();
  it.done();
  pump();
}

/** Per frame: drop stale lines and start the next one when the subtitle is free. */
export function tickVoice(): void {
  if (queue.length) pump();
}

/** Lines are waiting or being said. */
export const voicePending = (): boolean => voice.busy || queue.length > 0;

/** Drop queued lines (all, or only those at or below a priority), e.g. when a cinematic is skipped. */
export function clearVoice(below?: VoicePrio): void {
  for (let i = queue.length - 1; i >= 0; i--) {
    if (below && RANK[queue[i].prio] < RANK[below]) continue;
    const q = queue.splice(i, 1)[0];
    q.done();
  }
}

/** Forget the queue and the timers (a new game; tests). */
export function resetVoice(): void {
  clearVoice();
  lastWrong.clear();
  Object.assign(voice, { crackle: 0, busy: false, lastEnd: -1e9 });
}

/**
 * The subtitle as shown while typing `shown` characters of `text` with noise mixed in: at crackle c, a share of the
 * typed characters flashes as a noise glyph for one step. `r` is a random 0..1 source. The final text is never noisy.
 */
export function crackleView(text: string, shown: number, c: number, r: () => number): string {
  const s = text.slice(0, shown);
  if (c <= 0 || shown >= text.length || !s.length) return s;
  if (r() > c * MIRA_VOICE.crackleGlyphs * 3) return s;
  const i = Math.floor(r() * s.length), g = '▒ザ░ッ'[Math.floor(r() * 4)];
  return s.slice(0, i) + g + s.slice(i + 1);
}
