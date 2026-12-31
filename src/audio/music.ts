// The music: a soft piano that speaks rarely, out of silence. What is written is in music/phrases.ts, when it is played in
// music/scheduler.ts, the instrument in music/piano.ts. Here they meet the mixer and the game.
import { musicIn, reverbIn } from './mixer';
import { CUES, REWARDS, SAMPLE, type CueName } from './music/phrases';
import { loadPiano, play, type Performance, type Piano } from './music/piano';
import { createScheduler, type MusicScene } from './music/scheduler';
import { parse, perform, type Press, type Score } from './music/score';

export type { MusicScene, CueName };

const scheduler = createScheduler((Date.now() & 0x7fffffff) || 1);
let ctx: BaseAudioContext | null = null;
let piano: Piano | null = null;
let now: Performance | null = null;
let sample: Performance | null = null;
let sampled = -Infinity;
let waiting: Score | null = null;
let linger = false;
let waited = 0;
let repairs = 0;
/** A cue that could not start this many seconds (piano still loading, context asleep) is dropped: it would be out of place. */
const PATIENCE = 2.5;
/** Time for what was playing to make room for a cue. The title grows out of the Earth's chord, so that one lingers. */
const YIELD = 0.6, LINGER = 1.8;
/** At most one slider sample in this many seconds: a held key repeats thirty times a second. */
const SAMPLE_GAP = 1.5;

const awake = (): boolean => ctx !== null && piano !== null && ctx.state === 'running';

/** Load the piano. Call once, with the mixer running (first tap). Without it the game simply has no music. */
export function startMusic(c: BaseAudioContext): void {
  if (ctx) return;
  ctx = c;
  loadPiano(c).then(
    (p) => {
      piano = p;
    },
    () => undefined,
  );
}

function put(notes: Press[], delay: number): Performance | null {
  const dry = musicIn();
  return ctx && piano && dry ? play(ctx, piano, notes, ctx.currentTime + delay, dry, reverbIn()) : null;
}

function begin(notes: Press[], delay: number): void {
  now = put(notes, delay);
}

function beginCue(score: Score): void {
  const busy = scheduler.state.playing !== null;
  if (busy) now?.stop(linger ? LINGER : YIELD);
  sample?.stop(YIELD);
  sample = null;
  // the test fire always waits the same moment: its last step home has to meet Bolt's hop
  begin(scheduler.cue(score), score === CUES.fire || (busy && !linger) ? YIELD * 0.75 : 0.05);
}

/** Every frame, with the frame's real time. While the sound sleeps (mute, hidden page) the music's time stands still. */
export function updateMusic(dt: number, scene: MusicScene): void {
  if (waiting) {
    waited += dt;
    if (awake()) {
      const s = waiting;
      waiting = null;
      beginCue(s);
    } else if (waited > PATIENCE) waiting = null;
  }
  if (!awake()) return;
  const notes = scheduler.update(Math.min(dt, 1), scene);
  if (notes) begin(notes, 0.05);
}

/** Told of every phrase (the debug hooks write them down). */
export const onCueMusic: ((name: CueName, parts?: number) => void)[] = [];
/**
 * A composed phrase for a moment of the story; whatever plays makes room. For 'installed' and 'reward' pass how many parts
 * are in the rocket now (1-4): the reward's motif grows with them. Without it 'installed' counts one up, 'reward' keeps the
 * last number.
 */
export function cueMusic(name: CueName, parts?: number): void {
  for (const f of onCueMusic) f(name, parts);
  if (name === 'installed') repairs = parts ?? repairs + 1;
  if (name === 'reward') repairs = parts ?? repairs;
  const score = name === 'reward' ? REWARDS[Math.min(REWARDS.length, Math.max(1, repairs)) - 1] : CUES[name];
  linger = name === 'title';
  if (awake()) beginCue(score);
  else {
    waiting = score;
    waited = 0;
  }
}

/** Two quiet notes for the music's volume slider; not needed while a phrase can be heard anyway (its last seconds are faint). */
export function sampleMusic(): void {
  if (!awake() || scheduler.state.soundLeft >= 4) return;
  const t = ctx!.currentTime;
  if (t - sampled < SAMPLE_GAP) return;
  sampled = t;
  sample?.stop(0.4);
  sample = put(perform(SAMPLE, Math.random), 0.02);
}

/** A few single notes for something just seen or done, over whatever plays (`'0 A4.40'`, `'0 D3.30 0.4 A3.32'`: notation in music/score.ts). False: no piano, or no sound now. */
export function pianoNotes(text: string): boolean {
  return awake() && put(perform(parse(text), Math.random), 0.02) !== null;
}

/** Fade everything out: for skips and restarts. */
export function hushMusic(fade = 1): void {
  waiting = null;
  now?.stop(fade);
  sample?.stop(fade);
  now = sample = null;
  scheduler.hush();
}
