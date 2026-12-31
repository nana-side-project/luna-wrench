// The mixer: where every sound goes. Music, cues and Mira's voice each have an input; one dark room (reverbIn) is
// shared, so the piano and the cues stand in the same place. Nothing here makes sound by itself: with no input the
// output is digital silence. sfx.ts owns the AudioContext and the mute choice; the sliders are in volume.ts.
//
//   musicIn -> duck -> music volume ----------+
//   worldIn -> pause gate -+                  +-> bus -> limiter -> soft clip -> master volume -> mute -> out
//   cueIn, voiceIn --------+-> sfx volume ----+
//   reverbIn('music' | 'sfx') -> room --------+   (sends follow the same volumes, duck and gate)
// The room is one long impulse cut into four convolvers that follow each other: each is handed to the browser in a step of
// its own, where the whole would hold up a phone's picture.
import { mulberry32 } from '../core/math';
import { gainOf, onVolume } from './volume';

/** Peak level (linear) where the limiter starts, and the ceiling of the soft clip (-6 dBFS). */
const LIMIT_DB = -9, KNEE = 0.36, TOP = 0.5;
/** Music level while Mira speaks (-5 dB). */
const DUCK = 0.56;
/**
 * The room: seconds until it has fallen by 60 dB, the clean moment before it answers, and how much of its low middle (under
 * about 450 Hz, where notes pile up into a haze) is taken out. Its impulse ends just after the fall.
 */
const DECAY = 2.7, PRE_DELAY = 0.018, HAZE = 0.3;
const ROOM_SECONDS = 2.8, ROOM_PARTS = 4;

interface Mixer {
  ctx: BaseAudioContext;
  music: GainNode;
  musicSend: GainNode;
  cue: GainNode;
  world: GainNode;
  voice: GainNode;
  sfxSend: GainNode;
  worldSend: GainNode;
  /** The parts of the room in time; each after the first sits behind a delay. */
  room: ConvolverNode[];
  /** How much of each of them is heard. */
  roomGates: AudioParam[];
  /** Params that follow volume, duck, pause and mute. */
  musicGains: AudioParam[];
  duckGains: AudioParam[];
  sfxGains: AudioParam[];
  gateGains: AudioParam[];
  master: AudioParam;
  out: AudioParam;
}
let mx: Mixer | null = null;
let muted = false, paused = false, ducked = false;
let suspendTimer = 0;

/** The shared room is ready (it is made in small slices after startMixer, about half a second). */
export let roomReady: Promise<void> = Promise.resolve();

/** Move a parameter smoothly from wherever it is now. */
function glide(p: AudioParam, v: number, tau: number): void {
  const t = mx ? mx.ctx.currentTime : 0;
  p.cancelScheduledValues(t);
  p.setTargetAtTime(v, t, tau);
}

/** Straight up to KNEE, then bends towards TOP: nothing leaves above -6 dBFS at the default volume. */
export function softClip(n = 4097): Float32Array<ArrayBuffer> {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
    c[i] = a <= KNEE ? x : Math.sign(x) * (KNEE + (TOP - KNEE) * Math.tanh((a - KNEE) / (TOP - KNEE)));
  }
  return c;
}

/** A DynamicsCompressor adds make-up gain by itself (Web Audio spec); this takes it out again. */
export const makeUp = (thresholdDb: number, ratio: number): number => Math.pow(10, (0.6 * (-thresholdDb + thresholdDb / ratio)) / 20);

/** What the room's filters remember; all zero to begin with. */
interface RoomState {
  a: number;
  b: number;
  lo: number;
  haze: number;
}
/**
 * One slice of the room: after a clean 18 ms and a short soft onset, noise that fades over about 2.7 s (-60 dB) while its
 * highs die much sooner. No separate echoes, no metal: a dark hall with cloth on the walls. `st` carries the filter state
 * between slices.
 */
export function roomSlice(d: Float32Array, from: number, to: number, sr: number, rnd: () => number, st: RoomState): void {
  const T = d.length / sr, kh = 1 - Math.exp((-2 * Math.PI * 450) / sr);
  for (let i = from; i < to; i++) {
    const t = i / sr, k = 1 - Math.exp((-2 * Math.PI * (420 + 3000 * Math.exp(-t / 0.35))) / sr);
    st.a += k * (rnd() * 2 - 1 - st.a);
    st.b += k * (st.a - st.b);
    st.lo += 0.016 * (24000 / sr) * 2 * (st.b - st.lo); // takes out the boom under ~120 Hz
    const x = st.b - st.lo, u = Math.max(0, t - PRE_DELAY), late = Math.min(1, (T - t) / 0.6);
    st.haze += kh * (x - st.haze);
    d[i] = (x - HAZE * st.haze) * (1 - Math.exp(-u / 0.015)) * Math.exp((-6.9 * u) / DECAY) * late * late;
  }
}

/** Render the room off the hot path: slices of a few ms, then hand it to the convolver. */
async function makeRoom(m: Mixer): Promise<void> {
  const sr = m.ctx.sampleRate, size = partSize(sr), n = size * ROOM_PARTS, step = 12000, next = (): Promise<void> => new Promise((f) => setTimeout(f, 0));
  const parts = m.room.map(() => m.ctx.createBuffer(2, size, sr));
  for (let c = 0; c < 2; c++) {
    const d = new Float32Array(n), r = mulberry32(901 + c * 77), st = { a: 0, b: 0, lo: 0, haze: 0 };
    for (let i = 0; i < n; i += step) {
      roomSlice(d, i, Math.min(n, i + step), sr, r, st);
      await next();
    }
    let e = 0;
    for (let i = 0; i < n; i++) e += d[i] * d[i];
    const k = 1 / Math.sqrt(e); // unit energy: the wet sound is about as loud as what is sent in
    for (let i = 0; i < n; i++) d[i] *= k;
    parts.forEach((b, p) => b.getChannelData(c).set(d.subarray(p * size, (p + 1) * size)));
    await next();
  }
  for (let i = 0; i < ROOM_PARTS; i++) {
    m.room[i].normalize = false;
    m.room[i].buffer = parts[i];
    await next();
  }
}
/** Samples in one part of the room. */
const partSize = (sr: number): number => Math.round((ROOM_SECONDS * sr) / ROOM_PARTS);

function build(ctx: BaseAudioContext): Mixer {
  const gain = (v: number, to: AudioNode): GainNode => {
    const g = ctx.createGain();
    g.gain.value = v;
    g.connect(to);
    return g;
  };
  const out = gain(0, ctx.destination), master = gain(gainOf('master'), out);
  const clip = ctx.createWaveShaper();
  clip.curve = softClip();
  clip.connect(master);
  const limiter = ctx.createDynamicsCompressor(), ratio = 20;
  limiter.threshold.value = LIMIT_DB;
  limiter.knee.value = 0;
  limiter.ratio.value = ratio;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.25;
  limiter.connect(gain(1 / makeUp(LIMIT_DB, ratio), clip));
  const bus = gain(1, limiter);
  const roomIn = ctx.createGain(), part = partSize(ctx.sampleRate) / ctx.sampleRate;
  const gates = Array.from({ length: ROOM_PARTS }, () => gain(1, bus));
  const room = Array.from({ length: ROOM_PARTS }, (_, i) => {
    const c = ctx.createConvolver();
    if (i) {
      const wait = ctx.createDelay(part * ROOM_PARTS);
      wait.delayTime.value = part * i;
      roomIn.connect(wait).connect(c);
    } else roomIn.connect(c);
    c.connect(gates[i]!);
    return c;
  });

  const mv = gainOf('music'), sv = gainOf('sfx');
  const musicVol = gain(mv, bus), musicWet = gain(mv, roomIn), sfxVol = gain(sv, bus), sfxWet = gain(sv, roomIn);
  const music = gain(1, musicVol), musicSend = gain(1, musicWet);
  const world = gain(1, sfxVol), worldSend = gain(1, sfxWet);
  return {
    ctx, room, roomGates: gates.map((g) => g.gain), music, musicSend, world, worldSend,
    cue: gain(1, sfxVol), voice: gain(1, sfxVol), sfxSend: gain(1, sfxWet),
    musicGains: [musicVol.gain, musicWet.gain], duckGains: [music.gain, musicSend.gain],
    sfxGains: [sfxVol.gain, sfxWet.gain], gateGains: [world.gain, worldSend.gain],
    master: master.gain, out: out.gain,
  };
}

const each = (ps: AudioParam[], v: number, tau: number): void => {
  for (const p of ps) glide(p, v, tau);
};
function applyVolume(): void {
  if (!mx) return;
  each(mx.musicGains, gainOf('music'), 0.03);
  each(mx.sfxGains, gainOf('sfx'), 0.03);
  glide(mx.master, gainOf('master'), 0.03);
}

/** The context as a real-time one (an OfflineAudioContext in the checks has nothing to suspend). */
const realtime = (ctx: BaseAudioContext): AudioContext | null => (typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext ? null : (ctx as AudioContext));

/** Run or sleep the context to match the mute choice and page visibility, always fading first. */
function sync(): void {
  if (!mx) return;
  const ctx = realtime(mx.ctx);
  clearTimeout(suspendTimer);
  if (!muted && (!ctx || !document.hidden)) {
    // iOS may refuse this outside a gesture; the listeners in startMixer() try again on the next touch.
    // Not conditional on state: a suspend() may still be on its way.
    void ctx?.resume().catch(() => undefined);
    glide(mx.out, 1, 0.08);
  } else {
    glide(mx.out, 0, 0.02);
    if (ctx) suspendTimer = window.setTimeout(() => void ctx.suspend().catch(() => undefined), 160);
  }
}

/** Build the mixer on sfx.ts's context. Call inside the first tap; later calls do nothing. */
export function startMixer(ctx: BaseAudioContext): void {
  if (mx) return;
  try {
    mx = build(ctx);
  } catch {
    return; // no such nodes in this browser: the game runs silent
  }
  roomReady = makeRoom(mx).catch(() => undefined); // without the room everything still plays, only drier
  if (paused || still) mx.gateGains.forEach((p) => (p.value = 0));
  if (ducked || still) mx.duckGains.forEach((p) => (p.value = still ? 0 : DUCK));
  mx.roomGates.forEach((p, i) => (p.value = roomGate(i)));
  onVolume(applyVolume);
  const rt = realtime(ctx);
  if (rt) {
    document.addEventListener('visibilitychange', sync);
    // iOS stops the context for calls, Siri and so on; the next touch brings it back.
    const wake = (): void => {
      if (!muted && !document.hidden && rt.state !== 'running') sync();
    };
    for (const e of ['pointerup', 'touchend', 'keydown']) window.addEventListener(e, wake, { passive: true });
  }
  sync();
}

/** Music (dry). Dips while Mira speaks. */
export const musicIn = (): AudioNode | null => mx?.music ?? null;
/** Interface sounds: heard in the pause menu too. */
export const cueIn = (): AudioNode | null => mx?.cue ?? null;
/** Sounds of the world and of Bolt: they fade out while the game is paused. */
export const worldIn = (): AudioNode | null => mx?.world ?? null;
/** Mira's voice (dry). */
export const voiceIn = (): AudioNode | null => mx?.voice ?? null;
/** Send to the shared room. The default is the music's send; cues use 'sfx' (menu, voice) or 'world' (pauses with the game). */
export function reverbIn(from: 'music' | 'sfx' | 'world' = 'music'): AudioNode | null {
  if (!mx) return null;
  return from === 'music' ? mx.musicSend : from === 'sfx' ? mx.sfxSend : mx.worldSend;
}

/** Mira is speaking: the music dips a little and comes back slowly. Safe to call every frame. */
export function duck(on: boolean): void {
  if (on === ducked) return;
  ducked = on;
  if (mx && !still) each(mx.duckGains, on ? DUCK : 1, on ? 0.18 : 0.9);
}

/** Follow the mute button (fades, then sleeps) and wake the context when it should run. */
export function setMixerMuted(m: boolean): void {
  if (m === muted && (m || (mx?.ctx.state as string) === 'running')) return;
  muted = m;
  sync();
}

/** The pause menu or the rotate notice is up: the world goes quiet, music and menu sounds do not. Safe every frame. */
export function setMixerPaused(p: boolean): void {
  if (p === paused) return;
  paused = p;
  if (mx && !still) each(mx.gateGains, p ? 0 : 1, p ? 0.06 : 0.25);
}

let still = false, close = false;
/** How much of each part of the room is heard: nothing in a silence, and under low walls only its first beginning. */
const roomGate = (i: number): number => (still || (close && i > 0) ? 0 : 1);
/** Everything falls silent at once, music, world, and what still rang in the room; only her voice could be heard. Off: it all comes back over `secs`. */
export function setStill(on: boolean, secs = 0.1): void {
  if (on === still) return;
  still = on;
  if (!mx) return;
  each(mx.gateGains, on || paused ? 0 : 1, secs / 3);
  each(mx.duckGains, on ? 0 : ducked ? DUCK : 1, secs / 3);
  mx.roomGates.forEach((p, i) => glide(p, roomGate(i), secs / 3));
}
export const isStill = (): boolean => still;
/** A small room: its sound dies away within half a second or so. */
export function setCloseRoom(on: boolean): void {
  if (on === close) return;
  close = on;
  mx?.roomGates.forEach((p, i) => glide(p, roomGate(i), 0.2));
}
