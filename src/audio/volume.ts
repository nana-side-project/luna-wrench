// The player's volume sliders (per device, localStorage 'lw-volume'): the whole, music, and sound effects. Only the
// numbers live here; mixer.ts turns them into gains and src/ui/volume.ts draws them. Mute is separate (audio.muted
// and toggleMute() in sfx.ts, localStorage 'lw-muted').

export type Channel = 'master' | 'music' | 'sfx';
export const CHANNELS: readonly Channel[] = ['master', 'music', 'sfx'];
/** The slider position whose gain is exactly 1: the mix is balanced for it. */
export const DEFAULT_VOLUME = 0.8;
const KEY = 'lw-volume';

const values: Record<Channel, number> = { master: DEFAULT_VOLUME, music: DEFAULT_VOLUME, sfx: DEFAULT_VOLUME };
/** Slider positions, 0..1. */
export const volume: Readonly<Record<Channel, number>> = values;
const listeners = new Set<() => void>();

/** Stored text to positions; anything missing or broken falls back to the default. */
export function parseVolume(raw: string | null): Record<Channel, number> {
  let o: Partial<Record<Channel, unknown>> = {};
  try {
    const p: unknown = raw ? JSON.parse(raw) : null;
    if (p && typeof p === 'object') o = p;
  } catch {
    /* broken text: defaults */
  }
  const pick = (ch: Channel): number => {
    const v = o[ch];
    return typeof v === 'number' && v >= 0 && v <= 1 ? v : DEFAULT_VOLUME;
  };
  return { master: pick('master'), music: pick('music'), sfx: pick('sfx') };
}

/** Slider position to linear gain: a square law, 0 at 0, exactly 1 at the default, about +4 dB at the top. */
export function gainAt(position: number): number {
  const x = position / DEFAULT_VOLUME;
  return x * x;
}
export function gainOf(ch: Channel): number {
  return gainAt(values[ch]);
}

export function setVolume(ch: Channel, v: number): void {
  if (!Number.isFinite(v)) return;
  const c = Math.min(1, Math.max(0, v));
  if (c === values[ch]) return;
  values[ch] = c;
  try {
    localStorage.setItem(KEY, JSON.stringify(values));
  } catch {
    /* storage blocked: the choice lasts for this visit */
  }
  listeners.forEach((cb) => cb());
}

/** Called after every change. Returns a function that stops it. */
export function onVolume(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

try {
  Object.assign(values, parseVolume(localStorage.getItem(KEY)));
} catch {
  /* no storage: defaults */
}
