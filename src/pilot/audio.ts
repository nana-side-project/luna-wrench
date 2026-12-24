// All pilot sound, synthesised with Web Audio (no samples). The Moon has no air, so everything is heard the way Bolt
// hears it: through his own body, in a small metal room. Noise-like layers are pre-rendered into short loops at start,
// so the running graph stays small enough for a phone and needs no timers.

/** Mix levels, linear. Tuned together with the limiter: ambience about -23 LUFS, full welding about -17 LUFS. */
const LEVEL = { hum: 0.024, bed: 0.03, pad: 0.024, weld: 0.19, spark: 0.36, servo: 0.08, radio: 0.065, reverb: 0.32 };

/** Arc buzz. The body hum is an octave below and the pad is in D, so all three stay in tune. */
const BUZZ_HZ = 110;
/** Level of the low rumble inside the arc sound. */
const BODY = 1.25;

/** Pad voices, D major with added notes: [Hz, level, swell depth (negative starts by falling), swell period in s, pan]. The unrelated periods never line up. */
const PAD: readonly (readonly [number, number, number, number, number])[] = [
  [146.83, 1.0, 0.2, 41, 0], // D3
  [220.0, 0.8, -0.34, 23, -0.35], // A3
  [329.63, 0.6, 0.34, 37, 0.4], // E4
  [369.99, 0.5, -0.34, 19, -0.5], // F#4
  [493.88, 0.32, 0.34, 29, 0.55], // B4
];

interface Graph {
  ctx: AudioContext;
  /** Everything audible goes in here; `send` also feeds the reverb. */
  bus: GainNode;
  send: GainNode;
  /** Last node: 0 while muted or hidden. */
  out: GainNode;
  noise: AudioBuffer;
  sparks: AudioBuffer[];
  weld: GainNode;
  /** Input of the shared tone filter of weld and sparks. */
  arcSum: AudioNode;
  hissBand: BiquadFilterNode;
  hissGain: GainNode;
  crackle: AudioBufferSourceNode;
  crackleGain: GainNode;
  buzzTone: BiquadFilterNode;
  servoOscs: OscillatorNode[];
  servoBand: BiquadFilterNode;
  servoGain: GainNode;
}

let graph: Graph | null = null;
let muted = false;
let weldLevel = 0;
let weldAppliedAt = 0;
let servoLevel = 0;
let lastSpark = -1;
let suspendTimer = 0;

const clamp01 = (x: number): number => (x > 0 ? Math.min(1, x) : 0); // NaN becomes 0

/** Small seeded generator (mulberry32), so every run sounds the same and tests are repeatable. */
function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Move a parameter smoothly from wherever it is now. */
function glide(p: AudioParam, v: number, tau: number): void {
  const t = graph ? graph.ctx.currentTime : 0;
  p.cancelScheduledValues(t);
  p.setTargetAtTime(v, t, tau);
}

/* ---------- pre-rendered material ---------- */

function buffer(ctx: BaseAudioContext, seconds: number, channels: number, fill: (d: Float32Array, ch: number) => void): AudioBuffer {
  const b = ctx.createBuffer(channels, Math.round(seconds * ctx.sampleRate), ctx.sampleRate);
  for (let c = 0; c < channels; c++) fill(b.getChannelData(c), c);
  return b;
}

/** Add one ringing metallic click at sample `at`, wrapping round the end so loops have no seam. */
function addClick(d: Float32Array, at: number, hz: number, decay: number, amp: number, sr: number): void {
  const n = Math.min(d.length, Math.floor(decay * 7 * sr));
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    // A few samples of attack keep the click sharp without a step.
    d[(at + i) % d.length] += amp * Math.min(1, i / 6) * Math.exp(-t / decay) * Math.sin(2 * Math.PI * hz * t);
  }
}

/** Sparse crackle: clusters of clicks with quiet gaps between them. */
function crackleLoop(ctx: BaseAudioContext): AudioBuffer {
  const r = rng(11), sr = ctx.sampleRate;
  return buffer(ctx, 3.7, 1, (d) => {
    for (let c = 0; c < 26; c++) {
      let at = r() * d.length;
      const clicks = 1 + Math.floor(r() * r() * 14), loud = 0.25 + 0.75 * r();
      for (let i = 0; i < clicks; i++) {
        addClick(d, Math.floor(at) % d.length, 700 + 3300 * r() * r(), 0.0008 + 0.005 * r() * r(), loud * (0.3 + 0.7 * r()), sr);
        at += sr * (0.002 + 0.022 * r());
      }
    }
  });
}

/** Unsteady arc: random levels (0.25..1) about 45 times a second, joined smoothly; loops without a seam. */
function flickerLoop(ctx: BaseAudioContext): AudioBuffer {
  const r = rng(23), n = 140, v = Array.from({ length: n }, () => 0.25 + 0.75 * Math.pow(r(), 0.7));
  return buffer(ctx, 3.1, 1, (d) => {
    for (let i = 0; i < d.length; i++) {
      const x = (i / d.length) * n, k = Math.floor(x), f = x - k, s = f * f * (3 - 2 * f);
      d[i] = v[k % n] * (1 - s) + v[(k + 1) % n] * s;
    }
  });
}

/** One spark burst: a snap, a scatter of clicks that thins out, and a dull knock through Bolt's body. */
function sparkHit(ctx: BaseAudioContext, seed: number): AudioBuffer {
  const r = rng(seed), sr = ctx.sampleRate;
  return buffer(ctx, 0.5, 1, (d) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, w = r() * 2 - 1;
      lp += 0.45 * (w - lp);
      d[i] = Math.min(1, i / 12) * (0.75 * (w - lp) * Math.exp(-t / 0.012) + 0.1 * (w - lp) * Math.exp(-t / 0.09));
    }
    for (let i = 0; i < 34; i++) {
      const u = r() * r();
      addClick(d.subarray(0, d.length - 1), Math.floor(u * 0.36 * sr), 700 + 3300 * r(), 0.0008 + 0.003 * r(), 0.55 * (1 - u) * (0.3 + 0.7 * r()), sr);
    }
    addClick(d, 0, 165, 0.03, 0.4, sr);
    const fade = Math.floor(0.05 * sr);
    for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
  });
}

/** Impulse response of the chassis: a few metallic resonances and dense noise, gone in under a second. */
function chassis(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  return buffer(ctx, 0.9, 2, (d, ch) => {
    const r = rng(71 + ch);
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      lp += (0.12 + 0.5 * Math.exp(-t / 0.08)) * (r() * 2 - 1 - lp); // the highs die first
      d[i] = lp * Math.exp(-t / 0.17) * Math.min(1, t / 0.004);
    }
    for (const hz of [310, 547, 893, 1420, 2130]) addClick(d, Math.floor((0.004 + 0.012 * r()) * sr), hz * (1 + 0.012 * ch), 0.1, 0.09, sr);
    const fade = Math.floor(0.1 * sr);
    for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
  });
}

/** Straight up to 0.6, then bends towards 0.95, so nothing can clip the output. */
function softClip(): Float32Array<ArrayBuffer> {
  const c = new Float32Array(2049), knee = 0.6, top = 0.95;
  for (let i = 0; i < c.length; i++) {
    const x = (i / (c.length - 1)) * 2 - 1, a = Math.abs(x);
    c[i] = a <= knee ? x : Math.sign(x) * (knee + (top - knee) * Math.tanh((a - knee) / (top - knee)));
  }
  return c;
}

/* ---------- the graph ---------- */

function build(ctx: AudioContext): Graph {
  const gain = (v: number, to: AudioNode | AudioParam): GainNode => {
    const g = ctx.createGain();
    g.gain.value = v;
    if (to instanceof AudioParam) g.connect(to);
    else g.connect(to);
    return g;
  };
  const filter = (type: BiquadFilterType, hz: number, q: number, to: AudioNode): BiquadFilterNode => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    f.connect(to);
    return f;
  };
  const osc = (shape: OscillatorType | PeriodicWave, hz: number, to: AudioNode): OscillatorNode => {
    const o = ctx.createOscillator();
    if (shape instanceof PeriodicWave) o.setPeriodicWave(shape);
    else o.type = shape;
    o.frequency.value = hz;
    o.connect(to);
    o.start();
    return o;
  };
  const loop = (b: AudioBuffer, rate: number, to: AudioNode | AudioParam): AudioBufferSourceNode => {
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.loop = true;
    s.playbackRate.value = rate;
    if (to instanceof AudioParam) s.connect(to);
    else s.connect(to);
    s.start();
    return s;
  };
  const pan = (p: number, to: AudioNode): StereoPannerNode => {
    const n = ctx.createStereoPanner();
    n.pan.value = p;
    n.connect(to);
    return n;
  };
  const wave = (...harmonics: number[]): PeriodicWave => ctx.createPeriodicWave(new Float32Array(harmonics.length + 1), new Float32Array([0, ...harmonics]));

  // Master: bus + reverb -> limiter -> soft clip -> mute.
  const out = gain(0, ctx.destination);
  const clip = ctx.createWaveShaper();
  clip.curve = softClip();
  clip.connect(out);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -16;
  limiter.knee.value = 10;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.18;
  limiter.connect(gain(1.35, clip));
  const bus = gain(1, limiter);
  const room = ctx.createConvolver();
  room.buffer = chassis(ctx);
  room.connect(gain(LEVEL.reverb, limiter));
  const send = gain(1, bus);
  send.connect(room);

  const noise = buffer(ctx, 2.3, 1, (d) => {
    const r = rng(5);
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  });

  // Body hum: two slightly detuned tones that beat slowly. The upper harmonics carry it on phone speakers.
  const humTone = filter('lowpass', 420, 0.5, gain(LEVEL.hum, bus));
  osc('sine', 0.07, gain(150, humTone.frequency));
  const humWave = wave(1, 0.6, 0.35, 0.45, 0.16, 0.2, 0.06, 0.1);
  osc(humWave, BUZZ_HZ / 2, humTone);
  osc(humWave, BUZZ_HZ / 2 + 0.23, humTone);

  // Electronics bed: a breath of narrow noise and a thin converter tone, both drifting.
  const bed = gain(LEVEL.bed, send);
  const bedBand = filter('bandpass', 1500, 2.5, bed);
  osc('sine', 0.043, gain(500, bedBand.frequency));
  loop(noise, 0.5, bedBand);
  const converter = gain(0.05, bed);
  osc('sine', 0.11, gain(0.04, converter.gain));
  osc('triangle', 1174.66, converter);

  // Pad: each voice swells and fades at its own pace, so the chord keeps changing.
  const pad = gain(LEVEL.pad, send);
  const padTone = filter('lowpass', 1300, 0.3, pad);
  const padWave = wave(1, 0.35, 0.14, 0.05);
  for (const [hz, level, depth, period, side] of PAD) {
    const v = gain(level * 0.5, pan(side, padTone));
    osc('sine', 1 / period, gain(level * depth, v.gain));
    osc(padWave, hz * 0.9983, v);
    osc(padWave, hz * 1.0017, gain(0.6, v)); // quieter, so the beating never cancels the note
  }

  // Welding: hiss, buzz and crackle under one level; the first two share the arc's flicker.
  const arcSum = filter('highshelf', 4500, 0.7, send); // phone speakers push this range: keep weld and sparks soft up there
  arcSum.gain.value = -5;
  const weld = gain(0, arcSum);
  const arc = gain(0, weld);
  loop(flickerLoop(ctx), 1, arc.gain);
  const hissGain = gain(0, arc);
  const hissBand = filter('bandpass', 3600, 0.6, hissGain);
  loop(noise, 1, hissBand);
  const buzzTone = filter('lowpass', 700, 0.8, gain(0.2, arc));
  osc('sawtooth', BUZZ_HZ, buzzTone);
  // Body: rumble of the arc at 200-450 Hz, the lowest range a phone speaker still plays, as it reaches Bolt through his own chassis.
  loop(noise, 0.7, filter('bandpass', 310, 0.7, gain(BODY, arc)));
  const crackleGain = gain(0, weld);
  const crackle = loop(crackleLoop(ctx), 1, crackleGain);

  // Servo: a filtered motor tone with gear ripple.
  const servoGain = gain(0, send);
  const ripple = gain(0.75, servoGain);
  osc('sine', 27, gain(0.25, ripple.gain));
  const servoBand = filter('bandpass', 700, 1.4, ripple);
  const servoOscs = [osc('sawtooth', 160, servoBand), osc('square', 160 * 1.506, gain(0.45, servoBand))];

  return {
    ctx, bus, send, out, noise,
    sparks: [101, 202, 303].map((s) => sparkHit(ctx, s)),
    weld, arcSum, hissBand, hissGain, crackle, crackleGain, buzzTone, servoOscs, servoBand, servoGain,
  };
}

function applyWeld(): void {
  if (!graph) return;
  const g = graph, k = weldLevel;
  glide(g.weld.gain, k > 0 ? LEVEL.weld * (0.45 + 0.55 * k) : 0, k > 0 ? 0.04 : 0.05);
  glide(g.hissBand.frequency, 1400 + 1400 * k, 0.04);
  glide(g.hissGain.gain, 0.14 + 0.26 * k, 0.03);
  glide(g.crackleGain.gain, 0.6 + 0.8 * k, 0.03);
  glide(g.crackle.playbackRate, 0.8 + 0.45 * k, 0.05);
  glide(g.buzzTone.frequency, 450 + 1500 * k, 0.04);
}

function applyServo(): void {
  if (!graph) return;
  const g = graph, k = servoLevel, hz = 150 + 260 * k;
  glide(g.servoOscs[0].frequency, hz, 0.07);
  glide(g.servoOscs[1].frequency, hz * 1.506, 0.07);
  glide(g.servoBand.frequency, hz * 3.2, 0.07);
  glide(g.servoGain.gain, LEVEL.servo * Math.sqrt(k), k > 0 ? 0.03 : 0.07);
}

/** Run or pause the context to match the mute choice and page visibility, always fading first. */
function sync(): void {
  if (!graph) return;
  const { ctx, out } = graph;
  clearTimeout(suspendTimer);
  if (!muted && !document.hidden) {
    // iOS may refuse this outside a gesture; the listeners in initAudio() try again on the next touch.
    // Not conditional on state: a suspend() may still be on its way.
    void ctx.resume().catch(() => undefined);
    glide(out.gain, 1, 0.08);
  } else {
    glide(out.gain, 0, 0.02);
    suspendTimer = window.setTimeout(() => void ctx.suspend().catch(() => undefined), 160);
  }
}

/** Play a one-shot through its own gain (and pan), then drop the nodes. */
function oneShot(g: Graph, b: AudioBuffer, at: number, level: number, rate: number, side: number, to: AudioNode): void {
  const s = g.ctx.createBufferSource(), v = g.ctx.createGain(), p = g.ctx.createStereoPanner();
  s.buffer = b;
  s.playbackRate.value = rate;
  v.gain.value = level;
  p.pan.value = side;
  s.connect(v).connect(p).connect(to);
  s.onended = () => p.disconnect();
  s.start(at);
}

/* ---------- interface ---------- */

/** Start sound. Call from a user gesture; calling again only wakes the context. Never rejects: without audio the pilot runs silent. */
export function initAudio(): Promise<void> {
  try {
    if (!graph) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor();
      // Before the graph is built, while the browser still counts this as part of the gesture.
      void ctx.resume().catch(() => undefined);
      graph = build(ctx);
      applyWeld();
      applyServo();
      document.addEventListener('visibilitychange', sync);
      // iOS stops the context for calls, Siri and so on; the next touch brings it back.
      const wake = (): void => {
        if (!muted && !document.hidden && ctx.state !== 'running') sync();
      };
      for (const e of ['pointerup', 'touchend', 'keydown']) window.addEventListener(e, wake, { passive: true });
    }
    const { ctx } = graph;
    sync();
    if (muted || ctx.state === 'running') return Promise.resolve();
    // resume() can stay pending for ever if the browser did not accept the gesture.
    return Promise.race([ctx.resume().catch(() => undefined), new Promise<void>((done) => setTimeout(done, 600))]);
  } catch {
    return Promise.resolve();
  }
}

/** Welding arc on or off. `intensity` (0..1) sets level and brightness; safe to call every frame. */
export function setWeld(on: boolean, intensity = 1): void {
  const k = on ? clamp01(intensity) : 0;
  if (k === weldLevel) return;
  // On and off go through at once; in between a few updates a second are enough, because the arc has its own fast flicker.
  const now = performance.now();
  if (k > 0 && weldLevel > 0 && (Math.abs(k - weldLevel) < 0.04 || now - weldAppliedAt < 40)) return;
  weldLevel = k;
  weldAppliedAt = now;
  applyWeld();
}

/** One sharp crackle, for a visible burst of sparks. `strength` 0..1. */
export function sparkBurst(strength: number): void {
  const k = clamp01(strength);
  if (!graph || !k || !isAudioOn()) return;
  const t = graph.ctx.currentTime;
  const gap = t - lastSpark;
  if (lastSpark >= 0 && gap < 0.045) return; // faster bursts blur together and only cost voices
  const again = lastSpark < 0 ? 1 : Math.min(1, 0.5 + (0.5 * gap) / 0.3); // hits in quick succession get softer
  lastSpark = t;
  const b = graph.sparks[Math.floor(Math.random() * graph.sparks.length)];
  oneShot(graph, b, t, LEVEL.spark * again * (0.2 + 0.8 * k), 0.85 + 0.35 * Math.random(), Math.random() * 0.5 - 0.25, graph.arcSum);
}

/** Motor whine of Bolt's arms and head, 0 (still) to 1 (fast); safe to call every frame. */
export function setServo(amount: number): void {
  const k = clamp01(amount);
  if (k === servoLevel || (k > 0 && servoLevel > 0 && Math.abs(k - servoLevel) < 0.01)) return;
  servoLevel = k;
  applyServo();
}

/** Mira's radio: two short rising tones in a narrow band, with a little static. */
export function radioBlip(): void {
  if (!graph || !isAudioOn()) return;
  const { ctx, send, noise } = graph, t = ctx.currentTime + 0.01, end = t + 0.3;
  const o = ctx.createOscillator(), voice = ctx.createGain(), band = ctx.createBiquadFilter(), level = ctx.createGain();
  o.type = 'square';
  o.frequency.setValueAtTime(880, t);
  o.frequency.setValueAtTime(1174.66, t + 0.095); // changes in the gap between the two tones
  const v = voice.gain;
  v.setValueAtTime(0, t);
  for (const [a, z] of [[t, t + 0.085], [t + 0.105, t + 0.235]]) {
    v.setValueAtTime(0, a);
    v.linearRampToValueAtTime(1, a + 0.006);
    v.setValueAtTime(1, z - 0.02);
    v.linearRampToValueAtTime(0, z);
  }
  const s = ctx.createBufferSource(), hiss = ctx.createGain();
  s.buffer = noise;
  hiss.gain.setValueAtTime(0, t);
  hiss.gain.linearRampToValueAtTime(0.5, t + 0.004);
  hiss.gain.linearRampToValueAtTime(0.12, t + 0.04);
  hiss.gain.setValueAtTime(0.12, t + 0.23);
  hiss.gain.linearRampToValueAtTime(0.45, t + 0.24); // squelch tail
  hiss.gain.linearRampToValueAtTime(0, end);
  band.type = 'bandpass';
  band.frequency.value = 1500;
  band.Q.value = 0.9;
  level.gain.value = LEVEL.radio;
  o.connect(voice).connect(band);
  s.connect(hiss).connect(band);
  band.connect(level).connect(send);
  s.onended = () => level.disconnect();
  o.start(t);
  o.stop(end);
  s.start(t, Math.random());
  s.stop(end + 0.01);
}

/** Mute or unmute with a short fade. May be called before initAudio(). */
export function setMuted(m: boolean): void {
  if (m === muted) return;
  muted = m;
  sync();
}

/** True while sound is started, running and not muted. */
export function isAudioOn(): boolean {
  return !!graph && !muted && graph.ctx.state === 'running';
}
