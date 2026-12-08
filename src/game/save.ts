// Autosave: the game state, Bolt's position and the time of day, kept in localStorage.
// Written after each repair, at each puzzle start, at the end, and when the page is left.
import { sunState } from '../world/sky';
import { B } from '../actors/bolt';
import type { SaveData } from './puzzle';
import { S, fresh } from './state';

const KEY = 'lw-save-v1';

/** Snapshot the game (the prototype's hot-reload snapshot, plus `rw` and puzzle extras). */
export function saveGame(extra?: Record<string, unknown>): void {
  if (!S.opened) return; // nothing worth keeping before the opening is over
  const data: SaveData = {
    ...(JSON.parse(JSON.stringify(S)) as typeof S),
    B: { x: B.pos.x, y: B.pos.y, z: B.pos.z },
    el: (performance.now() - S.t0) / 1000,
    tau: sunState.tau,
    rw: (S.phase === 'reward' || S.phase === 'cine') && !S.done,
    extra,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage full or blocked: play on without saving */
  }
}

/** The saved game, if there is a usable one. */
export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as SaveData;
    if (!data || typeof data.phase !== 'string' || !data.opened || typeof data.p !== 'number') return null;
    return data;
  } catch {
    return null;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Only the GameState fields of a save (drops B, el, tau, rw, extra). */
export function stateOf(data: SaveData): Partial<typeof S> {
  const out: Record<string, unknown> = {};
  const keys = Object.keys(fresh());
  for (const k of keys) if (k in data) out[k] = (data as Record<string, unknown>)[k];
  return out as Partial<typeof S>;
}
