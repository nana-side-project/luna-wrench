// The volume sliders: the contract other audio code relies on (exact unity at the default, silence at 0), storage.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
let broken = false;
const fake = {
  getItem: (k: string): string | null => {
    if (broken) throw new Error('SecurityError');
    return store.get(k) ?? null;
  },
  setItem: (k: string, v: string): void => {
    if (broken) throw new Error('QuotaExceeded');
    store.set(k, v);
  },
};
const load = async (): Promise<typeof import('../../src/audio/volume')> => {
  vi.resetModules();
  return import('../../src/audio/volume');
};

beforeEach(() => {
  store.clear();
  broken = false;
  vi.stubGlobal('localStorage', fake);
});

describe('volume', () => {
  it('starts at 0.8 everywhere, which is a gain of exactly 1', async () => {
    const m = await load();
    expect(m.volume).toEqual({ master: 0.8, music: 0.8, sfx: 0.8 });
    for (const ch of m.CHANNELS) expect(m.gainOf(ch)).toBe(1);
  });

  it('is silent at 0, rises all the way, and stays under +4 dB at the top', async () => {
    const m = await load();
    expect(m.gainAt(0)).toBe(0);
    for (let i = 1; i <= 20; i++) expect(m.gainAt(i / 20)).toBeGreaterThan(m.gainAt((i - 1) / 20));
    expect(20 * Math.log10(m.gainAt(1))).toBeLessThan(4);
    expect(20 * Math.log10(m.gainAt(0.4))).toBeCloseTo(-12, 0); // half the way: clearly quieter
  });

  it('clamps, ignores broken numbers, and tells listeners only about changes', async () => {
    const m = await load();
    const cb = vi.fn();
    const stop = m.onVolume(cb);
    m.setVolume('music', 2);
    expect(m.volume.music).toBe(1);
    m.setVolume('music', 1);
    m.setVolume('music', NaN);
    expect(cb).toHaveBeenCalledTimes(1);
    m.setVolume('music', -1);
    expect(m.gainOf('music')).toBe(0);
    stop();
    m.setVolume('music', 0.5);
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it('remembers the positions on this device', async () => {
    (await load()).setVolume('sfx', 0.35);
    expect(JSON.parse(store.get('lw-volume') as string)).toEqual({ master: 0.8, music: 0.8, sfx: 0.35 });
    expect((await load()).volume.sfx).toBe(0.35);
  });

  it('falls back to the default for broken or missing stored values', async () => {
    const { parseVolume } = await load();
    const d = { master: 0.8, music: 0.8, sfx: 0.8 };
    for (const raw of [null, '', '{', 'null', '3', '{"master":"loud","music":7,"sfx":null}']) expect(parseVolume(raw)).toEqual(d);
    expect(parseVolume('{"master":0}')).toEqual({ ...d, master: 0 });
  });

  it('works for this visit when storage is blocked', async () => {
    broken = true;
    const m = await load();
    m.setVolume('master', 0.2);
    expect(m.volume.master).toBe(0.2);
  });
});
