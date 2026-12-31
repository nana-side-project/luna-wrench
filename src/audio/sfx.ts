// The game's sounds by name: cue('found'), blip() for the voices, and the few that last (the opening's rumble,
// the test fire). The instruments are in synth.ts and voice.ts; here is what each moment plays, how loud, and into which
// input of mixer.ts. Owns the AudioContext and the mute choice (localStorage 'lw-muted').
import { CONTROL } from '../config/tuning';
import { mulberry32 } from '../core/math';
import { cueIn, reverbIn, setMixerMuted, startMixer, voiceIn, worldIn } from './mixer';
import { speech } from '../story/speech';
import { DARK_CUES } from './cues/dark';
import { SHIP_CUES } from './cues/ship';
import { SOUTH_CUES } from './cues/south';
import { YUI_CUES } from './cues/yui';
import { sayAgain, unsaid } from './repeat';
import { SCALE, SR, bedLoop, bell, blank, drop, dustPuff, finish, glide, gourd, mode, murmur, note, puff, snap, wood, type Rnd } from './synth';
import { VOICES, beatsOf, bendOf, endingAt, isSilent, newProsody, nextDegree, renderCrackle, renderRadioClick, renderSyllable, syllableOf, type Onset, type Prosody, type VoiceName, type Vowel } from './voice';

/** Audio context and the player's mute choice. */
export const audio = { ctx: null as AudioContext | null, muted: false };
const MUTE_KEY = 'lw-muted';
try {
  audio.muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  /* storage blocked */
}

/** Running in an offline check, where the state never reads 'running' while cues are placed. */
let offline = false;
const starters: ((ctx: AudioContext) => void)[] = [];
/** Run cb when the context exists (at the first tap, or now): how the music starts. */
export function onAudioStart(cb: (ctx: AudioContext) => void): void {
  if (audio.ctx) cb(audio.ctx);
  else starters.push(cb);
}

/** Start everything on a context. audioInit() does this; the offline checks call it with an OfflineAudioContext. */
export function startAudioOn(ctx: BaseAudioContext): void {
  if (audio.ctx) return;
  audio.ctx = ctx as AudioContext;
  offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
  startMixer(ctx);
  starters.splice(0).forEach((cb) => cb(ctx as AudioContext));
}

/** Create or resume the audio context. Call from a user gesture. */
export function audioInit(): void {
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = audio.ctx ?? new Ctor();
    if (!audio.muted && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    setMixerMuted(audio.muted);
    startAudioOn(ctx);
  } catch {
    audio.ctx = null;
  }
}

/** Flip mute, remember it, and wake audio. Returns the new muted state. */
export function toggleMute(): boolean {
  audio.muted = !audio.muted;
  try {
    localStorage.setItem(MUTE_KEY, audio.muted ? '1' : '0');
  } catch {
    /* storage blocked */
  }
  audioInit();
  return audio.muted;
}

/** The context when a sound may play now. Short sounds are dropped while it sleeps, or they would all burst out when it wakes. */
function live(must = false): AudioContext | null {
  const c = audio.ctx;
  if (!c || audio.muted || !worldIn()) return null;
  if (offline) return c;
  // a hidden page has put it to sleep for longer: nothing may queue up then, not even a scene
  return !document.hidden && (must || c.state === 'running') ? c : null;
}

/* ---------- the cues ---------- */
export interface Def {
  /** Peak level, linear, at the default volume. */
  level: number;
  /** Share sent to the shared room. */
  wet?: 'near' | 'mid' | 'far';
  /** Variants rendered; one is picked at random each time, never the same twice running. */
  n?: number;
  /** Random detuning, cents each way (untuned sounds take more). */
  vary?: number;
  /** Heard in the pause menu too. */
  ui?: boolean;
  /** Part of a scene: also queued while the context is still waking up. */
  must?: boolean;
  /** r: chance, hz: for cues that carry a pitch, i: which variant. Long ones are generators that pause between parts, so that no single moment of idle work is long. */
  make: (r: Rnd, hz: number, i: number) => Made;
}
export type Made = Float32Array | Generator<void, Float32Array>;
/** Render into a fresh buffer of the given length and bring it to a peak of 1. */
const into = (seconds: number, f: (d: Float32Array) => void): Float32Array => {
  const d = blank(seconds);
  f(d);
  return finish(d);
};
const jit = (r: Rnd, k: number): number => 1 + (r() * 2 - 1) * k;
/** The knock inside a footstep, by variant. */
const stepNote = (i: number): number => note(['F#3', 'A3', 'B3'][i % 3]);

const CUES = {
  /* --- walking: dust, with a trace of a hollow knock inside it. Left and right differ in the dust only; the knock's note
     changes from step to step, or hours of walking would play a tune. --- */
  stepL: { level: 0.054, n: 6, vary: 90, make: (r, _hz, i) => into(0.3, (d) => (dustPuff(d, 0, r, 1, 620 * jit(r, 0.15)), gourd(d, 0.012, stepNote(i), 0.28 * jit(r, 0.3), r, 0.037))) },
  stepR: { level: 0.052, n: 6, vary: 90, make: (r, _hz, i) => into(0.3, (d) => (dustPuff(d, 0, r, 1, 560 * jit(r, 0.15)), gourd(d, 0.012, stepNote(i), 0.28 * jit(r, 0.3), r, 0.037))) },
  /** Frost: finer, with a faint glassy crumb. */
  stepFrost: { level: 0.05, n: 6, vary: 90, make: (r, _hz, i) => into(0.35, (d) => {
    dustPuff(d, 0, r, 0.8, 900, 0.03);
    for (let i = 0; i < 4; i++) drop(d, 0.01 + 0.06 * r(), note(['A5', 'B5', 'D6', 'E6'][i]) * jit(r, 0.01), 0.16 + 0.16 * r(), 0.014);
    gourd(d, 0.01, stepNote(i), 0.24, r, 0.03);
  }) },
  /** Grains of iron stand up round his boot and lie down again: a breath of fine sand and three tiny crumbs, hardly there. */
  ironStir: { level: 0.02, n: 5, vary: 50, make: (r) => into(0.8, (d) => {
    puff(d, 0, r, 450, 1500, 0.06, 0.02, 0.09, 0.8);
    for (let i = 0; i < 3; i++) drop(d, 0.05 + 0.13 * i + 0.05 * r(), note(['F#5', 'A5', 'B5', 'D6'][Math.floor(r() * 4)]), 0.3 + 0.2 * r(), 0.02);
    puff(d, 0.42, r, 300, 1000, 0.05, 0, 0.07, 0.35);
  }) },
  /** Beside the rocket the ground is thin over its feet: a warmer, longer note. */
  stepMetal: { level: 0.048, n: 6, vary: 25, make: (r, _hz, i) => into(0.45, (d) => (dustPuff(d, 0, r, 0.9, 540), mode(d, 0.008, note(i % 2 ? 'F#3' : 'A3'), 0.07, 0.4, 0.008), mode(d, 0.008, note(i % 2 ? 'D4' : 'E4') * 1.004, 0.05, 0.22, 0.008))) },
  jump: { level: 0.075, n: 3, vary: 25, make: (r) => into(0.4, (d) => (glide(d, 0, note('D4') * 0.86, note('A4'), 0.055, 0.07, 1, 0.012, 0.1), dustPuff(d, 0, r, 0.45, 500, 0.05))) },
  land: { level: 0.085, n: 3, vary: 30, make: (r) => into(0.6, (d) => (dustPuff(d, 0, r, 1, 420, 0.075), gourd(d, 0.006, note('D4'), 0.6, r, 0.07), mode(d, 0.006, note('D3'), 0.09, 0.4))) },
  stumble: { level: 0.06, n: 2, vary: 20, make: (r) => into(0.7, (d) => (wood(d, 0, note('F#4'), 0.9, r, 0.06), wood(d, 0.13, note('D4'), 1, r, 0.07), gourd(d, 0.27, note('A3') * jit(r, 0.01), 0.6, r))) },

  /* --- Bolt himself --- */
  /** Head on one side: "hm?" */
  huh: { level: 0.045, n: 2, vary: 25, make: () => into(0.42, (d) => (murmur(d, 0, note('D4'), 0.13, 1.03, 0.8), murmur(d, 0.15, note('E4'), 0.24, 1.33, 1))) },
  /** Something reached him: a single small "oh". */
  oh: { level: 0.042, n: 2, vary: 25, make: () => into(0.32, (d) => murmur(d, 0, note('F#4'), 0.26, 1.19, 1)) },
  murmur: { level: 0.03, n: 5, vary: 40, make: (r) => into(0.3, (d) => {
    const hz = note(['A3', 'B3', 'D4', 'E4'][Math.floor(r() * 4)]);
    murmur(d, 0, hz, 0.1 + 0.05 * r(), jit(r, 0.12), 1);
    if (r() < 0.5) murmur(d, 0.13, hz * 1.122, 0.1, jit(r, 0.1), 0.7);
  }) },
  /** The sun has gone: one low note that sinks, far off. */
  nightfall: { level: 0.045, wet: 'far', must: true, make: () => into(2.4, (d) => (glide(d, 0, note('A3'), note('D3'), 0.28, 0.5, 1, 0.05, 0.12), mode(d, 0.05, note('D3'), 0.45, 0.3, 0.08))) },
  /** One line in his sight: a small low peep, nothing to be afraid of. */
  peep: { level: 0.035, wet: 'near', must: true, make: () => into(0.5, (d) => bell(d, 0, note('D4'), 1, 0.1)) },
  eyesOpen: { level: 0.05, wet: 'mid', must: true, make: (r) => into(1.2, (d) => (bell(d, 0, note('E4'), 1, 0.25), puff(d, 0, r, 200, 700, 0.15, 0.1, 0.1, 0.18))) },
  getUp: { level: 0.055, must: true, make: (r) => into(1.2, (d) => {
    puff(d, 0, r, 150, 600, 0.12, 0.12, 0.13, 0.6);
    gourd(d, 0.05, note('A3'), 0.5, r, 0.06);
    gourd(d, 0.27, note('D4'), 0.6, r, 0.06);
    murmur(d, 0.42, note('D4'), 0.26, 1.12, 0.7);
  }) },

  /* --- digging: two scoops in one hold, a wooden tick for each --- */
  scoop: { level: 0.065, n: 4, vary: 60, make: (r) => into(0.3, (d) => (puff(d, 0, r, 250, 850 * jit(r, 0.15), 0.045, 0.02, 0.035, 1), dustPuff(d, 0.1, r, 0.5, 450))) },
  digTick: { level: 0.042, make: (r, hz) => into(0.3, (d) => wood(d, 0, hz, 1, r, 0.045)) },
  dug: { level: 0.065, n: 3, vary: 40, make: (r) => into(0.8, (d) => (puff(d, 0, r, 160, 650, 0.03, 0.05, 0.1, 1), gourd(d, 0.02, note('D4'), 0.45, r, 0.07), dustPuff(d, 0.2, r, 0.3, 700, 0.06))) },
  /** Nothing here: two falling knocks on wood, no reproach. */
  digNothing: { level: 0.06, n: 2, vary: 10, make: (r) => into(0.6, (d) => (wood(d, 0, note('D5'), 0.9, r, 0.06), wood(d, 0.15, note('A4'), 1, r, 0.08))) },
  /** Not here, but near: two rising drops that stay open. */
  digNear: { level: 0.06, wet: 'mid', make: (r) => into(1, (d) => (wood(d, 0, note('A4'), 0.8, r, 0.09), bell(d, 0.15, note('B4'), 0.9, 0.22))) },
  found: { level: 0.07, wet: 'mid', make: (r) => into(2, (d) => (wood(d, 0, note('E5'), 0.8, r, 0.12), bell(d, 0, note('E5'), 0.6, 0.3), wood(d, 0.14, note('A5'), 0.8, r, 0.12), bell(d, 0.14, note('A5'), 0.8, 0.42), bell(d, 0.14, note('A4'), 0.4, 0.4))) },

  /* --- gathering iron (fx/gather-feel.ts, notes in gather.ts): dry sand, small round wood, and one warm answer --- */
  /** A hand goes through dark sand. */
  ironSift: { level: 0.05, n: 5, vary: 60, make: (r) => into(0.4, (d) => {
    puff(d, 0, r, 420, 1350 * jit(r, 0.12), 0.05, 0.05, 0.06, 1);
    for (let i = 0; i < 5; i++) puff(d, 0.04 + 0.2 * r(), r, 700, 1900, 0.005, 0, 0.007, 0.25 + 0.3 * r());
  }) },
  /** It lands on his back: a soft pat and a few crumbs. */
  ironLand: { level: 0.042, n: 5, vary: 50, make: (r) => into(0.4, (d) => {
    dustPuff(d, 0, r, 0.8, 900, 0.03);
    gourd(d, 0.004, note('D4') * jit(r, 0.02), 0.5, r, 0.035);
    for (let i = 0; i < 5; i++) gourd(d, 0.03 + 0.13 * r(), [note('A4'), note('B4'), note('D5'), note('E5')][i % 4]! * jit(r, 0.01), 0.1 + 0.14 * r(), r, 0.014);
  }) },
  /** A lamp on the tray comes on. */
  ironLamp: { level: 0.044, wet: 'near', make: (r, hz) => into(0.8, (d) => (wood(d, 0, hz, 0.7, r, 0.07), bell(d, 0.004, hz, 0.45, 0.13))) },
  /** The tray is full: it settles on a deep, content fifth. Nothing is wrong. */
  trayFull: { level: 0.047, wet: 'mid', make: (r) => into(1.6, (d) => (gourd(d, 0, note('D4'), 0.6, r, 0.09), bell(d, 0, note('D5'), 0.7, 0.3), bell(d, 0.13, note('A4'), 0.8, 0.36), mode(d, 0.13, note('D4'), 0.3, 0.4, 0.02))) },
  /** No room: sand runs down over the heap. */
  ironSpill: { level: 0.045, n: 3, vary: 40, make: (r) => into(0.7, (d) => {
    puff(d, 0, r, 380, 1300, 0.09, 0.1, 0.12, 0.9);
    for (let i = 0; i < 6; i++) gourd(d, 0.08 + 0.32 * r(), note(['A4', 'F#4', 'E4'][i % 3]!) * jit(r, 0.01), 0.1 + 0.1 * r(), r, 0.016);
  }) },
  /** A heavy load shifts with his step. */
  loadSway: { level: 0.018, n: 5, vary: 50, make: (r) => into(0.3, (d) => puff(d, 0.02, r, 450, 1300, 0.04, 0.02, 0.05, 1)) },
  /** His palm over her paint: one soft stroke, felt more than heard. */
  palmRub: { level: 0.032, wet: 'near', n: 5, vary: 60, make: (r) => into(0.5, (d) => puff(d, 0, r, 260, 900 * jit(r, 0.2), 0.12, 0.05, 0.13, 1)) },
  /** The lid of the ship's intake: up, and down on its felt. */
  intakeOpen: { level: 0.045, wet: 'near', make: (r) => into(0.5, (d) => (gourd(d, 0, note('A3'), 0.8, r, 0.05), wood(d, 0.07, note('D4'), 0.6, r, 0.05), puff(d, 0, r, 200, 800, 0.07, 0.02, 0.06, 0.35))) },
  intakeShut: { level: 0.05, wet: 'near', make: (r) => into(0.6, (d) => (dustPuff(d, 0, r, 0.4, 600), gourd(d, 0.004, note('D4'), 1, r, 0.07), mode(d, 0.004, note('A4') * 1.002, 0.1, 0.16, 0.008))) },
  /** Sand runs into the ship; hz is the top of its band. */
  pourSand: { level: 0.05, vary: 60, make: (r, hz) => into(0.4, (d) => {
    puff(d, 0, r, hz * 0.42, hz, 0.045, 0.05, 0.055, 1);
    for (let i = 0; i < 6; i++) puff(d, 0.16 * r(), r, 700, 1900, 0.005, 0, 0.006, 0.2 + 0.25 * r());
  }) },
  pourNote: { level: 0.046, wet: 'near', make: (r, hz) => into(0.9, (d) => (wood(d, 0, hz, 0.4, r, 0.05), bell(d, 0, hz, 0.8, 0.14))) },
  /** The ship has it all: she hums once, warm and low, and a small note comes home. */
  shipHum: { level: 0.056, wet: 'mid', make: () => into(2.6, (d) => {
    mode(d, 0, note('D3'), 0.5, 0.4, 0.16);
    mode(d, 0, note('A3'), 0.5, 0.5, 0.2);
    mode(d, 0, note('F#4'), 0.42, 0.26, 0.24);
    bell(d, 0.04, note('D5'), 0.62, 0.42);
    mode(d, 0.04, note('D4'), 0.4, 0.3, 0.03);
  }) },

  /* --- the workbench (audio/bench.ts has the runs): small, round, never a clang --- */
  /** His wrench on a piece of iron or wire, and on wood or a hollow bin. */
  tapIron: { level: 0.05, wet: 'near', vary: 12, make: (r, hz) => into(0.45, (d) => (wood(d, 0, hz, 0.9, r, 0.045), mode(d, 0.002, hz * 2.004, 0.07, 0.22, 0.005), mode(d, 0.002, hz * 3.01, 0.05, 0.1, 0.005))) },
  tapWood: { level: 0.056, wet: 'near', vary: 12, make: (r, hz) => into(0.35, (d) => (gourd(d, 0, hz, 1, r, 0.05), wood(d, 0.003, hz * 2, 0.25, r, 0.025))) },
  /** It snaps into its place on him: a dry click and a breath of dust. */
  snapOn: { level: 0.06, wet: 'near', make: (r) => into(0.5, (d) => (wood(d, 0, note('D5'), 0.9, r, 0.03), gourd(d, 0.012, note('D4'), 0.7, r, 0.06), puff(d, 0.01, r, 250, 1100, 0.01, 0.01, 0.045, 0.4))) },
  /** He is pleased with it: two notes that come home, and a small hum of his own. */
  toolDone: { level: 0.052, wet: 'mid', make: (r) => into(1.8, (d) => (wood(d, 0, note('F#4'), 0.5, r, 0.07), bell(d, 0, note('F#4'), 0.6, 0.28), bell(d, 0.13, note('A4'), 0.6, 0.32), bell(d, 0.26, note('D5'), 0.8, 0.45), murmur(d, 0.42, note('A4'), 0.2, 1.33, 0.4))) },
  /** ... and with the last level of a line: one deep, soft bell under them. */
  toolMax: { level: 0.044, wet: 'mid', make: () => into(3, (d) => (bell(d, 0, note('D4'), 0.9, 0.7), mode(d, 0, note('A3'), 0.6, 0.4, 0.03), bell(d, 0.3, note('A5'), 0.35, 0.5))) },
  /** The bench stands. */
  benchUp: { level: 0.06, wet: 'mid', make: (r) => into(1.6, (d) => (dustPuff(d, 0, r, 0.8, 520, 0.07), gourd(d, 0, note('D4'), 0.9, r, 0.08), bell(d, 0.1, note('A4'), 0.6, 0.3), bell(d, 0.24, note('D5'), 0.6, 0.42))) },

  /* --- the rake and the throw (fx/rake-feel.ts, fx/throw-feel.ts) --- */
  /** Teeth go through dark sand: a short breath of it, many of which make a walk; hz is the top of its band. */
  rakeSand: { level: 0.03, vary: 70, make: (r, hz) => into(0.4, (d) => {
    puff(d, 0, r, hz * 0.45, hz, 0.05, 0.05, 0.06, 1);
    for (let i = 0; i < 3; i++) puff(d, 0.02 + 0.13 * r(), r, 700, 1800, 0.005, 0, 0.006, 0.2 + 0.2 * r());
  }) },
  /** One coarse grain taps against the bar. */
  rakeGrain: { level: 0.014, n: 6, vary: 40, make: (r, _hz, i) => into(0.15, (d) => gourd(d, 0, note(['A4', 'B4', 'D5', 'E5', 'F#5', 'A5'][i]!) * jit(r, 0.01), 1, r, 0.016)) },
  /** The rake springs open. */
  rakeOpen: { level: 0.05, wet: 'near', make: (r) => into(0.6, (d) => (wood(d, 0, note('A3'), 0.7, r, 0.05), wood(d, 0.09, note('D4'), 0.9, r, 0.06), bell(d, 0.1, note('A4'), 0.35, 0.12))) },
  /** He draws back, sand pressed together in his hand. */
  throwDraw: { level: 0.03, n: 2, vary: 40, make: (r) => into(0.4, (d) => (puff(d, 0, r, 300, 1100, 0.07, 0.04, 0.05, 1), puff(d, 0.12, r, 250, 700, 0.03, 0.01, 0.03, 0.5))) },
  /** It leaves his hand: air is what one hears, though there is none. */
  throwOff: { level: 0.055, n: 2, vary: 40, make: (r) => into(0.6, (d) => (puff(d, 0, r, 220, 950, 0.05, 0.02, 0.09, 1), glide(d, 0, note('D4') * 0.9, note('A4'), 0.05, 0.05, 0.18, 0.02))) },
  /** Facing the hatch: dry, hardly there. */
  aimTick: { level: 0.018, make: (r) => into(0.2, (d) => wood(d, 0, note('D5'), 1, r, 0.03)) },
  /** A ball comes down on soft soil. */
  ballDown: { level: 0.06, n: 3, vary: 30, make: (r) => into(0.5, (d) => (dustPuff(d, 0, r, 1, 480, 0.07), gourd(d, 0.004, note('A3'), 0.4, r, 0.05), dustPuff(d, 0.24, r, 0.3, 420, 0.04))) },
  /** ... and where frost lies it glitters: one thin, quiet note. */
  frostUp: { level: 0.024, n: 2, vary: 6, wet: 'mid', make: () => into(1.4, (d) => (bell(d, 0, note('A5'), 0.8, 0.34), bell(d, 0.06, note('D6'), 0.4, 0.28))) },
  ballUp: { level: 0.045, n: 2, vary: 20, make: (r) => into(0.4, (d) => (puff(d, 0, r, 350, 1200, 0.03, 0.02, 0.05, 0.7), wood(d, 0.03, note('F#4'), 0.7, r, 0.05))) },
  /** It goes into the ship: a round knock in the throat, sand that runs on inside. */
  ballIn: { level: 0.06, n: 2, vary: 10, wet: 'near', make: (r) => into(1.2, (d) => {
    gourd(d, 0, note('D4'), 0.9, r, 0.08);
    puff(d, 0.04, r, 350, 1200, 0.05, 0.14, 0.14, 0.5);
    bell(d, 0.09, note('A4'), 0.5, 0.2);
    bell(d, 0.18, note('D5'), 0.45, 0.28);
  }) },
  /** Into the very middle: her hull rings, once, low and warm. */
  hullBell: { level: 0.052, wet: 'mid', make: (_r, hz) => into(3, (d) => {
    mode(d, 0, hz, 0.62, 1, 0.012);
    mode(d, 0, hz * 2.32, 0.4, 0.26, 0.01);
    if (hz * 3.9 < 1900) mode(d, 0, hz * 3.9, 0.2, 0.08, 0.008);
  }) },

  /* --- the ship is mended (story/mending.ts) --- */
  /** Her pump beats, slow and large: one low knock behind the hull. */
  shipBeat: { level: 0.075, wet: 'mid', must: true, make: (r) => into(1.3, (d) => (gourd(d, 0, note('D3'), 1, r, 0.14), wood(d, 0.004, note('A3'), 0.5, r, 0.1), gourd(d, 0.006, note('D4'), 0.35, r, 0.09), puff(d, 0.02, r, 180, 620, 0.06, 0.05, 0.12, 0.3))) },
  /** Large iron moves against its own weight: a low hum that bends upward, sand under it. */
  shipLift: { level: 0.052, wet: 'mid', must: true, make: (r) => into(1.7, (d) => {
    glide(d, 0, note('B3') * 0.94, note('D4'), 0.5, 0.45, 0.6, 0.12, 0.25);
    glide(d, 0.12, note('F#3') * 0.95, note('A3'), 0.55, 0.5, 0.6, 0.16, 0.2);
    puff(d, 0, r, 220, 900, 0.25, 0.5, 0.25, 0.4);
    for (let i = 0; i < 4; i++) wood(d, 0.25 + 0.28 * i + 0.1 * r(), note('A3'), 0.12 + 0.1 * r(), r, 0.035);
  }) },
  /** It sits: a deep, soft knock, and a latch. */
  shipSeat: { level: 0.078, wet: 'mid', must: true, make: (r) => into(1.4, (d) => (gourd(d, 0, note('D4'), 1, r, 0.1), mode(d, 0, note('D3'), 0.4, 0.35, 0.01), dustPuff(d, 0, r, 0.7, 480, 0.08), wood(d, 0.13, note('A4'), 0.55, r, 0.03), mode(d, 0.13, note('A4') * 1.003, 0.1, 0.3, 0.006))) },
  /** His wrench goes back for the next pull at a nut: four small wooden clicks. */
  ratchet: { level: 0.03, wet: 'near', n: 2, vary: 25, make: (r) => into(0.5, (d) => { for (let i = 0; i < 4; i++) wood(d, 0.055 * i + 0.006 * r(), note(i % 2 ? 'B4' : 'A4'), 0.7 + 0.1 * i, r, 0.013); }) },
  /** The end of every healing: two notes that come home. */
  shipHome: { level: 0.05, wet: 'mid', must: true, make: () => into(3, (d) => (bell(d, 0, note('A4'), 0.75, 0.4), bell(d, 0.34, note('D5'), 0.9, 0.7), mode(d, 0.34, note('D4'), 0.4, 0.5, 0.05))) },
  /** ... and one voice more under them with every part (hz). */
  shipVoice: { level: 0.026, wet: 'mid', must: true, make: (_r, hz) => into(2.4, (d) => (mode(d, 0, hz, 0.7, 0.7, 0.14), mode(d, 0, hz * 2, 0.4, 0.14, 0.1))) },

  /* --- puzzles --- */
  /** A clue clicks into place. */
  match: { level: 0.08, wet: 'mid', make: (r) => into(2, (d) => (wood(d, 0, note('D5'), 0.7, r, 0.04), bell(d, 0.06, note('F#5'), 0.8, 0.3), bell(d, 0.2, note('B5'), 0.8, 0.42), bell(d, 0.2, note('B4'), 0.4, 0.4))) },
  /** Puzzle 1, how clear the photo is: pitch and purity rise together (see photoPing). */
  ping: { level: 0.032, wet: 'mid', make: (_r, hz) => into(0.9, (d) => bell(d, 0, hz, 1, 0.13)) },
  pingNoise: { level: 0.028, n: 3, vary: 60, make: (r) => into(0.3, (d) => puff(d, 0, r, 300, 850, 0.02, 0.05, 0.03, 1)) },
  /** The photo comes clear for a moment. */
  pulse: { level: 0.05, wet: 'mid', make: () => into(1.4, (d) => (bell(d, 0, note('B5'), 1, 0.28), bell(d, 0, note('B4'), 0.5, 0.25))) },
  /** Puzzle 2, in the air: the signal comes straight. */
  heard: { level: 0.06, wet: 'mid', make: () => into(1.6, (d) => (bell(d, 0, note('A5'), 0.9, 0.25), bell(d, 0.15, note('E6'), 0.6, 0.35), bell(d, 0.15, note('E5'), 0.6, 0.35))) },
  sigClear: { level: 0.085, wet: 'near', make: (_r, hz) => into(0.6, (d) => (drop(d, 0, hz, 1, 0.075), bell(d, 0.01, hz, 0.35, 0.09))) },
  /** The echo off the rock: the same drop behind a wall, with breath round it. */
  sigDull: { level: 0.045, wet: 'mid', n: 3, vary: 15, make: (r) => into(0.8, (d) => (mode(d, 0, note('B3'), 0.1, 0.6, 0.03), mode(d, 0, note('B4'), 0.08, 0.8, 0.03), puff(d, 0, r, 250, 950, 0.03, 0.05, 0.07, 0.6))) },
  /** Puzzle 3: time starts to run, runs, and stands on the right moment. */
  waitStart: { level: 0.045, make: (r) => into(1.1, (d) => (puff(d, 0, r, 180, 650, 0.18, 0.05, 0.12, 0.8), murmur(d, 0.05, note('A3'), 0.3, 0.94, 0.45))) },
  waitTick: { level: 0.038, make: (r, hz) => into(0.25, (d) => wood(d, 0, hz, 1, r, 0.035)) },
  letGo: { level: 0.062, wet: 'mid', make: () => into(1.6, (d) => (bell(d, 0, note('A5'), 0.9, 0.28), bell(d, 0.12, note('D6'), 0.7, 0.35), bell(d, 0.12, note('D5'), 0.5, 0.35))) },
  /** Puzzle 3: the core answers the ship's call, two small drops from far off. */
  reply: { level: 0.05, wet: 'far', make: () => into(1.2, (d) => (drop(d, 0, note('A5'), 0.8, 0.09), bell(d, 0.55, note('D6'), 0.7, 0.2), drop(d, 0.55, note('D6'), 0.6, 0.09))) },
  /** Puzzle 4: the igniter answers, "ka-chi", dry wood. */
  igniter: { level: 0.08, wet: 'near', n: 2, vary: 10, make: (r) => into(0.4, (d) => (wood(d, 0, note('B5'), 1, r, 0.016), wood(d, 0.07, note('F#5'), 0.85, r, 0.022))) },

  /* --- things --- */
  /** The wrench on the rocket's side: "tonk", wood in front, metal far behind. */
  tonk: { level: 0.12, wet: 'mid', n: 2, vary: 12, make: (r) => into(1.4, (d) => {
    wood(d, 0, note('D4'), 1, r, 0.13);
    mode(d, 0, note('A4') * 1.003, 0.2, 0.4, 0.006);
    mode(d, 0, note('E5') * 0.997, 0.16, 0.25, 0.007);
    mode(d, 0, note('D3'), 0.16, 0.5, 0.007);
  }) },
  spark: { level: 0.028, n: 4, vary: 80, make: (r) => into(0.4, (d) => {
    for (let i = 0; i < 12; i++) drop(d, 0.26 * r() * r(), 700 + 1300 * r(), 0.3 + 0.6 * r(), 0.006 + 0.012 * r());
  }) },
  lamp: { level: 0.06, must: true, make: (r) => into(0.9, (d) => (gourd(d, 0, note('A3'), 1, r, 0.06), puff(d, 0.03, r, 200, 700, 0.08, 0.05, 0.1, 0.4), mode(d, 0.03, note('A4'), 0.15, 0.2, 0.05))) },

  /* --- the opening and the test fire --- */
  /** The alarm, through Bolt's chest: five times two muffled bells. */
  alarm: { level: 0.08, wet: 'near', must: true, *make() {
    const d = blank(3.2);
    for (let i = 0; i < 5; i++) {
      yield;
      for (const [t, n] of [[0, 'A4'], [0.21, 'E4']] as const) {
        const at = i * 0.52 + t, hz = note(n);
        mode(d, at, hz, 0.085, 1, 0.016);
        mode(d, at, hz * 2, 0.05, 0.22, 0.016);
        mode(d, at, hz / 2, 0.07, 0.35, 0.02);
      }
    }
    return finish(d);
  } },
  /** The crash: a deep soft blow, the hull rings low, then small things settle in the dark. */
  crash: { level: 0.23, wet: 'far', must: true, *make(r) {
    const d = blank(4.2);
    glide(d, 0, 170, 62, 0.07, 0.3, 0.68, 0.006, 0.45);
    puff(d, 0, r, 110, 520, 0.008, 0.04, 0.3, 0.9);
    yield;
    mode(d, 0.01, note('D3'), 0.55, 0.42, 0.01);
    mode(d, 0.01, note('A3') * 1.004, 0.45, 0.44, 0.012);
    mode(d, 0.01, note('E4') * 0.996, 0.3, 0.24, 0.012);
    yield;
    puff(d, 0.25, r, 160, 700, 0.3, 0.3, 0.5, 0.1);
    yield;
    for (let i = 0; i < 11; i++) {
      const u = r();
      gourd(d, 0.45 + 2.4 * u * u, SCALE[Math.floor(r() * 9)], 0.2 * (1.15 - u) * (0.4 + 0.6 * r()), r, 0.04);
    }
    yield;
    return finish(d);
  } },
  /** Power comes back: warmth swells while small round notes climb. */
  powerOn: { level: 0.07, wet: 'mid', must: true, make: (r) => into(2.4, (d) => {
    ['D4', 'E4', 'F#4', 'A4', 'D5'].forEach((n, i) => (wood(d, i * 0.17, note(n), 0.45 + i * 0.08, r, 0.1), drop(d, i * 0.17, note(n), 0.3, 0.05)));
    mode(d, 0, note('D3'), 0.5, 0.5, 0.6);
    mode(d, 0, note('A3'), 0.55, 0.5, 0.7);
    bell(d, 0.7, note('D5'), 0.5, 0.4);
  }) },
  /** The photo arrives: two crooked little drops in crumbs of static. */
  photo: { level: 0.05, wet: 'near', must: true, make: (r) => into(0.7, (d) => {
    drop(d, 0, note('A5') * 0.99, 0.9, 0.035);
    drop(d, 0.12, note('D6') * 1.006, 0.8, 0.045);
    for (let i = 0; i < 9; i++) puff(d, 0.3 * r(), r, 350, 1200, 0.004, 0, 0.005, 0.2 + 0.25 * r());
  }) },
  count: { level: 0.075, wet: 'mid', must: true, make: (r, hz) => into(1.2, (d) => (wood(d, 0, hz, 1, r, 0.14), mode(d, 0, hz / 2, 0.2, 0.6, 0.01), mode(d, 0, note('D3'), 0.18, 0.5, 0.012))) },
  /** Bolt hops for joy. */
  joy: { level: 0.062, wet: 'mid', must: true, make: (r) => into(1.4, (d) => (wood(d, 0, note('A4'), 0.9, r, 0.08), drop(d, 0, note('A4'), 0.5), wood(d, 0.13, note('D5'), 1, r, 0.1), bell(d, 0.13, note('D5'), 0.7, 0.3), murmur(d, 0.3, note('A4'), 0.2, 1.33, 0.45))) },

  /* --- the short movies --- */
  /** A ceiling lamp of the cabin comes on: one soft round note with the breath of a glowing wire. */
  lampOn: { level: 0.032, wet: 'mid', must: true, make: (r, hz) => into(1.8, (d) => (mode(d, 0, hz, 0.4, 0.8, 0.045), mode(d, 0, hz * 2, 0.22, 0.16, 0.04), puff(d, 0, r, 200, 600, 0.09, 0.04, 0.12, 0.25))) },
  /** Something small touches the hull from outside; the room rings a little after it. */
  hullKnock: { level: 0.078, wet: 'mid', must: true, make: (r) => into(1.6, (d) => (wood(d, 0, note('A4'), 1, r, 0.05), gourd(d, 0.004, note('D4'), 0.7, r, 0.09), mode(d, 0.01, note('D3'), 0.4, 0.4, 0.012), mode(d, 0.01, note('E5') * 0.997, 0.2, 0.08, 0.01))) },
  /** A breath of gas that pushes the ship, heard through her hull. */
  gas: { level: 0.03, wet: 'near', must: true, n: 3, vary: 60, make: (r) => into(1.1, (d) => (puff(d, 0, r, 170, 640 * jit(r, 0.15), 0.05, 0.22, 0.2, 1), mode(d, 0, note('A3'), 0.08, 0.12, 0.02))) },
  /** Her feet touch the ground: round and dull, and the hull answers low. */
  touchDown: { level: 0.12, wet: 'mid', must: true, make: (r) => into(1.6, (d) => (gourd(d, 0, note('D3'), 1, r, 0.16), mode(d, 0, note('D3') / 2, 0.35, 0.8, 0.012), dustPuff(d, 0.01, r, 0.8, 340, 0.12), wood(d, 0.09, note('A3'), 0.3, r, 0.09))) },
  /** The far bank catches her: one deep soft blow; then something in her gives, and she is still. */
  blow: { level: 0.2, wet: 'far', must: true, make: (r) => into(3.2, (d) => {
    mode(d, 0, note('D3') / 2, 0.8, 1, 0.014);
    gourd(d, 0, note('D3'), 0.7, r, 0.2);
    puff(d, 0, r, 90, 380, 0.012, 0.06, 0.35, 0.7);
    wood(d, 0.16, note('F#3'), 0.28, r, 0.12);
    wood(d, 0.37, note('E3'), 0.2, r, 0.14);
    mode(d, 0.4, note('A3') / 2, 0.6, 0.2, 0.05);
    puff(d, 0.3, r, 140, 520, 0.2, 0.3, 0.5, 0.1);
  }) },
  /** A circuit shorts behind the wall: one dry tick, crumbs of static after it, and something heavy lets go. */
  short: { level: 0.042, wet: 'near', must: true, make: (r) => into(0.7, (d) => {
    wood(d, 0, note('B5'), 1, r, 0.012);
    puff(d, 0, r, 500, 2100, 0.004, 0.004, 0.012, 0.8);
    for (let i = 0; i < 7; i++) puff(d, 0.05 + 0.32 * r(), r, 400, 1700, 0.004, 0, 0.005, 0.16 + 0.3 * r());
    mode(d, 0.02, note('D3'), 0.14, 0.45, 0.012);
  }) },
  /** A picture goes through Mira: a small glassy note that stumbles and is gone. */
  pictureOut: { level: 0.03, wet: 'mid', must: true, make: (r, hz) => into(0.6, (d) => (puff(d, 0, r, 300, 1000, 0.004, 0, 0.006, 0.25), drop(d, 0.01, hz, 0.8, 0.04), drop(d, 0.085, hz * 0.995, 0.5, 0.05), mode(d, 0.085, hz / 2, 0.16, 0.2, 0.01))) },
  /** Her screen has gone dark: a relay lets go. */
  relay: { level: 0.02, wet: 'near', must: true, make: (r) => into(0.3, (d) => (wood(d, 0, note('D5'), 0.8, r, 0.014), wood(d, 0.03, note('A4'), 0.5, r, 0.02))) },
  /** The column in the middle of the ship gives a little under the load: wood that sticks and slips, slower and slower. Small, and far from breaking. */
  creak: { level: 0.03, wet: 'near', must: true, make: (r) => into(0.75, (d) => {
    for (let i = 0, t = 0; i < 9; i++, t += 0.026 + 0.006 * i) wood(d, t, note('F#4') * (0.94 + 0.013 * i), (0.35 + 0.65 * Math.sin((Math.PI * (i + 1)) / 10)) * jit(r, 0.12), r, 0.022);
    mode(d, 0, note('A3'), 0.22, 0.35, 0.08);
  }) },
  /** A buckle opens in the dark. */
  buckle: { level: 0.055, wet: 'near', must: true, make: (r) => into(0.4, (d) => (wood(d, 0, note('D5'), 0.8, r, 0.02), wood(d, 0.055, note('B5'), 0.9, r, 0.018), mode(d, 0.055, note('B5') * 1.004, 0.1, 0.1, 0.006))) },

  /* --- the round room under the ground (world/round) --- */
  /** Trodden earth between low walls: close, dull, with the knock of stone under it. */
  stepStone: { level: 0.042, wet: 'near', n: 6, vary: 80, make: (r, _hz, i) => into(0.3, (d) => (dustPuff(d, 0, r, 0.8, 480 * jit(r, 0.12), 0.03), gourd(d, 0.008, stepNote(i), 0.45 * jit(r, 0.25), r, 0.045))) },
  /** A lamp of long ago goes out; each a little lower. */
  lampTick: { level: 0.02, wet: 'near', make: (r, hz) => into(0.3, (d) => (wood(d, 0, hz, 0.7, r, 0.022), mode(d, 0.004, hz / 2, 0.06, 0.3, 0.01))) },
  /** Old iron under a load: one short grain of a creak, many of which make it groan. */
  groan: { level: 0.05, wet: 'near', n: 8, vary: 60, make: (r, _hz, i) => into(0.42, (d) => {
    const f = [138, 151, 163, 146, 172, 158, 143, 167][i % 8]!, len = 0.1 + 0.14 * r();
    for (let t = 0, k = 0; t < len; t += 0.006 + 0.007 * r(), k++) {
      const a = Math.sin((Math.PI * t) / len) * (0.6 + 0.4 * r());
      wood(d, t, f * (1 + 0.12 * (t / len)) * (k % 2 ? 2.01 : 1), a, r, 0.012);
      mode(d, t, f * 3.02, 0.02, 0.16 * a, 0.003);
    }
    gourd(d, 0, f / 2, 0.35, r, 0.07);
  }) },
  /* --- the dark crater floor (world/dark) --- */
  /** His lamp comes on in the dark: a small click, and the breath of a glowing wire. */
  lampClick: { level: 0.05, wet: 'mid', must: true, make: (r) => into(1.4, (d) => (wood(d, 0, note('A4'), 0.7, r, 0.02), mode(d, 0.03, note('D4'), 0.5, 0.45, 0.06), puff(d, 0.02, r, 200, 600, 0.08, 0.04, 0.16, 0.3))) },
  /** Something out there answers a light: a drop of glass, far off. */
  darkPing: { level: 0.03, wet: 'far', make: (_r, hz) => into(1.2, (d) => (drop(d, 0, hz, 1, 0.05), bell(d, 0.01, hz, 0.4, 0.2))) },
  /** A mirror turns by a little on its old post. */
  mirrorTick: { level: 0.022, wet: 'near', n: 4, vary: 40, make: (r) => into(0.3, (d) => (gourd(d, 0, note('D4'), 0.7, r, 0.03), puff(d, 0, r, 200, 800, 0.006, 0, 0.012, 0.5))) },
  /** He pulls at a foot that is frozen in: old ice creaks, and a little of it trickles. */
  iceTug: { level: 0.05, wet: 'near', n: 2, vary: 40, make: (r) => into(0.9, (d) => { gourd(d, 0, note('A3'), 0.7, r, 0.05); for (let i = 0; i < 7; i++) drop(d, 0.12 + 0.55 * r() ** 1.4, note(i % 2 ? 'A5' : 'D6'), 0.12 + 0.12 * r(), 0.02); }) },
  /** Light stands in a blade of ice: it swells out of nothing. */
  lightOn: { level: 0.085, wet: 'far', must: true, make: (r, hz) => into(3.2, (d) => {
    mode(d, 0, hz / 4, 1.3, 0.5, 0.35);
    mode(d, 0, hz / 2, 1.1, 0.42, 0.22);
    bell(d, 0.16, hz, 0.75, 0.8);
    mode(d, 0.3, hz * 1.5, 0.8, 0.18, 0.2);
    puff(d, 0, r, 250, 1200, 0.24, 0.05, 0.4, 0.14);
  }) },
  /** The ball of sand bursts in the dark, and what was hidden shimmers. */
  sandBurst: { level: 0.055, wet: 'mid', n: 2, vary: 30, make: (r) => into(1.8, (d) => (dustPuff(d, 0, r, 0.9, 700, 0.12), gourd(d, 0, note('D4'), 0.5, r))) },
  sandGold: { level: 0.04, wet: 'far', must: true, make: (r) => into(2.8, (d) => (['A4', 'D5', 'F#5', 'A5'].forEach((n, i) => bell(d, 0.09 * i, note(n), 0.75 - 0.12 * i, 0.5)), puff(d, 0, r, 300, 1300, 0.3, 0.1, 0.6, 0.12))) },
  /** Old ice wakes: a low breath, then glass from below upward. */
  iceWake: { level: 0.12, wet: 'far', must: true, make: (r) => into(3.25, (d) => {
    mode(d, 0, note('D3') / 2, 1, 0.6, 0.5);
    mode(d, 0, note('A3') / 2, 1, 0.45, 0.4);
    ['D4', 'A4', 'D5', 'E5', 'F#5', 'A5'].forEach((n, i) => bell(d, 0.3 + 0.17 * i + 0.03 * r(), note(n), 0.5 - 0.05 * i, 0.6));
    puff(d, 0, r, 200, 900, 0.6, 0.2, 0.6, 0.12);
  }) },
  /** White grains leave the ice, one by one. */
  iceGrain: { level: 0.02, wet: 'far', n: 6, vary: 12, make: (_r, _hz, i) => into(1.1, (d) => drop(d, 0, note(['A5', 'B5', 'D6', 'E5', 'F#5', 'D6'][i % 6]!), 1, 0.07)) },

  /* --- interface --- */
  /** One neutral tap for buttons and sliders. */
  tick: { level: 0.045, ui: true, vary: 8, make: (r) => into(0.35, (d) => wood(d, 0, note('A4'), 1, r, 0.05)) },
  /* --- chapter 2, one file for each part of it --- */
  ...YUI_CUES,
  ...SHIP_CUES,
  ...SOUTH_CUES,
  ...DARK_CUES,
} satisfies Record<string, Def>;
export type CueName = keyof typeof CUES;
const DEFS: Record<CueName, Def> = CUES;
export const CUE_NAMES = Object.keys(CUES) as CueName[];

/* ---------- rendering ahead of time ---------- */
/** Finished sounds by key. Bounded: the notes and variants are few (all of them together about 3 MB). */
const bank = new Map<string, Float32Array | AudioBuffer>();
let seedN = 1;
type Make = (r: Rnd) => Made;
const keyOf = (name: string, i: number, hz: number): string => name + i + '|' + Math.round(hz);
/** Render one sound, pausing where its maker pauses; stops if somebody needed it meanwhile and finished it. */
function* job(key: string, make: Make): Generator<void> {
  if (bank.has(key)) return;
  const g = make(mulberry32(7919 * seedN++));
  if (g instanceof Float32Array) {
    bank.set(key, g);
    return;
  }
  for (;;) {
    const x = g.next();
    if (bank.has(key)) return;
    if (x.done) {
      bank.set(key, x.value);
      return;
    }
    yield;
  }
}
function bufferOf(ctx: BaseAudioContext, key: string, make: Make): AudioBuffer {
  if (!bank.has(key)) for (const _ of job(key, make)); // not made yet: at once
  const b = bank.get(key)!;
  if (!(b instanceof Float32Array)) return b;
  const a = ctx.createBuffer(1, b.length, SR);
  a.getChannelData(0).set(b);
  bank.set(key, a);
  return a;
}
/** One finished sound as numbers, for the tests. */
export function renderCue(name: CueName, seed = 1, hz = 440, variant = 0): Float32Array {
  const g = DEFS[name].make(mulberry32(seed), hz, variant);
  if (g instanceof Float32Array) return g;
  for (;;) {
    const x = g.next();
    if (x.done) return x.value;
  }
}
const bed: Make = (r) => bedLoop(2.4, r);

/** The bands of sand running into the ship (Hz, for `pourSand`): they rise as it runs faster. */
export const SAND_BANDS = [800, 1100, 1450] as const;
/** Her hull, struck into the middle again and again: a step higher each time. */
export const HULL_NOTES = ['A3', 'B3', 'D4', 'E4'].map(note);
/** Heard in the round room alone: made when he comes there (prepareRound). */
const ROUND: readonly CueName[] = ['stepStone', 'lampTick', 'creak'];
/** Eleven lamps, one after the other. */
export const TICK_NOTES = ['B5', 'A5', 'F#5', 'E5', 'D5', 'B4', 'A4', 'F#4', 'E4', 'D4', 'B3'].map(note);
/** Heard on the dark crater floor alone: made when he goes there (prepareDark). */
const DARK: readonly CueName[] = ['lampClick', 'darkPing', 'mirrorTick', 'iceTug', 'lightOn', 'sandBurst', 'sandGold', 'iceWake', 'iceGrain'];
/** One for each blade of the flower, from the lowest to the highest; and one for everything else that answers light. */
export const LIGHT_NOTES = ['D4', 'F#4', 'A4', 'B4', 'D5', 'F#5', 'A5'].map(note), PING_NOTES = ['A4', 'D5'].map(note);
/** Everything the game will want, in the order it will want it, in small bites. */
function* cueJobs(name: CueName, hz = 0): Generator<void> {
  const D = DEFS[name];
  for (let i = 0; i < (D.n ?? 1); i++) {
    yield* job(keyOf(name, i, hz), (r) => D.make(r, hz, i));
    yield;
  }
}
function* plan(): Generator<void> {
  yield* cueJobs('alarm');
  yield* cueJobs('crash');
  yield* job('bed', bed);
  yield;
  for (const n of CUE_NAMES) if (!['digTick', 'ping', 'sigClear', 'waitTick', 'count', 'lampOn', 'ironLamp', 'pourNote', 'pourSand', 'rakeSand', 'hullBell', 'tapIron', 'tapWood', 'shipVoice', ...ROUND, ...DARK].includes(n)) yield* cueJobs(n);
  for (const n of ['A4', 'D5']) yield* cueJobs('digTick', note(n));
  for (const n of ['A4', 'D5']) yield* cueJobs('count', note(n));
  for (const hz of SCALE.slice(5, 14)) yield* cueJobs('ironLamp', hz);
  for (const hz of SCALE.slice(5, 12)) yield* cueJobs('pourNote', hz);
  for (const hz of SAND_BANDS) yield* cueJobs('pourSand', hz);
  for (const hz of SCALE.slice(2, 12)) for (const n of ['tapIron', 'tapWood'] as const) yield* cueJobs(n, hz);
  for (const hz of SAND_BANDS) yield* cueJobs('rakeSand', hz);
  for (const hz of HULL_NOTES) yield* cueJobs('hullBell', hz);
}
/** Work for idle time, the most urgent first. It also runs before the first tap, while the title waits. */
const todo: Generator<void>[] = [plan()];
let idling = true;
/** Do it a few ms at once. */
function prerender(): void {
  const idle = (cb: (left: () => number) => void): void => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback((d) => cb(() => d.timeRemaining()), { timeout: 500 });
    else setTimeout(() => cb(() => 0), 60);
  };
  const go = (left: () => number): void => {
    do {
      const jobs = todo[0];
      if (!jobs) {
        idling = false;
        return;
      }
      if (jobs.next().done) todo.splice(todo.indexOf(jobs), 1);
    } while (left() > 12);
    idle(go);
  };
  idling = true;
  idle(go);
}
function urgently(jobs: Generator<void>): void {
  todo.unshift(jobs);
  if (!idling) prerender();
}
/** He comes to a place of its own: its sounds are made ready. */
const ahead = (names: readonly CueName[], pitches: (n: CueName) => readonly number[]): void =>
  urgently((function* () {
    for (const n of names) for (const hz of pitches(n)) yield* cueJobs(n, hz);
  })());
export const prepareRound = (): void => ahead(ROUND, (n) => (n === 'lampTick' ? TICK_NOTES : [0]));
export const prepareDark = (): void => ahead(DARK, (n) => (n === 'lightOn' ? LIGHT_NOTES : n === 'darkPing' ? PING_NOTES : [0]));
if (typeof window !== 'undefined' && typeof document !== 'undefined') setTimeout(prerender, 1500);

/* ---------- playing ---------- */
const WET = { dry: 0.04, radio: 0.05, near: 0.11, voice: 0.15, mid: 0.33, far: 0.7 };
/** Made up in the sound itself for what a smaller share of room takes away, so that a cue keeps its loudness. */
const FILL = { dry: 1, radio: 1, near: 1.04, voice: 1, mid: 1.12, far: 1.4 };
type Wet = keyof typeof WET;
type Bus = 'world' | 'ui' | 'voice';
/** The radio Mira's voice comes over when Bolt is far from the ship: a small speaker's band (Hz), and what the cut took back. */
const RADIO = { low: 420, high: 2400, gain: 1.15 };
/** One gain per bus and wetness, made once, that feeds the dry input and the shared room; 'radio' has the small speaker behind it. */
const lanes = new Map<string, GainNode>();
function lane(ctx: BaseAudioContext, bus: Bus, wet: Wet): GainNode {
  const k = bus + wet;
  let g = lanes.get(k);
  if (!g) {
    g = ctx.createGain();
    g.gain.value = FILL[wet];
    let out = g;
    if (wet === 'radio') {
      const hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = RADIO.low;
      lp.type = 'lowpass';
      lp.frequency.value = RADIO.high;
      out = ctx.createGain();
      out.gain.value = RADIO.gain;
      g.connect(hp).connect(lp).connect(out);
    }
    out.connect((bus === 'world' ? worldIn() : bus === 'ui' ? cueIn() : voiceIn())!);
    const s = ctx.createGain();
    s.gain.value = WET[wet];
    out.connect(s).connect(reverbIn(bus === 'world' ? 'world' : 'sfx')!);
    lanes.set(k, g);
  }
  return g;
}

/** One-shots sounding now; beyond the limit new ones are dropped (nobody hears the sixteenth). */
let sounding = 0;
const MAX = 14;
interface Shot {
  src: AudioBufferSourceNode;
  gain: GainNode;
}
function shoot(ctx: BaseAudioContext, b: AudioBuffer, to: AudioNode, level: number, rate: number, pan: number, at: number, loop = false): Shot {
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = b;
  src.loop = loop;
  src.playbackRate.value = rate;
  gain.gain.value = level;
  src.connect(gain);
  let last: AudioNode = gain;
  if (pan && typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    last = gain.connect(p);
  }
  last.connect(to);
  sounding++;
  src.onended = () => {
    sounding--;
    last.disconnect();
  };
  src.start(ctx.currentTime + at);
  return { src, gain };
}

export interface CueOpts {
  /** 0..1, on top of the cue's own level. */
  level?: number;
  /** -1 left .. 1 right. */
  pan?: number;
  /** For pitched cues: Hz, from the shared scale. */
  hz?: number;
  /** Seconds from now. */
  at?: number;
}
/** Parts of a scene sounding now (the crash, the alarm...): hush() can stop them. */
const staged = new Set<Shot>();
function stage(s: Shot): void {
  const done = s.src.onended;
  staged.add(s);
  s.src.onended = (e) => {
    staged.delete(s);
    done?.call(s.src, e);
  };
}
const lastPick = new Map<string, number>();
/** Told of every named sound, also of those nobody hears (the debug hooks write them down). */
export const onCue: ((name: CueName, o: CueOpts) => void)[] = [];
/** The same for the sounds that last, and for the voices: the function's name and what it was called with. */
export const onLong: ((name: string, args: readonly unknown[]) => void)[] = [];
const told = (name: string, ...args: unknown[]): void => onLong.forEach((f) => f(name, args));
/** Play a named sound. */
export function cue(name: CueName, o: CueOpts = {}): void {
  for (const f of onCue) f(name, o);
  const D = DEFS[name], ctx = live(D.must);
  if (!ctx || (sounding >= MAX && !D.must)) return;
  const n = D.n ?? 1, hz = o.hz ?? 0;
  let i = Math.floor(Math.random() * n);
  if (n > 1 && i === lastPick.get(name)) i = (i + 1) % n;
  lastPick.set(name, i);
  const b = bufferOf(ctx, keyOf(name, i, hz), (r) => D.make(r, hz, i));
  const rate = 2 ** (((D.vary ?? 5) * (Math.random() * 2 - 1)) / 1200), lev = D.level * (o.level ?? 1) * (D.n ? 0.85 + 0.3 * Math.random() : 1);
  const s = shoot(ctx, b, lane(ctx, D.ui ? 'ui' : 'world', D.wet ?? 'dry'), lev, rate, o.pan ?? 0, o.at ?? 0);
  if (D.must) stage(s);
}

/* ---------- puzzle sounds that carry a value ---------- */
const saidPing = unsaid(), saidSignal = unsaid();
const clock = (): number => audio.ctx?.currentTime ?? 0;
/** Puzzle 1: the clearer the photo (0..1), the higher and purer. A note that repeats fades back; a new one is heard in full. */
export function photoPing(clarity: number, most = 1): void {
  const hz = snap(240 + 560 * clarity), level = Math.min(most, sayAgain(saidPing, hz, clock(), 0.35));
  cue('ping', { hz, level });
  if (clarity < 0.95) cue('pingNoise', { level: (1 - clarity) * level });
}
const SIGNAL = ['D5', 'E5', 'F#5', 'A5', 'B5', 'D6'].map(note);
/**
 * Puzzle 2 signal: a clear drop, higher with nearness (0..1), or the muffled echo. Panned toward the source. Softer the nearer
 * (there it is high and fast) and with every repeat, until the kind, the note or the direction changes. `from` is the pan
 * without the echo's wavering; `most` limits the level.
 */
export function sigBeep(pan: number, clear: boolean, prox: number, from = pan, most = 1): void {
  const hz = clear ? SIGNAL[Math.max(0, Math.min(5, Math.round(prox * 5)))] : 0;
  const level = Math.min(most, sayAgain(saidSignal, hz, clock(), clear ? 0.6 : 0.35, from, 3));
  if (clear) cue('sigClear', { pan, hz, level: level * (1 - 0.4 * prox) });
  else cue('sigDull', { pan, level });
}
/** Puzzle 3, while time runs: the tick follows the sun's height (degrees). */
export function waitTick(el: number): void {
  cue('waitTick', { hz: snap(440 + Math.max(0, el) * 11) });
}
/** The test fire's countdown; the last number is higher. */
export function countdown(last: boolean): void {
  cue('count', { hz: note(last ? 'D5' : 'A4') });
}

/* ---------- the voices ---------- */
const VOICE_LEVEL = [0.127, 0.107, 0.093, 0.105];
const lines: Record<VoiceName, Prosody> = { mira: newProsody(), yui: newProsody(), ship: newProsody() };
/** How much of the last syllable must have passed before the next: fast typing murmurs, it does not rattle. */
const SPACING = 0.088;
/** Mira's levels whose syllables are kept: how she speaks now, and how she will after the part in Bolt's hands. */
let voiceNow = -1, voiceNext = -1;
const pitchOf = (V: { range: readonly number[] }, deg: number): number => V.range[deg < 2 ? 0 : deg < 4 ? 2 : 3];
const syllableKey = (who: VoiceName, L: number, vowel: Vowel, onset: Onset, base: number, ending: string, take: number): string => `v${who}${L}${vowel}${onset}${Math.round(base)}${ending}${take}`;
/** Broken levels sound a little different each time. */
const takes = (L: number): number => (L < 2 ? 2 : 1);
/** All her plain syllables of a level; stops when that level is no longer wanted. The few sentence endings are made when needed. */
function* voiceJobs(L: number): Generator<void> {
  const V = VOICES.mira;
  for (let take = 0; take < takes(L); take++)
    for (const deg of [2, 4, 0])
      for (const vowel of ['a', 'i', 'u', 'e', 'o', 'n'] as const)
        for (const onset of ['open', 'tap', 'breath'] as const) {
          if (L !== voiceNow && L !== voiceNext) return;
          const hz = pitchOf(V, deg);
          yield* job(syllableKey('mira', L, vowel, onset, hz, '', take), (r) => renderSyllable({ voice: 'mira', level: L, vowel, onset, hz, bend: 1 }, r));
          yield;
        }
}
/** Which voice levels to have ready (made in idle time); the others are forgotten. Safe to call every frame. */
export function prepareVoice(now: number, next = now): void {
  if (now === voiceNow && next === voiceNext) return;
  const had = [voiceNow, voiceNext];
  voiceNow = now;
  voiceNext = next;
  for (const k of bank.keys()) if (k.startsWith('vmira') && !k.startsWith('vmira' + now) && !k.startsWith('vmira' + next)) bank.delete(k);
  for (const L of new Set([next, now])) if (!had.includes(L)) urgently(voiceJobs(L));
}

/** When a syllable last sounded (context time). */
let sang = -9;
/** Her voice is heard now, or was a moment ago: what the music makes room for. The dots and pauses of a line are silent. */
export const voiceSounding = (): boolean => !!audio.ctx && audio.ctx.currentTime - sang < 0.6;

/**
 * One typed character. `mlv` is Mira's voice level (0..3). `next` (optional) is the character that follows: with it the last
 * syllable itself falls at 。 and rises at ？; without it a small tail does.
 */
export function blip(ch: string, mlv: number, who: VoiceName = 'mira', next = ''): void {
  told('blip', ch, mlv, who, next);
  const ctx = live();
  if (!ctx) return;
  const V = VOICES[who], p = lines[who], now = ctx.currentTime, L = who === 'mira' ? Math.max(0, Math.min(3, Math.floor(mlv))) : 3;
  const to = lane(ctx, 'voice', speech.place === 'near' ? 'voice' : 'radio'), level = VOICE_LEVEL[L];
  if ((L < 1 || who === 'ship') && 'ザッ'.includes(ch)) {
    shoot(ctx, bufferOf(ctx, 'crackle' + Math.floor(Math.random() * 4), renderCrackle), to, 0.04, 0.9 + 0.2 * Math.random(), 0, 0);
    return;
  }
  if (who === 'mira' && L !== voiceNow) prepareVoice(L);
  const tail = endingAt(who, ch) !== '' && now - p.heard < 0.35;
  if (isSilent(ch) && !tail) return;
  if (!tail && now - p.last < SPACING) return;
  const ending = endingAt(who, tail ? ch : next);
  const [vowel, onset] = tail ? (['n', 'open'] as const) : syllableOf(ch);
  // two rendered pitches cover the range; the playback rate does the rest, within a few semitones
  const deg = nextDegree(p, now, V.range.length, ending, Math.random), hz = V.range[deg], base = pitchOf(V, deg);
  const bend = bendOf(ending), take = Math.floor(Math.random() * takes(L));
  const b = bufferOf(ctx, syllableKey(who, L, vowel, onset, base, ending, take), (r) => renderSyllable({ voice: who, level: L, vowel, onset, hz: base, bend }, r));
  const soft = (tail ? 0.6 : 1) * (now - p.heard < 0.12 ? 0.62 + 0.38 * Math.random() : 0.85 + 0.15 * Math.random());
  shoot(ctx, b, to, level * soft, (hz / base) * 2 ** ((who === 'ship' ? 0 : Math.random() * 24 - 12) / 1200), 0, 0);
  sang = now;
  if (!tail && ending === '') p.heard = now;
  else p.heard = -9; // the ending has been sung
  if ((L === 0 || speech.place === 'edge') && Math.random() < 0.3) shoot(ctx, bufferOf(ctx, 'crackle' + Math.floor(Math.random() * 4), renderCrackle), to, 0.012, 1, 0, 0.03);
}

/** One block of words in a machine's voice (CONTROL): the ship's one note, every syllable as loud and as long as the next. All of them are laid out at once, so that a slow picture cannot make them stumble. */
export function monotone(block: string): void {
  told('monotone', block);
  const ctx = live();
  if (!ctx) return;
  const V = VOICES.ship, hz = V.range[0]!, to = lane(ctx, 'voice', speech.place === 'near' ? 'voice' : 'radio');
  beatsOf(block).forEach((s, i) => {
    const at = (i * CONTROL.letter) / 1000;
    if (s) shoot(ctx, bufferOf(ctx, syllableKey('ship', 3, s[0], s[1], hz, '', 0), (r) => renderSyllable({ voice: 'ship', level: 3, vowel: s[0], onset: s[1], hz, bend: 1 }, r)), to, VOICE_LEVEL[3]! * 0.8, 1, 0, at);
    else shoot(ctx, bufferOf(ctx, 'crackle' + (i % 4), renderCrackle), to, 0.04, 1, 0, at);
    sang = ctx.currentTime + at;
  });
}

/** A line from far away begins: the radio opens, a quarter as loud as the voice that follows. */
export function radioClick(): void {
  const ctx = live();
  if (ctx) shoot(ctx, bufferOf(ctx, 'radio', renderRadioClick), lane(ctx, 'voice', 'radio'), VOICE_LEVEL[2] / 4, 1, 0, 0);
}

/* ---------- sounds that last ---------- */
interface Held extends Shot {
  /** The low-pass over it, when it has one. */
  tone: AudioParam | null;
  end: (fade: number) => void;
}
function hold(ctx: BaseAudioContext, key: string, make: Make, wet: Wet, lowpass = 0): Held {
  const to = lane(ctx, 'world', wet);
  let into: AudioNode = to, f: BiquadFilterNode | null = null;
  if (lowpass) {
    f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 0.4;
    f.frequency.value = lowpass;
    f.connect(to);
    into = f;
  }
  const s = shoot(ctx, bufferOf(ctx, key, make), into, 0, 1, 0, 0, true), done = s.src.onended;
  s.src.onended = (e) => {
    done?.call(s.src, e);
    f?.disconnect();
  };
  return {
    ...s, tone: f ? f.frequency : null,
    end(fade) {
      const t = ctx.currentTime;
      s.gain.gain.cancelScheduledValues(t);
      s.gain.gain.setTargetAtTime(0, t, fade / 5);
      s.src.stop(t + fade * 1.6);
    },
  };
}

let rumbling: Held | null = null;
/** The ground comes nearer: grows over dur seconds until impact() cuts it. */
export function rumble(dur: number): void {
  told('rumble', dur);
  const ctx = live(true);
  if (!ctx) return;
  rumbling?.end(0.25);
  rumbling = hold(ctx, 'bed', bed, 'near', 260);
  const t = ctx.currentTime, g = rumbling.gain.gain;
  g.setValueAtTime(0.0001, t);
  g.linearRampToValueAtTime(0.02, t + 0.25);
  g.exponentialRampToValueAtTime(0.2, t + dur);
  rumbling.tone!.setValueAtTime(260, t);
  rumbling.tone!.linearRampToValueAtTime(520, t + dur);
}
/** Her engine from within and through the soil: a low rumble that follows its strength, [second, 0..1] after another, over a low D that is felt more than heard. `level`: how near. */
export function burning(rows: readonly (readonly number[])[], level = 1): void {
  told('burning', rows, level);
  const ctx = live(true);
  if (!ctx || !rows.length) return;
  const h = hold(ctx, 'bed', bed, 'near', 120), t = ctx.currentTime + 0.02, g = h.gain.gain, f = h.tone!, end = rows[rows.length - 1]![0]!;
  const o = ctx.createOscillator(), v = ctx.createGain();
  o.frequency.value = note('D3') / 2;
  g.setValueAtTime(0, t);
  v.gain.setValueAtTime(0, t);
  f.setValueAtTime(120, t);
  for (const [at, k] of rows as readonly [number, number][]) {
    const when = t + at + 0.03;
    g.linearRampToValueAtTime(0.15 * level * k, when);
    v.gain.linearRampToValueAtTime(0.055 * level * k, when);
    f.linearRampToValueAtTime(120 + 210 * k, when);
  }
  g.linearRampToValueAtTime(0, t + end + 0.15);
  v.gain.linearRampToValueAtTime(0, t + end + 0.15);
  h.src.stop(t + end + 0.4);
  stage(h);
  fifth.push(v.gain);
  o.connect(v).connect(lane(ctx, 'world', 'near'));
  o.onended = () => v.disconnect();
  o.start(t);
  o.stop(t + end + 0.4);
}
/** She drags over the soil for `secs`: a low grinding that trembles and gets slower. */
export function dragging(secs: number): void {
  told('dragging', secs);
  const ctx = live(true);
  if (!ctx) return;
  const h = hold(ctx, 'bed', bed, 'near', 420), t = ctx.currentTime, g = h.gain.gain, r = mulberry32(17);
  g.setValueAtTime(0, t);
  for (let at = 0.05; at < secs; at += 0.07 + 0.06 * r()) g.linearRampToValueAtTime((0.05 + 0.06 * r()) * (1 - 0.45 * (at / secs)), t + at);
  g.linearRampToValueAtTime(0, t + secs + 0.12);
  h.tone!.setValueAtTime(440, t);
  h.tone!.linearRampToValueAtTime(230, t + secs);
  h.src.stop(t + secs + 0.3);
  stage(h);
}
/** Stop what a scene left sounding (the opening was skipped, the game starts anew). */
export function hush(): void {
  const t = audio.ctx?.currentTime ?? 0;
  for (const s of staged) {
    s.gain.gain.cancelScheduledValues(t);
    s.gain.gain.setTargetAtTime(0, t, 0.05);
    s.src.stop(t + 0.35);
  }
  for (const g of fifth.splice(0)) (g.cancelScheduledValues(t), g.setTargetAtTime(0, t, 0.08));
  rumbling?.end(0.25);
  rumbling = null;
  endLampChord(0.6);
}
/** The crash. */
export function impact(): void {
  rumbling?.end(0.05);
  rumbling = null;
  cue('crash');
}

/** The low fifth under the fire that burns last. */
const fifth: AudioParam[] = [];
/** The test fire: a deep breath of fire that swells, holds and dies, over a low fifth (D and A) that is felt more than heard. */
export function roar(dur: number): void {
  told('roar', dur);
  const ctx = live(true);
  if (!ctx) return;
  const h = hold(ctx, 'bed', bed, 'mid', 160), t = ctx.currentTime, g = h.gain.gain, f = h.tone!;
  g.setValueAtTime(0.0001, t);
  g.exponentialRampToValueAtTime(0.15, t + 0.45);
  g.setTargetAtTime(0.115, t + 0.6, 1.2);
  g.setTargetAtTime(0, t + dur - 0.4, 0.45);
  f.setValueAtTime(160, t);
  f.exponentialRampToValueAtTime(620, t + 0.5);
  f.setTargetAtTime(330, t + 0.8, 1.3);
  h.src.stop(t + dur + 2.6);
  fifth.length = 0;
  for (const [n, a] of [['D3', 0.036], ['A3', 0.02]] as const) {
    const o = ctx.createOscillator(), v = ctx.createGain();
    fifth.push(v.gain);
    o.frequency.value = note(n);
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(a, t + 0.8);
    v.gain.setTargetAtTime(0, t + dur - 0.5, 0.5);
    o.connect(v).connect(lane(ctx, 'world', 'mid'));
    o.onended = () => v.disconnect();
    o.start(t);
    o.stop(t + dur + 2.6);
  }
}

/** The living ship in a memory: one very quiet voice for each lit lamp, low ones first. */
const LAMP_VOICES = ['D3', 'A3', 'D4', 'E4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5', 'B5'];
let chord: { o: OscillatorNode; g: GainNode }[] = [];
/** The chord of twelve lamps, or only its `voices` lowest, swells out of the silence over `secs`. */
export function lampChord(secs: number, voices = LAMP_VOICES.length): void {
  const ctx = live(true);
  if (!ctx) return;
  endLampChord(0.3);
  told('lampChord', secs, voices);
  const t = ctx.currentTime, to = lane(ctx, 'world', 'mid');
  chord = LAMP_VOICES.slice(0, voices).map((n, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), hz = note(n);
    o.frequency.value = hz * 2 ** ((((i * 5) % 7) - 3) / 1200);
    g.gain.value = 0; // a voice that is cut off in the moment it begins must not stand at 1
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.0048 * Math.min(1.4, (330 / hz) ** 0.7), t + secs * (0.5 + (0.5 * i) / 11));
    o.connect(g).connect(to);
    o.onended = () => g.disconnect();
    o.start(t);
    return { o, g };
  });
}
/** Lamps went out: only the `left` lowest voices stay. */
export function lampChordLeft(left: number, fade = 0.7): void {
  told('lampChordLeft', left, fade);
  const t = audio.ctx?.currentTime ?? 0;
  for (const { o, g } of chord.splice(Math.max(0, left))) {
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(0, t, fade / 4);
    o.stop(t + fade * 1.6);
  }
}
export function endLampChord(fade: number): void {
  lampChordLeft(0, fade);
}

/** The still tone of a place: fifths, each of two voices that beat slowly against each other; level 0 (gone) .. 1, reached over `secs`. */
type Voice = readonly [name: string, octave: number, most: number];
/** The tones of all places, and the level each is wanted at. While a memory is watched they are held at nothing. */
const tones = { held: false, all: [] as { want: number; set(level: number, secs: number): void }[] };
/** A movie is watched in between: the tone of the place goes for so long; what it returns brings it back as it is wanted by then. */
export function holdTones(secs = 0.8): () => void {
  tones.held = true;
  for (const t of tones.all) if (t.want > 0) t.set(0, secs);
  return () => {
    tones.held = false;
    for (const t of tones.all) if (t.want > 0) t.set(t.want, 3);
  };
}
/** No place has a tone any more. */
export function endTones(secs = 0.6): void {
  tones.held = false;
  for (const t of tones.all) {
    if (t.want > 0) t.set(0, secs);
    t.want = 0;
  }
}
const stillTone = (name: string, voices: readonly Voice[], send: 'dry' | 'far', beat: number, more: number): ((level: number, secs: number) => void) => {
  let on: { o: OscillatorNode; g: GainNode; most: number }[] = [];
  const set = (level: number, secs: number): void => {
    const ctx = live(true);
    if (!ctx) return;
    told(name, level, secs);
    const t = ctx.currentTime, to = lane(ctx, 'world', send);
    if (level > 0 && !on.length)
      on = voices.flatMap(([n, k, most], i) => [-1, 1].map((side) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = note(n) * k + side * (beat + more * i);
        g.gain.value = 0; // no event: the ramp below begins with taking all events away
        o.connect(g).connect(to);
        o.onended = () => g.disconnect();
        o.start(t);
        return { o, g, most };
      }));
    for (const { g, most } of on) {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(most * level * 0.5, t, secs / 3);
    }
    if (level > 0) return;
    for (const { o } of on) o.stop(t + secs * 2);
    on = [];
  };
  const tone = { want: 0, set };
  tones.all.push(tone);
  return (level, secs) => {
    tone.want = level;
    if (!tones.held) set(level, secs);
  };
};
/** The round room and its lamp: soft fifths. One notices them when they stop. */
export const roomTone = stillTone('roomTone', [['A3', 0.5, 0.006], ['E3', 1, 0.003], ['A3', 1, 0.0022], ['B4', 1, 0.0007]], 'dry', 0.06, 0.02);
/** The floor of the crater: so far down that one hears it only when all else is still, with a swell of six to ten seconds. */
export const craterTone = stillTone('craterTone', [['D3', 0.5, 0.011], ['A3', 0.5, 0.008], ['D3', 1, 0.0042], ['A3', 1, 0.0026], ['E4', 1, 0.0009]], 'far', 0.045, 0.012);

/** The view drawing back out of Bolt's eyes: one long quiet breath. */
export function swoosh(dur: number): void {
  const ctx = live(true);
  if (!ctx) return;
  const h = hold(ctx, 'bed', bed, 'mid', 240);
  stage(h);
  const t = ctx.currentTime, g = h.gain.gain, f = h.tone!;
  g.setValueAtTime(0, t);
  g.linearRampToValueAtTime(0.045, t + dur * 0.45);
  g.linearRampToValueAtTime(0, t + dur);
  f.setValueAtTime(240, t);
  f.exponentialRampToValueAtTime(850, t + dur * 0.5);
  f.exponentialRampToValueAtTime(260, t + dur);
  h.src.stop(t + dur + 0.05);
}
