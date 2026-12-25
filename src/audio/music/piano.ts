// The instrument: sixteen recorded notes of a soft upright piano (art/audio/piano.py), one every four semitones from A1.
import { AUDIO } from '../../assets/manifest';
import { DAMP, type Press } from './score';

const FIRST = 33, STEP = 4;
/** Decoded at the files' own rate: about 14 MB for the whole piano instead of 21 MB at 48 kHz. */
const RATE = 32000;
/** Level of a full touch (1.0) before the mixer. */
const LEVEL = 0.415;
/** Share sent to the long dark room. */
const ROOM = 0.6;

interface Sample {
  buffer: AudioBuffer;
  /** Seconds of silence in front (MP3 decoders differ in how much they leave). */
  lead: number;
}
export type Piano = ReadonlyMap<number, Sample>;

async function bytes(url: string): Promise<ArrayBuffer> {
  if (!url.startsWith('data:')) return (await fetch(url)).arrayBuffer();
  // Single-file build: a strict page policy refuses fetch(data:).
  const bin = atob(url.slice(url.indexOf(',') + 1)), b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return b.buffer;
}

function lead(b: AudioBuffer): number {
  const d = b.getChannelData(0), n = Math.min(d.length, Math.round(0.3 * b.sampleRate));
  let i = 0;
  while (i < n && Math.abs(d[i]) < 0.003) i++;
  return i < n ? Math.max(0, i / b.sampleRate - 0.003) : 0;
}

/** Load the notes one after the other, so that no moment is long. */
export async function loadPiano(ctx: BaseAudioContext): Promise<Piano> {
  let decoder: BaseAudioContext = ctx;
  try {
    decoder = new OfflineAudioContext(1, 1, RATE);
  } catch {
    /* rate not supported: decode at the context's rate */
  }
  const piano = new Map<number, Sample>();
  for (const [name, url] of Object.entries<string>(AUDIO)) {
    const m = /^p(\d+)$/.exec(name);
    if (!m) continue;
    const buffer = await decoder.decodeAudioData(await bytes(url));
    piano.set(Number(m[1]), { buffer, lead: lead(buffer) });
  }
  return piano;
}

/** The nearest recorded note. */
function sampleFor(midi: number): number {
  return FIRST + STEP * Math.min(15, Math.max(0, Math.round((midi - FIRST) / STEP)));
}

/** What is sounding or about to; stop() fades it all. */
export interface Performance {
  stop(fade: number): void;
}

/**
 * Put a performance on the clock of `ctx`, starting at `t0`. All notes are scheduled at once: if the context sleeps (hidden
 * page, mute), they wait with it. Each voice frees its nodes when it ends.
 */
export function play(ctx: BaseAudioContext, piano: Piano, notes: readonly Press[], t0: number, dry: AudioNode, wet: AudioNode | null): Performance {
  const out = ctx.createGain(), send = ctx.createGain();
  send.gain.value = ROOM;
  out.connect(dry);
  if (wet) out.connect(send).connect(wet);
  const live = new Set<AudioBufferSourceNode>();
  const done = (): void => {
    if (live.size) return;
    out.disconnect();
    send.disconnect();
  };
  for (const n of notes) {
    const key = sampleFor(n.midi), s = piano.get(key);
    if (!s) continue;
    const at = t0 + n.at, rate = Math.pow(2, (n.midi - key) / 12);
    const src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner();
    src.buffer = s.buffer;
    src.playbackRate.value = rate;
    // The softer the touch, the darker the note.
    tone.type = 'lowpass';
    tone.Q.value = 0.4;
    tone.frequency.value = 700 + 4600 * n.vel;
    // High notes are short and thin: a little more of them.
    const level = LEVEL * Math.pow(n.vel, 1.35) * (1 + 0.04 * Math.max(0, n.midi - 70));
    g.gain.setValueAtTime(level, at);
    const ends = at + (s.buffer.duration - s.lead) / rate, cut = t0 + n.end;
    if (cut < ends - 0.05) {
      // The damper: gone by `cut`.
      g.gain.setValueAtTime(level, Math.max(at, cut - DAMP));
      g.gain.setTargetAtTime(0, Math.max(at, cut - DAMP), DAMP / 6);
    }
    // As heard from the bench, a little: low strings left, high right.
    pan.pan.value = Math.max(-0.28, Math.min(0.28, (n.midi - 62) / 85));
    src.connect(tone).connect(g).connect(pan).connect(out);
    src.onended = () => {
      pan.disconnect();
      live.delete(src);
      done();
    };
    src.start(at, s.lead);
    src.stop(Math.min(ends, cut + 0.02));
    live.add(src);
  }
  return {
    stop(fade) {
      const t = ctx.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setTargetAtTime(0, t, fade / 5);
      for (const s of live) s.stop(t + fade);
    },
  };
}
