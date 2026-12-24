// All sound is synthesised with Web Audio: blips for Mira's voice, tones, noise bursts, and the opening's sounds.
// The layers that run all the time (hum, motors, arc) and the master chain are in ambience.ts.
import { cueOut, radioOut, setAmbienceMuted, startAmbience } from './ambience';

/** Audio context, a shared white-noise buffer, and the player's mute choice (kept in localStorage 'lw-muted'). */
export const audio = {
  ctx: null as AudioContext | null,
  noise: null as AudioBuffer | null,
  muted: false,
};
const MUTE_KEY = 'lw-muted';
try {
  audio.muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  /* storage blocked */
}

/** Create or resume the audio context. Call from a user gesture. */
export function audioInit(): void {
  try {
    if (!audio.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const AC = new Ctor();
      audio.ctx = AC;
      audio.noise = AC.createBuffer(1, AC.sampleRate * 0.15, AC.sampleRate);
      const d = audio.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (!audio.muted && audio.ctx.state !== 'running') void audio.ctx.resume().catch(() => undefined);
    setAmbienceMuted(audio.muted);
    startAmbience(audio.ctx);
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

/** The context and noise buffer when sound may play, else null. */
function live(): { AC: AudioContext; noise: AudioBuffer } | null {
  if (!audio.ctx || audio.muted || !audio.noise) return null;
  return { AC: audio.ctx, noise: audio.noise };
}

export function noiseBurst(freq: number, gain: number, dur: number, to?: AudioNode): void {
  const L = live();
  if (!L) return;
  const { AC } = L, t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = L.noise;
  f.type = 'bandpass';
  f.frequency.value = freq;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(to ?? cueOut(AC));
  s.start(t);
  s.stop(t + dur);
}

export function tone(freq: number, type: OscillatorType, gain: number, dur: number, to?: AudioNode): void {
  const L = live();
  if (!L) return;
  const { AC } = L, t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(to ?? cueOut(AC));
  o.start(t);
  o.stop(t + dur + 0.02);
}

/**
 * One character of Mira's voice. `mlv` is her voice level (0..3): a square-wave chirp at first,
 * then sawtooth, then a softer, lower triangle once she speaks in sentences. Static (ザ, ッ) crackles until level 1.
 */
export function blip(ch: string, mlv: number): void {
  if ('…、。 　？'.includes(ch)) return;
  const L = live();
  if (!L) return;
  const radio = radioOut(L.AC, mlv);
  if ('ザッ'.includes(ch) && mlv < 1) {
    noiseBurst(1800, 0.05, 0.08, radio);
    return;
  }
  tone((mlv >= 2 ? 430 : 520) + ((ch.charCodeAt(0) * 37) % 9) * 26, mlv === 0 ? 'square' : mlv === 1 ? 'sawtooth' : 'triangle', mlv >= 2 ? 0.07 : 0.035, 0.065, radio);
}

/** Puzzle 2 signal beep: clear (sine, rising with nearness) or muffled (triangle through a low-pass, with hiss). Panned toward the source. */
export function sigBeep(pan: number, clear: boolean, prox: number): void {
  const L = live();
  if (!L) return;
  const { AC } = L, t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter();
  const pn = typeof AC.createStereoPanner === 'function' ? AC.createStereoPanner() : null;
  o.type = clear ? 'sine' : 'triangle';
  o.frequency.value = clear ? 820 + prox * 360 : 500;
  f.type = 'lowpass';
  f.frequency.value = clear ? 7000 : 650;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(clear ? 0.07 : 0.04, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (clear ? 0.2 : 0.34));
  o.connect(f).connect(g);
  if (pn) {
    pn.pan.value = pan;
    g.connect(pn).connect(cueOut(AC));
  } else g.connect(cueOut(AC));
  o.start(t);
  o.stop(t + 0.4);
  if (!clear) {
    const s2 = AC.createBufferSource(), f2 = AC.createBiquadFilter(), g2 = AC.createGain();
    s2.buffer = L.noise;
    f2.type = 'bandpass';
    f2.frequency.value = 900;
    g2.gain.setValueAtTime(0.03, t);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    s2.connect(f2).connect(g2);
    if (pn) g2.connect(pn);
    else g2.connect(cueOut(AC));
    s2.start(t);
    s2.stop(t + 0.26);
  }
}

/** The test-fire roar: filtered noise that swells, holds and dies, over a low hum. */
export function roar(dur: number): void {
  const L = live();
  if (!L) return;
  const { AC } = L, t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = L.noise;
  s.loop = true;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(160, t);
  f.frequency.exponentialRampToValueAtTime(950, t + 0.4);
  f.frequency.exponentialRampToValueAtTime(380, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.42, t + 0.3);
  g.gain.setValueAtTime(0.42, t + dur - 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.7);
  s.connect(f).connect(g).connect(cueOut(AC));
  s.start(t);
  s.stop(t + dur + 0.8);
  tone(46, 'sine', 0.3, dur);
}

/* ---------- the opening ---------- */
let rumbleNode: { s: AudioBufferSourceNode; g: GainNode } | null = null;

/** Five two-tone alarm beeps. */
export function alarm(): void {
  for (let i = 0; i < 5; i++)
    setTimeout(() => {
      tone(880, 'square', 0.045, 0.17);
      setTimeout(() => tone(660, 'square', 0.045, 0.17), 210);
    }, i * 520);
}

/** A low rumble that grows over dur seconds until impact() cuts it. */
export function rumble(dur: number): void {
  const L = live();
  if (!L) return;
  const { AC } = L, t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = L.noise;
  s.loop = true;
  f.type = 'lowpass';
  f.frequency.value = 140;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.35, t + dur);
  s.connect(f).connect(g).connect(cueOut(AC));
  s.start(t);
  rumbleNode = { s, g };
}

/** The crash. */
export function impact(): void {
  if (rumbleNode) {
    try {
      rumbleNode.s.stop();
    } catch {
      /* already stopped */
    }
    rumbleNode = null;
  }
  noiseBurst(90, 0.7, 1.8);
  noiseBurst(500, 0.3, 0.7);
  tone(52, 'sine', 0.35, 1.4);
}

/** Power coming back: a rising sawtooth. */
export function powerOn(): void {
  const L = live();
  if (!L) return;
  const { AC } = L, t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(90, t);
  o.frequency.exponentialRampToValueAtTime(520, t + 0.9);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.04, t + 0.1);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
  o.connect(g).connect(cueOut(AC));
  o.start(t);
  o.stop(t + 1.2);
}

/** A soft ten-second chord when Bolt first sees the Earth. */
export function pad(): void {
  const L = live();
  if (!L) return;
  const { AC } = L, t = AC.currentTime;
  [220, 277.18, 329.63, 493.88, 659.25].forEach((f, i) => {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = i < 3 ? 'triangle' : 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(i < 3 ? 0.03 : 0.016, t + 2.2);
    g.gain.setValueAtTime(i < 3 ? 0.03 : 0.016, t + 6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 10);
    o.connect(g).connect(cueOut(AC));
    o.start(t);
    o.stop(t + 10.2);
  });
}

export function chime(i: number): void {
  tone([880, 1046.5, 1318.5, 1174.7][i % 4], 'sine', 0.05, 0.6);
}

/** Air rushing past as the camera pulls out of Bolt's eyes. */
export function swoosh(dur: number): void {
  const L = live();
  if (!L) return;
  const { AC } = L, t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = L.noise;
  s.loop = true;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(260, t);
  f.frequency.exponentialRampToValueAtTime(1100, t + dur * 0.55);
  f.frequency.exponentialRampToValueAtTime(320, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05, t + dur * 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(cueOut(AC));
  s.start(t);
  s.stop(t + dur + 0.05);
}
