// Who is speaking, and how strongly right now: the one signal that lights the rocket's windows, brightens its mark on the
// compass, turns Bolt's head and picks the voice's lane. ui/text.ts wraps every line in speechBegin / speechEnd and
// calls speechTick for each sounding character; main.ts steps it once a frame. Pure: no DOM, no three.js.
import { MIRA_LIGHT as M } from '../config/tuning';

/** mira: the rocket's AI. ship: the rocket's own alarm voice, before she woke. yui: chapter 2 on. */
export type Speaker = 'mira' | 'ship' | 'yui';
/** Where a line is heard from: beside the ship, out on the plain, or at the edge of the radio's reach. */
export type Place = 'near' | 'far' | 'edge';

export const speech = {
  who: null as Speaker | null,
  /** 0..1, the light of Mira's voice; the ship's alarm and Yui leave it at 0 */
  level: 0,
  /** Bolt is far from the rocket now (switches at 25 m, back at 23 m) */
  far: false,
  /** ... near the end of the radio's reach */
  edge: false,
  /** this line begins with a hesitation: one window joins late */
  hesitate: false,
  /** seconds since the line began (stands still while paused) */
  t: 0,
  /** where this line is heard from; it does not change within a line */
  place: 'near' as Place,
  /** counts the lines, so that a view can tell a new one */
  line: 0,
  /** seconds since the last line ended */
  quiet: 99,
};
/** Seconds on the signal's own clock; when a character last sounded; when the last swing up began. */
let clock = 0, tick = -9, rise = -9, up = false;

export function speechBegin(who: Speaker, o: { hesitate?: boolean } = {}): void {
  speech.who = who;
  speech.hesitate = !!o.hesitate;
  speech.t = 0;
  speech.place = speech.edge ? 'edge' : speech.far ? 'far' : 'near';
  speech.line++;
  tick = -9;
  up = false;
}
/** A character sounds. */
export function speechTick(): void {
  tick = clock;
}
export function speechEnd(): void {
  if (!speech.who) return;
  speech.who = null;
  speech.hesitate = false;
  speech.quiet = 0;
}
/** Silence at once: a skipped scene, a new game. */
export function speechReset(): void {
  speechEnd();
  speech.level = 0;
  speech.quiet = 99;
}

/**
 * Once a frame. dist: metres from Bolt to the rocket. edge: he is near the end of the radio's reach. steady: reduced
 * motion, where the light only comes and goes and does not follow the words.
 */
export function updateSpeech(rdt: number, dist: number, paused: boolean, o: { edge?: boolean; steady?: boolean } = {}): void {
  speech.far = dist > (speech.far ? M.nearAgain : M.far);
  speech.edge = !!o.edge;
  if (paused) return;
  clock += rdt;
  speech.t += rdt;
  let want = 0, rate: number = M.fade;
  if (speech.who === 'mira') {
    if (o.steady) want = M.steady;
    else {
      const sounding = clock - rdt - tick < M.tickHold; // a character since the last frame counts, however long that was
      if (!sounding) up = false;
      else if (!up && clock - rise >= M.riseGap) {
        up = true;
        rise = clock;
      }
      want = up ? 1 : M.rest;
    }
    rate = want > speech.level ? M.attack : M.release;
  } else if (!speech.who) speech.quiet += rdt;
  const d = want - speech.level, most = rdt / rate;
  speech.level += Math.max(-most, Math.min(most, d));
}
