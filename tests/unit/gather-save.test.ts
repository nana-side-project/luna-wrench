// What an older build, or an accident, may have left in the storage: chapter 1 must go on from every one of them
// (game/ch1-save.ts), and the amounts of iron outlive a full storage (game/save.ts, entries beside the save).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fitted, mendCh1 } from '../../src/game/ch1-save';
import { hintAfter, hintEl } from '../../src/game/hints';
import { iron, loadIron, resetIron } from '../../src/game/iron';
import type { SaveData } from '../../src/game/puzzle';
import { SAVE_KEY, applyParts, clearSave, hasProgress, migrateV1, readAside, readSave, registerAside, registerSaveExt, saveCur, saveHooks, useStorage, writeAside, writeNow, type KV } from '../../src/game/save';
import { S, fresh, resetState } from '../../src/game/state';

/** A snapshot as the builds before the gathering time wrote it. */
const old = (o: Partial<SaveData>): SaveData => {
  const { gather: _g, lined: _l, held: _h, heldM: _m, lost: _c, ...s } = fresh();
  return { ...s, phase: 'play', opened: true, times: [83, 141, 205, 0], B: { x: 3, y: 0.2, z: 5 }, el: 12, tau: 0, rw: false, ...o };
};
const OLD: Record<string, [SaveData, { p: number; parts: number; carry?: boolean; rw?: boolean; done?: boolean }]> = {
  'before puzzle 1 is solved': [old({ p: 1 }), { p: 1, parts: 0 }],
  'puzzle 1, the pump in his arms': [old({ p: 1, matched: true, found: true, carry: true }), { p: 1, parts: 0, carry: true }],
  'the reward of puzzle 1': [old({ p: 1, phase: 'reward', matched: true, found: true, rw: true }), { p: 1, parts: 1, rw: true }],
  'inside puzzle 2': [old({ p: 2, matched: true, heard: true, hintLv: 3 }), { p: 2, parts: 1 }],
  'the reward of puzzle 2': [old({ p: 2, phase: 'cine', matched: true, found: true, rw: true }), { p: 2, parts: 2, rw: true }],
  'inside puzzle 3': [old({ p: 3, tau: 0.4, waited: true }), { p: 3, parts: 2 }],
  'the reward of puzzle 3': [old({ p: 3, phase: 'reward', found: true, rw: true }), { p: 3, parts: 3, rw: true }],
  'inside puzzle 4, the part just dug up': [old({ p: 4, found: true, matched: true }), { p: 4, parts: 3 }],
  'the reward of puzzle 4': [old({ p: 4, phase: 'reward', found: true, rw: true }), { p: 4, parts: 4, rw: true }],
  'the end of the chapter': [old({ p: 4, phase: 'end', done: true, found: true }), { p: 4, parts: 4, done: true }],
};
describe('chapter 1 snapshots', () => {
  it('keeps the clock of the lost player, and leaves it out where an older build had none', () => {
    expect('lost' in mendCh1(old({ p: 2 }))).toBe(false);
    expect(mendCh1(old({ p: 2, lost: 12.5 })).lost).toBe(12.5);
    expect(mendCh1(old({ p: 2, lost: -3 })).lost).toBe(0);
    expect('lost' in mendCh1(old({ p: 2, gather: true, lost: 9 }))).toBe(false);
  });
  for (const [name, [snap, want]] of Object.entries(OLD))
    it(`from before the gathering: ${name}`, () => {
      const s = mendCh1(JSON.parse(JSON.stringify(snap)));
      expect(s.gather).toBe(false);
      expect({ p: s.p, parts: fitted(s), carry: s.carry, rw: s.rw, done: s.done }).toEqual({ carry: false, rw: false, done: false, ...want });
      // nothing else of a sound save is touched
      expect(s).toMatchObject({ ...JSON.parse(JSON.stringify(snap)), waiting: false });
      expect(hasProgress(migrateV1(snap))).toBe(true);
    });
  it('knows whether a save has heard of the first iron in line', () => {
    expect('lined' in mendCh1(old({ p: 2 }))).toBe(false);
    expect(mendCh1(old({ p: 2, lined: 1 })).lined).toBe(1);
    expect(mendCh1(old({ p: 2, lined: 0, gather: true })).lined).toBe(0);
    expect('lined' in mendCh1(old({ p: 2, lined: 'x' as unknown as number }))).toBe(false);
  });
  it('the gathering time goes on as such, with the parts on the ship and none in his arms', () => {
    for (const p of [2, 3, 4]) {
      const s = mendCh1(old({ p, gather: true, found: true, carry: true, matched: true, heard: true }));
      expect(s).toMatchObject({ p, gather: true, found: false, carry: false, matched: false, heard: false, rw: false });
      expect(fitted(s)).toBe(p - 1);
    }
    expect(mendCh1(old({ p: 1, gather: true })).gather).toBe(false);
    expect(mendCh1(old({ p: 4, gather: true, done: true })).gather).toBe(false);
    expect(mendCh1(old({ p: 2, gather: true, rw: true })).gather).toBe(false);
  });
  it('damaged ones become something to go on from', () => {
    const junk = [{ opened: true }, { opened: true, p: 'x', times: null, B: null, tau: null, el: 'z' }, { opened: true, p: 99, phase: 'nowhere', B: { x: null, y: 0, z: 3 } }, { opened: true, p: -3, extra: 'no', times: [null, 'a'] }] as unknown as SaveData[];
    for (const j of junk) {
      const s = mendCh1(j);
      expect(s.p).toBeGreaterThanOrEqual(1);
      expect(s.p).toBeLessThanOrEqual(4);
      expect(s.phase).toBe('play');
      expect(s.times).toEqual([0, 0, 0, 0]);
      expect(s.B).toBeUndefined();
      expect([s.tau, s.el, s.held].every((v) => typeof v === 'number' && Number.isFinite(v))).toBe(true);
    }
  });
});

class Small implements KV {
  m = new Map<string, string>();
  constructor(public max: number) {}
  getItem = (k: string): string | null => this.m.get(k) ?? null;
  removeItem = (k: string): void => void this.m.delete(k);
  setItem(k: string, v: string): void {
    let n = v.length;
    for (const [q, t] of this.m) if (q !== k) n += t.length;
    if (n > this.max) throw new Error('QuotaExceeded');
    this.m.set(k, v);
  }
}
describe('storage', () => {
  let kv: Small;
  beforeEach(() => {
    kv = new Small(3000);
    useStorage(kv);
    saveCur.save = null;
    saveHooks.canWrite = () => true;
    registerAside('ground');
  });
  afterEach(() => useStorage(undefined));
  it('full: the ground is given up, the amounts are kept', () => {
    let v = { back: 1, pad: '' };
    registerSaveExt('iron', { save: () => v });
    expect(writeAside('ground', 'g'.repeat(1800))).toBe(true);
    expect(writeNow()).toBe(true);
    v = { back: 38, pad: 'p'.repeat(1200) };
    expect(writeNow()).toBe(true);
    expect(readAside('ground')).toBeNull();
    expect((JSON.parse(kv.getItem(SAVE_KEY)!) as { ext: { iron: typeof v } }).ext.iron.back).toBe(38);
    expect(writeAside('ground', 'g'.repeat(2900))).toBe(false); // no room beside the save: the save stays
    expect(readSave()?.ext.iron).toEqual(v);
  });
  it('whoever wrote the ground hears that it was given up, and may write it again', () => {
    let dropped = 0;
    let pad = '';
    registerAside('ground', () => dropped++);
    registerSaveExt('iron', { save: () => ({ pad }) });
    writeAside('ground', 'g'.repeat(1800));
    writeNow();
    expect(dropped).toBe(0);
    pad = 'p'.repeat(1200);
    writeNow();
    expect(dropped).toBe(1);
  });
  it('a page left on its title keeps what another tab has played since', () => {
    let back = 12;
    registerSaveExt('iron', { save: () => ({ back }) });
    writeNow();
    readSave(); // this page, at its title
    const mine = saveCur.save;
    back = 40; // the other one
    saveCur.save = null;
    writeNow();
    saveCur.save = mine;
    saveHooks.canWrite = () => false;
    const was = saveHooks.settings;
    saveHooks.settings = () => ({ ...was(), muted: true });
    writeNow();
    saveHooks.settings = was;
    expect(readSave()?.ext.iron).toEqual({ back: 40 });
    expect(readSave()?.settings.muted).toBe(true);
  });
  it('a damaged entry of the iron does not cost what the snapshot knows of the parts', () => {
    resetIron(2);
    loadIron('x');
    expect(iron.old).toBe(2);
    resetIron(2);
    loadIron({ back: 3 });
    expect([iron.old, iron.back]).toEqual([2, 3]);
    loadIron({ old: 1 });
    expect(iron.old).toBe(1);
    resetIron();
    expect(iron.old).toBe(0);
  });
  it('はじめから forgets the ground', () => {
    writeAside('ground', 'x');
    clearSave();
    expect(readAside('ground')).toBeNull();
  });
  it('つづきから of chapter 1 hands the iron back', () => {
    let got: unknown = null;
    registerSaveExt('iron', { save: () => ({ back: 7 }), load: (v) => (got = v) });
    writeNow();
    applyParts(readSave()!, [], ['iron']);
    expect(got).toEqual({ back: 7 });
  });
});

describe('the hint clock', () => {
  afterEach(() => resetState());
  it('does not count the time he gathered', () => {
    expect(hintEl(100, 'normal')).toBe(100);
    S.held = 30;
    expect(hintEl(100, 'normal')).toBe(70);
    expect(hintEl(100, 'soon')).toBe(140);
    expect(hintEl(100, 'off')).toBe(-Infinity);
    // after the match only what was gathered since counts
    expect(hintAfter(151, 100, 50, 'normal')).toBe(true);
    S.heldM = 10;
    expect(hintAfter(151, 100, 50, 'normal')).toBe(false);
    expect(hintAfter(161, 100, 50, 'normal')).toBe(true);
    expect(hintAfter(161, 100, 50, 'off')).toBe(false);
  });
});
