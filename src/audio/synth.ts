// Small struck, blown and bubbling instruments, rendered into short mono buffers: soft mallets on wood, a finger on a
// hollow gourd, water drops, felt bells, dust. Pure maths (no Web Audio), so sfx.ts can render them in idle time
// before the first tap and the unit tests can run them. Rules for all of them: no onset faster than 4 ms, hardly
// anything above 2.5 kHz, tuned pitches in D major pentatonic (A4 = 440), every buffer starts and ends at zero.

/** Rate of the rendered buffers. Everything here lies far below its 12 kHz limit; half the work and memory of 48 kHz. */
export const SR = 24000;
export type Rnd = () => number;
const TAU = 2 * Math.PI;

/* ---------- the shared scale ---------- */
const STEPS: Record<string, number> = { D: -7, E: -5, 'F#': -3, A: 0, B: 2 };
/** 'F#4' to Hz; only the notes of the shared scale exist. */
export function note(name: string): number {
  const s = STEPS[name.slice(0, -1)];
  if (s === undefined) throw new Error('not in the scale: ' + name);
  return 440 * 2 ** ((s + 12 * (Number(name.slice(-1)) - 4)) / 12);
}
/** All notes of the scale from D3 to B6, rising. */
export const SCALE: readonly number[] = [3, 4, 5, 6].flatMap((o) => ['D', 'E', 'F#', 'A', 'B'].map((n) => note(n + o)));
/** The nearest note of the scale (so that sliding values, like nearness, climb in steps that fit the music). */
export function snap(hz: number): number {
  let best = SCALE[0];
  for (const f of SCALE) if (Math.abs(Math.log(f / hz)) < Math.abs(Math.log(best / hz))) best = f;
  return best;
}

/* ---------- building blocks: each adds into d at `at` seconds ---------- */
export const blank = (seconds: number): Float32Array => new Float32Array(Math.ceil(seconds * SR));
const start = (at: number): number => Math.max(0, Math.round(at * SR));
/** Raised-cosine onset. */
const rise = (i: number, n: number): number => (i >= n ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * i) / n));

/** One ringing partial: amplitude falls to 1/e in tau seconds. */
export function mode(d: Float32Array, at: number, hz: number, tau: number, amp: number, atk = 0.007): void {
  const o = start(at), n = Math.min(d.length - o, Math.ceil((tau * 8 + atk) * SR)), na = Math.ceil(Math.max(0.004, atk) * SR);
  const w = (TAU * hz) / SR, r = Math.exp(-1 / (tau * SR)), c = 2 * r * Math.cos(w), r2 = r * r;
  let y1 = -Math.sin(w) / r, y2 = -Math.sin(2 * w) / r2; // the two samples before 0 of r^i sin(wi)
  for (let i = 0; i < n; i++) {
    const y = c * y1 - r2 * y2;
    y2 = y1;
    y1 = y;
    d[o + i] += amp * rise(i, na) * y;
  }
}

/** A tone whose pitch slides from f0 to f1 (time constant tp): what makes a knock hollow or a drop wet. h2: second harmonic. */
export function glide(d: Float32Array, at: number, f0: number, f1: number, tp: number, tau: number, amp: number, atk = 0.007, h2 = 0): void {
  const o = start(at), n = Math.min(d.length - o, Math.ceil((tau * 8 + atk) * SR)), na = Math.ceil(Math.max(0.004, atk) * SR);
  const kp = Math.exp(-1 / (tp * SR)), ka = Math.exp(-1 / (tau * SR));
  let ph = 0, slide = f0 - f1, a = amp;
  for (let i = 0; i < n; i++) {
    ph += (TAU * (f1 + slide)) / SR;
    slide *= kp;
    a *= ka;
    d[o + i] += a * rise(i, na) * (Math.sin(ph) + h2 * Math.sin(2 * ph));
  }
}

/** A puff of soft noise between lo and hi Hz: swells over atk, holds, fades with tau. Peaks near amp whatever the band. */
export function puff(d: Float32Array, at: number, r: Rnd, lo: number, hi: number, atk: number, hold: number, tau: number, amp: number): void {
  const o = start(at), n = Math.min(d.length - o, Math.ceil((atk + hold + tau * 7) * SR)), na = Math.ceil(Math.max(0.004, atk) * SR), nh = na + hold * SR;
  const kh = 1 - Math.exp((-TAU * hi) / SR), kl = 1 - Math.exp((-TAU * lo) / SR), ka = Math.exp(-1 / (tau * SR));
  const g = amp * 1.1 * Math.sqrt(SR / (4 * hi)); // brings the filtered noise back to about the same level
  let a = 0, b = 0, l = 0, e = 1;
  for (let i = 0; i < n; i++) {
    a += kh * (r() * 2 - 1 - a);
    b += kh * (a - b);
    l += kl * (b - l);
    if (i > nh) e *= ka;
    d[o + i] += g * rise(i, na) * e * (b - l);
  }
}

/** Cut the inaudible end (below -66 dB), fade the last milliseconds to zero and scale to a peak of 1. */
export function finish(d: Float32Array, fade = 0.012): Float32Array {
  let p = 0, last = d.length;
  for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
  const nf = Math.ceil(fade * SR);
  while (last > nf && Math.abs(d[last - 1]) < p * 0.0005) last--;
  if (last < d.length) d = d.slice(0, last);
  for (let i = 0; i < Math.min(last, nf); i++) d[last - 1 - i] *= i / nf;
  if (p > 0) for (let i = 0; i < d.length; i++) d[i] /= p;
  return d;
}

/* ---------- instruments ---------- */
/** Soft mallet on a wooden bar. */
export function wood(d: Float32Array, at: number, hz: number, amp: number, r: Rnd, tau = 0.12): void {
  mode(d, at, hz, tau, amp);
  if (hz * 3.93 < 2600) mode(d, at, hz * 3.93, tau * 0.22, amp * 0.13);
  mode(d, at, hz * 2.02, tau * 0.4, amp * 0.1);
  puff(d, at, r, 150, 900, 0.004, 0, 0.008, amp * 0.14);
}
/** A fingertip on a hollow gourd: "pok", round and short. */
export function gourd(d: Float32Array, at: number, hz: number, amp: number, r: Rnd, tau = 0.055): void {
  glide(d, at, hz * 1.35, hz, 0.012, tau, amp, 0.007, 0.12);
  mode(d, at, hz * 2.6, tau * 0.4, amp * 0.08);
  puff(d, at, r, 200, 700, 0.004, 0, 0.007, amp * 0.1);
}
/** A drop falling into still water: the pitch curls up into the note. */
export function drop(d: Float32Array, at: number, hz: number, amp: number, tau = 0.06): void {
  glide(d, at, hz * 0.72, hz, 0.015, tau, amp, 0.007, 0.05);
}
/** A small bell under felt: a slow glow, not a ting. */
export function bell(d: Float32Array, at: number, hz: number, amp: number, tau = 0.45): void {
  mode(d, at, hz * 0.9993, tau, amp * 0.6, 0.009);
  mode(d, at, hz * 1.0007, tau * 0.8, amp * 0.4, 0.009);
  mode(d, at, hz * 2.003, tau * 0.4, amp * 0.16, 0.007);
  if (hz * 3 < 2600) mode(d, at, hz * 3.01, tau * 0.2, amp * 0.05, 0.006);
}
/** Moon dust giving way. */
export function dustPuff(d: Float32Array, at: number, r: Rnd, amp: number, hi = 520, tau = 0.035): void {
  puff(d, at, r, 130, hi, 0.009, 0.004, tau, amp);
}
/** Bolt's own small voice: a rounded hum, "mu" or "po"; bend is the pitch at the end over the pitch at the start. */
export function murmur(d: Float32Array, at: number, hz: number, dur: number, bend: number, amp: number): void {
  const o = start(at), n = Math.min(d.length - o, Math.round(dur * SR)), na = Math.round(0.018 * SR);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, open = Math.sin(Math.PI * Math.min(1, u * 1.3));
    ph += (TAU * hz * bend ** (u * u)) / SR;
    d[o + i] += amp * rise(i, na) * rise(n - i, n * 0.6) * (Math.sin(ph) + (0.12 + 0.3 * open) * Math.sin(2 * ph) + 0.1 * open * Math.sin(3 * ph));
  }
}

/** Soft dark noise that loops without a seam: the raw material of rumble, roar and swoosh. */
export function bedLoop(seconds: number, r: Rnd): Float32Array {
  const n = Math.round(seconds * SR), x = Math.round(0.25 * SR), t = blank(seconds + 0.25);
  puff(t, 0, r, 60, 900, 0.004, seconds + 1, 1, 1);
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = i / x; // the overhang fades out over the beginning (equal power)
    d[i] = i < x ? t[i] * Math.sin((k * Math.PI) / 2) + t[n + i] * Math.cos((k * Math.PI) / 2) : t[i];
  }
  let p = 0;
  for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(d[i]));
  for (let i = 0; i < n; i++) d[i] /= p;
  return d;
}

/** Welding as a glass of soda, or a sparkler far away: many tiny bubbles over a faint breath. Loops without a seam. */
export function* fizzLoop(seconds: number, r: Rnd): Generator<void, Float32Array> {
  const n = Math.round(seconds * SR), t = blank(seconds + 0.2);
  let pause = 0.4;
  for (let at = 0; at < seconds; at += 0.006 + 0.05 * r() * r()) {
    drop(t, at, 620 + 1500 * r() * r(), 0.12 + 0.5 * r() * r(), 0.005 + 0.012 * r());
    if (at > pause) {
      pause += 0.4;
      yield;
    }
  }
  const d = bedLoop(seconds, r);
  yield;
  for (let i = 0; i < n; i++) d[i] = d[i] * 0.16 + t[i];
  for (let i = n; i < t.length; i++) d[i - n] += t[i];
  let p = 0;
  for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(d[i]));
  for (let i = 0; i < n; i++) d[i] /= p;
  return d;
}
