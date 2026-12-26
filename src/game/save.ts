// Save v2 (chapter2.md 7.3, 9 #25): one versioned JSON document in localStorage['lw-save-v2'].
// - The old chapter-1 save (lw-save-v1) is migrated on load and kept (never deleted by the migration). A chapter-1
//   game keeps its v1 snapshot in `ch1`, so it resumes exactly as before.
// - Writes are gathered for 0.5 s (requestSave) and flushed when the page is left (flushSave).
// - Systems and content contribute their part with registerSave()/registerSaveExt(); this module imports nothing
//   from the world or the DOM, so it is pure and unit-tested (tests/unit/save.test.ts).
// - Safe-spot tracking: every 5 s while playing, a spot on the ground, outside cinematics and away from cliff edges
//   is remembered; a save made in the air, on ice or mid-carry restores at the nearest such spot.
import { SAVE_V2 } from '../config/tuning';
import type { PuzzleState, SaveData } from './puzzle';
import type { HintSpeed } from './state';

export const SAVE_KEY = 'lw-save-v2';
export const SAVE_KEY_V1 = 'lw-save-v1';

/** Chapter 1's puzzle keys, in order (the v1 format only ever held chapter 1). */
export const CH1_KEYS = ['c1-photo', 'c1-signal', 'c1-shadow', 'c1-words'] as const;

export interface PuzzleSave {
  state: PuzzleState;
  flags: Record<string, number | boolean | string>;
  hintStep: 0 | 1 | 2 | 3;
  hintClock: number;
  time: number; // seconds the puzzle took (or has taken so far)
  data?: unknown; // the puzzle's own save()
}
export interface CommsShapeSave {
  id: string;
  shape: 'disc' | 'wedge';
  x: number;
  z: number;
  r: number;
  axisDeg?: number;
  halfDeg?: number;
}
export interface PlacedSave {
  id: string;
  x: number;
  z: number;
  dir8?: number;
}
export interface SaveSettings {
  hintSpeed: HintSpeed;
  muted: boolean;
  firstPerson: boolean;
  reducedMotion: boolean;
  camSpeed: number;
}
export interface Abilities {
  eye: boolean;
  headlight: boolean;
  thruster: boolean;
  retrace: boolean;
  ask: boolean;
}

export interface SaveV2 {
  v: 2;
  chapter: number;
  tau: number;
  fuel: number; // 0..100
  puzzles: Record<string, PuzzleSave>;
  abilities: Abilities;
  comms: CommsShapeSave[];
  placed: PlacedSave[]; // relays, mirror aims, kit
  back: string[]; // back-carried items
  arms: string | null; // arm-carried item
  bolt: { x: number; z: number; face: number }; // where to resume (a safe spot)
  trail: string; // int16 decimetre deltas, base64 (game/trail.ts)
  seen: string[]; // cinematics watched to the end (skip allowed)
  stats: { times: Record<string, number>; talks: number; lastPlayed: number };
  settings: SaveSettings;
  /** the last cinematic checkpoint reached ('' = none); a chapter resumes from the cinematic after it */
  checkpoint: string;
  /** chapter 1's snapshot (the v1 format): a chapter-1 game resumes exactly as it did before v2 */
  ch1?: SaveData;
  /** sections of other systems and areas, by key (registerSaveExt) */
  ext: Record<string, unknown>;
  /** fingerprint of the lw-save-v1 text this save has already taken in ('' = there was none) */
  v1sig?: string;
}

export function defaultSettings(): SaveSettings {
  return { hintSpeed: 'normal', muted: false, firstPerson: false, reducedMotion: false, camSpeed: 1 };
}

export function emptySave(): SaveV2 {
  return {
    v: 2,
    chapter: 1,
    tau: 0,
    fuel: 0,
    puzzles: {},
    abilities: { eye: false, headlight: false, thruster: false, retrace: false, ask: false },
    comms: [],
    placed: [],
    back: [],
    arms: null,
    bolt: { x: 0, z: 0, face: Math.PI },
    trail: '',
    seen: [],
    stats: { times: {}, talks: 0, lastPlayed: 0 },
    settings: defaultSettings(),
    checkpoint: '',
    ext: {},
  };
}

/** A save worth offering 「つづきから」 for (chapter 1 past its opening, or any later chapter). */
export const hasProgress = (s: SaveV2 | null): boolean => !!s && (s.chapter > 1 || !!(s.ch1 && s.ch1.opened));

/** FNV-1a of a string (hex): tells whether lw-save-v1 changed since this v2 save took it in. */
export function sig(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0') + ':' + text.length;
}

/** The old save's validity check (unchanged from v1's loadSave). */
export function isV1(data: unknown): data is SaveData {
  const d = data as SaveData | null;
  return !!d && typeof d.phase === 'string' && !!d.opened && typeof d.p === 'number';
}

/** Turn a chapter-1 v1 save into v2. The v1 snapshot is kept whole in `ch1`. Returns null for an unusable v1. */
export function migrateV1(v1: unknown, now = Date.now()): SaveV2 | null {
  if (!isV1(v1)) return null;
  const s = emptySave();
  s.chapter = 1;
  s.tau = typeof v1.tau === 'number' ? v1.tau : 0;
  s.ch1 = v1;
  if (v1.B && typeof v1.B.x === 'number' && typeof v1.B.z === 'number') s.bolt = { x: v1.B.x, z: v1.B.z, face: Math.PI };
  const p = v1.p ?? 1;
  CH1_KEYS.forEach((k, i) => {
    const n = i + 1, time = (Array.isArray(v1.times) && typeof v1.times[i] === 'number' ? v1.times[i] : 0) || 0;
    const state: PuzzleState = v1.done || n < p ? 'solved' : n === p ? 'active' : 'locked';
    s.puzzles[k] = { state, flags: {}, hintStep: 0, hintClock: 0, time };
    if (time > 0) s.stats.times[k] = time;
  });
  s.stats.talks = typeof v1.hints === 'number' ? v1.hints : 0;
  s.stats.lastPlayed = now;
  return s;
}

/** Fill anything missing from an older or partial v2 document with defaults. Returns null if it is not v2. */
export function normalizeV2(x: unknown): SaveV2 | null {
  const d = x as Partial<SaveV2> | null;
  if (!d || typeof d !== 'object' || d.v !== 2 || typeof d.chapter !== 'number') return null;
  const e = emptySave();
  return {
    ...e,
    ...d,
    abilities: { ...e.abilities, ...(d.abilities || {}) },
    stats: { ...e.stats, ...(d.stats || {}), times: { ...(d.stats?.times || {}) } },
    settings: { ...e.settings, ...(d.settings || {}) },
    puzzles: { ...(d.puzzles || {}) },
    ext: { ...(d.ext || {}) },
    bolt: d.bolt && typeof d.bolt.x === 'number' ? d.bolt : e.bolt,
    comms: Array.isArray(d.comms) ? d.comms : [],
    placed: Array.isArray(d.placed) ? d.placed : [],
    back: Array.isArray(d.back) ? d.back : [],
    seen: Array.isArray(d.seen) ? d.seen : [],
    trail: typeof d.trail === 'string' ? d.trail : '',
    checkpoint: typeof d.checkpoint === 'string' ? d.checkpoint : '',
  } as SaveV2;
}

const parse = (raw: string | null): unknown => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

/* ---------- storage (localStorage, replaceable in tests) ---------- */

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
let kvOverride: KV | null | undefined;
/** Use another key-value store (tests), or null for "no storage at all"; undefined goes back to localStorage. */
export function useStorage(kv: KV | null | undefined): void {
  kvOverride = kv;
}
function store(): KV | null {
  if (kvOverride !== undefined) return kvOverride;
  try {
    return (globalThis as { localStorage?: KV }).localStorage ?? null;
  } catch {
    return null;
  }
}

/** available: storage works on this device (private mode may block it: the menu then says so). */
export const saveStatus = { available: true, bootV1Sig: '' };

/** Check that storage can be written (sets saveStatus.available). */
export function probeStorage(): boolean {
  const s = store();
  let ok = false;
  if (s) {
    try {
      s.setItem('lw-probe', '1');
      s.removeItem('lw-probe');
      ok = true;
    } catch {
      ok = false;
    }
  }
  saveStatus.available = ok;
  return ok;
}

/** The save as last read or written (the base that sections are laid over, so unknown parts survive). */
export const saveCur = { save: null as SaveV2 | null };

/**
 * Read the save: lw-save-v2, or a migrated lw-save-v1 when there is no v2 yet or the v1 changed since the v2 took
 * it in (an older build or a test wrote it). The migrated save is written to lw-save-v2; lw-save-v1 is kept.
 */
export function readSave(now = Date.now()): SaveV2 | null {
  const s = store();
  let raw1: string | null = null, raw2: string | null = null;
  try {
    if (!s) throw new Error('no storage');
    raw1 = s.getItem(SAVE_KEY_V1);
    raw2 = s.getItem(SAVE_KEY);
  } catch {
    saveStatus.available = false;
    saveCur.save = null;
    return null;
  }
  const sig1 = raw1 ? sig(raw1) : '';
  saveStatus.bootV1Sig = sig1;
  let v2 = normalizeV2(parse(raw2));
  if (raw1 && (!v2 || (v2.v1sig ?? '') !== sig1)) {
    const m = migrateV1(parse(raw1), now);
    if (m) {
      m.v1sig = sig1;
      if (v2) m.settings = { ...v2.settings }; // the newest settings are the v2 ones
      v2 = m;
      try {
        s!.setItem(SAVE_KEY, JSON.stringify(m));
      } catch {
        /* play on without saving */
      }
    }
  }
  saveCur.save = v2;
  return v2;
}

/* ---------- contributions ---------- */

type SectionKey = Exclude<keyof SaveV2, 'v' | 'ext' | 'v1sig'>;
export interface SaveSection<T> {
  /** the value to keep; undefined leaves the previous value in place */
  save(): T | undefined;
  /** called by applySave() with the saved value */
  load?(value: T, save: SaveV2): void;
}
const sections = new Map<string, SaveSection<unknown>>();
const exts = new Map<string, SaveSection<unknown>>();

/** A system or content module owns one top-level part of the save (e.g. 'comms', 'placed', 'abilities', 'tau'). */
export function registerSave<K extends SectionKey>(key: K, sec: SaveSection<SaveV2[K]>): void {
  sections.set(key, sec as SaveSection<unknown>);
}
/** A part of the save that has no field of its own in the schema (kept under `ext[key]`). */
export function registerSaveExt(key: string, sec: SaveSection<unknown>): void {
  exts.set(key, sec);
}

/** Lay every registered section over the previous save (or an empty one). */
export function collectSave(now = Date.now()): SaveV2 {
  const base = saveCur.save ? (JSON.parse(JSON.stringify(saveCur.save)) as SaveV2) : emptySave();
  const out = base as unknown as Record<string, unknown>;
  for (const [k, sec] of sections) {
    const v = sec.save();
    if (v !== undefined) out[k] = v;
  }
  for (const [k, sec] of exts) {
    const v = sec.save();
    if (v !== undefined) base.ext[k] = v;
  }
  base.v1sig = saveStatus.bootV1Sig;
  base.stats = { ...base.stats, lastPlayed: now };
  return base;
}

/** Hand each registered section its saved value (call when continuing a chapter-2-or-later game). */
export function applySave(s: SaveV2): void {
  const src = s as unknown as Record<string, unknown>;
  for (const [k, sec] of sections) if (sec.load && k in src && src[k] !== undefined) sec.load(src[k], s);
  for (const [k, sec] of exts) if (sec.load && k in s.ext) sec.load(s.ext[k], s);
}

/** Give only these parts back (chapter 1 resumes from its own snapshot; what its movies remember comes from here). */
export function applyParts(s: SaveV2, keys: readonly SectionKey[], ext: readonly string[]): void {
  const src = s as unknown as Record<string, unknown>;
  // a damaged part is left out, and does not cost the others
  const load = (fn: () => void): void => {
    try {
      fn();
    } catch (e) {
      console.warn('a part of the save could not be read', e);
    }
  };
  for (const k of keys) if (src[k] !== undefined) load(() => sections.get(k)?.load?.(src[k], s));
  for (const k of ext) if (k in s.ext) load(() => exts.get(k)?.load?.(s.ext[k], s));
}

/* ---------- writing ---------- */

/** The game sets these: whether a full save may be written now, and the current settings. */
export const saveHooks = {
  /** false before the game has started or been continued: only the settings are written then */
  canWrite: (): boolean => true,
  settings: (): SaveSettings => (saveCur.save ? saveCur.save.settings : defaultSettings()),
};

let timer: ReturnType<typeof setTimeout> | 0 = 0;

/**
 * Entries of their own beside the save, for what may grow and may be lost (the dug ground). When there is no room left
 * for the save itself they are given up, so that it always goes first; `dropped` hears of that.
 */
const asides = new Map<string, () => void>();
export const registerAside = (key: string, dropped = (): void => {}): void => void asides.set(key, dropped);
export function readAside(key: string): string | null {
  try {
    return store()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
/** False when it could not be kept: then nothing older stays there either. */
export function writeAside(key: string, text: string): boolean {
  try {
    const s = store();
    if (!s) return false;
    s.setItem(key, text);
    return true;
  } catch {
    dropAside(key);
    return false;
  }
}
function dropAside(key: string): void {
  try {
    store()?.removeItem(key);
  } catch {
    /* ignore */
  }
}

/**
 * Write now. Before the game has started only the settings change: the progress is kept as it lies in the storage now, for
 * the game may have gone on in another tab since this page read it.
 */
export function writeNow(now = Date.now()): boolean {
  const s = store();
  let doc: SaveV2;
  if (saveHooks.canWrite()) doc = collectSave(now);
  else {
    let there: SaveV2 | null = null;
    try {
      there = normalizeV2(parse(s?.getItem(SAVE_KEY) ?? null));
    } catch {
      /* what was read at the start will do */
    }
    if (there) doc = there;
    else {
      doc = saveCur.save ? (JSON.parse(JSON.stringify(saveCur.save)) as SaveV2) : emptySave();
      doc.v1sig = saveStatus.bootV1Sig;
    }
  }
  doc.settings = { ...saveHooks.settings() };
  try {
    if (!s) throw new Error('no storage');
    const text = JSON.stringify(doc);
    try {
      s.setItem(SAVE_KEY, text);
    } catch (e) {
      if (!asides.size) throw e;
      asides.forEach((dropped, k) => {
        dropAside(k); // full: the save goes before the ground
        dropped();
      });
      s.setItem(SAVE_KEY, text);
    }
    saveCur.save = doc;
    return true;
  } catch {
    saveCur.save = doc;
    return false;
  }
}

/** Save soon: writes within 0.5 s are gathered into one. */
export function requestSave(): void {
  if (timer) return;
  timer = setTimeout(() => {
    timer = 0;
    writeNow();
  }, SAVE_V2.debounceMs);
}

/** Save at once (leaving the page). */
export function flushSave(): void {
  if (timer) {
    clearTimeout(timer);
    timer = 0;
  }
  writeNow();
}

/** はじめから: forget the progress (v2 and the old v1), keep the settings. */
export function clearSave(): void {
  if (timer) {
    clearTimeout(timer);
    timer = 0;
  }
  const s = store();
  const doc = emptySave();
  doc.settings = { ...saveHooks.settings() };
  saveStatus.bootV1Sig = '';
  saveCur.save = doc;
  asides.forEach((_, k) => dropAside(k));
  try {
    s?.removeItem(SAVE_KEY_V1);
    s?.setItem(SAVE_KEY, JSON.stringify(doc));
  } catch {
    /* ignore */
  }
}

/* ---------- safe spots ---------- */

export interface SafeSpot {
  x: number;
  z: number;
  face: number;
}
type HeightFn = (x: number, z: number) => number;

/** Slope (degrees) at x,z by central differences of the height function. */
export function slopeDeg(h: HeightFn, x: number, z: number, d: number = SAVE_V2.slopeProbe): number {
  const gx = (h(x + d, z) - h(x - d, z)) / (2 * d), gz = (h(x, z + d) - h(x, z - d)) / (2 * d);
  return (Math.atan(Math.hypot(gx, gz)) * 180) / Math.PI;
}

/** The default "safe ground" test: walkable slope here and on a ring 2 m out (so 2 m from any cliff edge). */
export function makeSlopeSafe(h: HeightFn): (x: number, z: number) => boolean {
  const max = SAVE_V2.maxSlopeDeg, r = SAVE_V2.cliffClear;
  return (x, z) => {
    if (slopeDeg(h, x, z) >= max) return false;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      if (slopeDeg(h, x + Math.cos(a) * r, z + Math.sin(a) * r) >= max) return false;
    }
    return true;
  };
}

/** isSafe(x,z): the world may replace it (ice, platforms, cliff lists); spots: recent safe spots, newest last. */
export const safe = { isSafe: ((): boolean => true) as (x: number, z: number) => boolean, spots: [] as SafeSpot[] };

/** The world registers its own "safe to resume here" test (default: makeSlopeSafe(heightAt), set by main.ts). */
export function setSafePredicate(fn: (x: number, z: number) => boolean): void {
  safe.isSafe = fn;
}

/** Remember a safe spot (a spot within 1 m of the newest is replaced, not added). */
export function noteSafeSpot(x: number, z: number, face: number): void {
  const last = safe.spots[safe.spots.length - 1];
  if (last && Math.hypot(last.x - x, last.z - z) < 1) {
    last.x = x;
    last.z = z;
    last.face = face;
    return;
  }
  safe.spots.push({ x, z, face });
  if (safe.spots.length > SAVE_V2.safeSpots) safe.spots.shift();
}

export function nearestSafe(x: number, z: number, spots: SafeSpot[] = safe.spots): SafeSpot | null {
  let best: SafeSpot | null = null, bd = Infinity;
  for (const s of spots) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

/** Where a save made now should resume: here if this spot is safe, else the nearest remembered safe spot. */
export function restoreSpot(cur: SafeSpot, curSafe: boolean, spots: SafeSpot[] = safe.spots): SafeSpot {
  if (curSafe) return { x: cur.x, z: cur.z, face: cur.face };
  const n = nearestSafe(cur.x, cur.z, spots);
  return n ? { x: n.x, z: n.z, face: n.face } : { x: cur.x, z: cur.z, face: cur.face };
}

/** On resume an arm-carried item is put down at Bolt's feet (back-carried items stay on his back). */
export function dropArms(s: SaveV2): SaveV2 {
  if (!s.arms) return s;
  const fx = Math.sin(s.bolt.face), fz = Math.cos(s.bolt.face);
  s.placed = [...s.placed.filter((p) => p.id !== s.arms), { id: s.arms, x: s.bolt.x + fx * 0.8, z: s.bolt.z + fz * 0.8 }];
  s.arms = null;
  return s;
}

/* ---------- the save clock ---------- */

/** What the save clock needs to know each frame. */
export interface SaveLive {
  playing: boolean; // in play (not a cinematic, not paused, not a reward)
  grounded: boolean;
  x: number;
  z: number;
  face: number;
}
const clock = { safeT: 0, periodicT: 0 };

/** Per frame (real seconds): a safe spot every 5 s, a position-and-trail save every 15 s, while playing. */
export function tickSave(dt: number, live: SaveLive): void {
  if (!live.playing) return;
  clock.safeT += dt;
  clock.periodicT += dt;
  if (clock.safeT >= SAVE_V2.safeEvery) {
    clock.safeT = 0;
    if (live.grounded && safe.isSafe(live.x, live.z)) noteSafeSpot(live.x, live.z, live.face);
  }
  if (clock.periodicT >= SAVE_V2.periodic) {
    clock.periodicT = 0;
    requestSave();
  }
}
