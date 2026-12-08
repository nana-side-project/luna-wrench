// chapter2.md 10 test 12: v1 -> v2 migration (v1 kept), resume at a safe spot, and the save plumbing (debounce,
// settings-only writes before a game starts, はじめから, private mode).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SAVE_KEY,
  SAVE_KEY_V1,
  clearSave,
  collectSave,
  dropArms,
  emptySave,
  flushSave,
  hasProgress,
  makeSlopeSafe,
  migrateV1,
  noteSafeSpot,
  normalizeV2,
  probeStorage,
  readSave,
  registerSave,
  registerSaveExt,
  applySave,
  requestSave,
  restoreSpot,
  safe,
  saveCur,
  saveHooks,
  saveStatus,
  sig,
  slopeDeg,
  tickSave,
  useStorage,
  type KV,
  type SaveV2,
} from '../../src/game/save';
import type { SaveData } from '../../src/game/puzzle';

class MemKV implements KV {
  m = new Map<string, string>();
  writes = 0;
  getItem(k: string): string | null {
    return this.m.has(k) ? (this.m.get(k) as string) : null;
  }
  setItem(k: string, v: string): void {
    this.writes++;
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
}
class BrokenKV implements KV {
  getItem(): string | null {
    throw new Error('SecurityError');
  }
  setItem(): void {
    throw new Error('QuotaExceeded');
  }
  removeItem(): void {}
}

/** A chapter-1 v1 save as the shipped game wrote it (GameState + B, el, tau, rw, extra). */
function v1(over: Partial<SaveData> = {}): SaveData {
  return {
    phase: 'play',
    opened: true,
    p: 3,
    found: false,
    carry: false,
    done: false,
    times: [83, 141, 0, 0],
    hints: 5,
    hintLv: 1,
    t0: 0,
    B: { x: 12.5, y: 0.4, z: -30 },
    el: 37,
    tau: 0.31,
    rw: false,
    extra: { p3: 1 },
    ...over,
  } as unknown as SaveData;
}

let kv: MemKV;
beforeEach(() => {
  kv = new MemKV();
  useStorage(kv);
  saveCur.save = null;
  saveStatus.bootV1Sig = '';
  saveHooks.canWrite = () => true;
  saveHooks.settings = () => ({ hintSpeed: 'normal', muted: false, firstPerson: false, reducedMotion: false, camSpeed: 1 });
  safe.spots.length = 0;
  safe.isSafe = () => true;
});
afterEach(() => {
  useStorage(undefined);
  vi.useRealTimers();
});

describe('v1 -> v2 migration (7.3)', () => {
  it('turns a chapter-1 v1 save into v2, keeps the whole v1 snapshot, and does not delete lw-save-v1', () => {
    const raw = JSON.stringify(v1());
    kv.setItem(SAVE_KEY_V1, raw);
    const s = readSave(1000) as SaveV2;
    expect(s.v).toBe(2);
    expect(s.chapter).toBe(1);
    expect(s.tau).toBeCloseTo(0.31);
    expect(s.ch1).toEqual(v1());
    expect(s.puzzles['c1-photo'].state).toBe('solved');
    expect(s.puzzles['c1-signal'].state).toBe('solved');
    expect(s.puzzles['c1-shadow'].state).toBe('active');
    expect(s.puzzles['c1-words'].state).toBe('locked');
    expect(s.stats.times).toEqual({ 'c1-photo': 83, 'c1-signal': 141 });
    expect(s.stats.talks).toBe(5);
    expect(s.bolt).toEqual({ x: 12.5, z: -30, face: Math.PI });
    expect(kv.getItem(SAVE_KEY_V1)).toBe(raw); // kept
    expect(JSON.parse(kv.getItem(SAVE_KEY) as string).v1sig).toBe(sig(raw)); // written to v2
    expect(hasProgress(s)).toBe(true);
  });

  it('a finished chapter 1 migrates as all solved', () => {
    const s = migrateV1(v1({ p: 4, done: true, phase: 'end', times: [83, 141, 205, 312] }), 0) as SaveV2;
    expect(Object.values(s.puzzles).every((p) => p.state === 'solved')).toBe(true);
    expect(s.ch1?.done).toBe(true);
  });

  it('an unusable v1 is ignored', () => {
    expect(migrateV1({ phase: 'op', opened: false, p: 1 })).toBeNull();
    expect(migrateV1('nonsense')).toBeNull();
    kv.setItem(SAVE_KEY_V1, '{broken');
    expect(readSave()).toBeNull();
  });

  it('v2 wins once it has taken v1 in; a changed v1 (an older build wrote it) is taken in again, keeping v2 settings', () => {
    kv.setItem(SAVE_KEY_V1, JSON.stringify(v1()));
    const a = readSave() as SaveV2;
    a.settings.hintSpeed = 'soon';
    kv.setItem(SAVE_KEY, JSON.stringify(a));
    expect((readSave() as SaveV2).ch1?.p).toBe(3); // same v1: no new migration
    kv.setItem(SAVE_KEY_V1, JSON.stringify(v1({ p: 4, done: true, phase: 'end' })));
    const b = readSave() as SaveV2;
    expect(b.ch1?.done).toBe(true);
    expect(b.settings.hintSpeed).toBe('soon');
  });

  it('normalizeV2 fills missing parts and rejects other documents', () => {
    const n = normalizeV2({ v: 2, chapter: 2, settings: { hintSpeed: 'off' } }) as SaveV2;
    expect(n.settings).toEqual({ hintSpeed: 'off', muted: false, firstPerson: false, reducedMotion: false, camSpeed: 1 });
    expect(n.abilities.ask).toBe(false);
    expect(n.trail).toBe('');
    expect(normalizeV2({ v: 1 })).toBeNull();
    expect(normalizeV2(null)).toBeNull();
  });
});

describe('writing', () => {
  it('gathers writes within 0.5 s into one, and flushes at once when the page is left', () => {
    vi.useFakeTimers();
    kv.writes = 0;
    requestSave();
    requestSave();
    requestSave();
    expect(kv.writes).toBe(0);
    vi.advanceTimersByTime(499);
    expect(kv.writes).toBe(0);
    vi.advanceTimersByTime(2);
    expect(kv.writes).toBe(1);
    requestSave();
    flushSave();
    expect(kv.writes).toBe(2);
    vi.advanceTimersByTime(1000);
    expect(kv.writes).toBe(2);
  });

  it('sections are laid over the previous save; unknown parts survive', () => {
    let tau = 0.5;
    registerSave('tau', { save: () => tau });
    registerSaveExt('test-ext', { save: () => ({ n: 3 }), load: (v) => void v });
    saveCur.save = { ...emptySave(), fuel: 31, checkpoint: 'c2-M1' };
    const s = collectSave(42);
    expect(s.tau).toBe(0.5);
    expect(s.fuel).toBe(31);
    expect(s.checkpoint).toBe('c2-M1');
    expect(s.ext['test-ext']).toEqual({ n: 3 });
    expect(s.stats.lastPlayed).toBe(42);
    tau = 0.73;
    let loaded = -1;
    registerSave('tau', { save: () => tau, load: (v) => (loaded = v) });
    applySave(collectSave());
    expect(loaded).toBe(0.73);
  });

  it('before a game has started only the settings are written (an existing save keeps its progress)', () => {
    kv.setItem(SAVE_KEY_V1, JSON.stringify(v1()));
    readSave();
    saveHooks.canWrite = () => false;
    saveHooks.settings = () => ({ hintSpeed: 'off', muted: true, firstPerson: false, reducedMotion: true, camSpeed: 1.5 });
    flushSave();
    const s = JSON.parse(kv.getItem(SAVE_KEY) as string) as SaveV2;
    expect(s.settings.hintSpeed).toBe('off');
    expect(s.settings.camSpeed).toBe(1.5);
    expect(s.ch1?.p).toBe(3);
  });

  it('はじめから forgets v2 and v1 progress but keeps the settings', () => {
    kv.setItem(SAVE_KEY_V1, JSON.stringify(v1()));
    readSave();
    saveHooks.settings = () => ({ hintSpeed: 'soon', muted: false, firstPerson: false, reducedMotion: false, camSpeed: 1 });
    clearSave();
    expect(kv.getItem(SAVE_KEY_V1)).toBeNull();
    const s = readSave() as SaveV2;
    expect(hasProgress(s)).toBe(false);
    expect(s.settings.hintSpeed).toBe('soon');
  });

  it('private mode: nothing is stored, the game plays on, and the menu is told', () => {
    useStorage(new BrokenKV());
    expect(probeStorage()).toBe(false);
    expect(saveStatus.available).toBe(false);
    expect(readSave()).toBeNull();
    expect(() => flushSave()).not.toThrow();
    useStorage(null);
    expect(probeStorage()).toBe(false);
    useStorage(kv);
    expect(probeStorage()).toBe(true);
  });
});

describe('safe spots (7.3)', () => {
  const flat = (): number => 0;
  // a cliff: flat at 0 for x < 10, a 60° wall from 10 to 12, flat at 3.5 beyond
  const cliff = (x: number): number => (x < 10 ? 0 : x < 12 ? (x - 10) * Math.tan((60 * Math.PI) / 180) : 3.46);

  it('slope test: flat is safe, a wall is not, and 2 m from a cliff edge is required', () => {
    expect(slopeDeg(flat, 0, 0)).toBe(0);
    expect(slopeDeg(cliff, 11, 0)).toBeGreaterThan(55);
    const ok = makeSlopeSafe(cliff);
    expect(ok(2, 0)).toBe(true);
    expect(ok(9, 0)).toBe(false); // within 2 m of the edge
    expect(ok(11, 0)).toBe(false);
    expect(ok(15, 0)).toBe(true);
  });

  it('remembers a spot every 5 s on safe ground while playing, never in the air or in cinematics', () => {
    safe.isSafe = makeSlopeSafe(cliff);
    const live = { playing: true, grounded: true, x: 2, z: 0, face: 1 };
    for (let i = 0; i < 49; i++) tickSave(0.1, live);
    expect(safe.spots.length).toBe(0);
    tickSave(0.1, live);
    tickSave(0.1, live);
    expect(safe.spots).toEqual([{ x: 2, z: 0, face: 1 }]);
    live.grounded = false;
    live.x = 30;
    for (let i = 0; i < 60; i++) tickSave(0.1, live);
    live.grounded = true;
    live.playing = false;
    for (let i = 0; i < 60; i++) tickSave(0.1, live);
    live.playing = true;
    live.x = 11; // on the cliff face
    for (let i = 0; i < 60; i++) tickSave(0.1, live);
    expect(safe.spots.length).toBe(1);
  });

  it('a save in the air / on ice / mid-carry resumes at the nearest safe spot; a safe spot resumes where it is', () => {
    noteSafeSpot(0, 0, 0.5);
    noteSafeSpot(20, 0, 1.5);
    noteSafeSpot(20.5, 0.2, 1.6); // within 1 m: replaces the last one
    expect(safe.spots.length).toBe(2);
    expect(restoreSpot({ x: 18, z: 3, face: 3 }, false)).toEqual({ x: 20.5, z: 0.2, face: 1.6 });
    expect(restoreSpot({ x: 18, z: 3, face: 3 }, true)).toEqual({ x: 18, z: 3, face: 3 });
    safe.spots.length = 0;
    expect(restoreSpot({ x: 18, z: 3, face: 3 }, false)).toEqual({ x: 18, z: 3, face: 3 }); // nowhere better known
  });

  it('keeps at most 12 spots', () => {
    for (let i = 0; i < 30; i++) noteSafeSpot(i * 5, 0, 0);
    expect(safe.spots.length).toBe(12);
    expect(safe.spots[11].x).toBe(145);
  });

  it('an arm-carried item is put down at Bolt\'s feet; back-carried items stay on his back', () => {
    const s = { ...emptySave(), chapter: 2, arms: 'kit', back: ['relay-2'], bolt: { x: 10, z: 10, face: 0 } };
    const r = dropArms(s);
    expect(r.arms).toBeNull();
    expect(r.back).toEqual(['relay-2']);
    const kit = r.placed.find((p) => p.id === 'kit')!;
    expect(kit.x).toBeCloseTo(10);
    expect(kit.z).toBeCloseTo(10.8);
  });
});
