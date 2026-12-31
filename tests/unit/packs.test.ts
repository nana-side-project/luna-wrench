// The later packs of assets (core/packs.ts): fetched after play has begun, never an error, never a hold on the story.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PACK } from '../../src/config/tuning';
import { dropPack, needPack, onPack, packFrom, packIO, packPhase, resetPacks, tickPacks, wantPack } from '../../src/core/packs';

const real = { ...packIO }, wait = async (): Promise<void> => { await Promise.resolve(); await Promise.resolve(); };
let done: string[] = [], load = vi.fn(async (): Promise<void> => {});
const run = async (secs: number, playing = true, calm = true): Promise<void> => {
  for (let t = 0; t < secs; t += 0.1) {
    tickPacks(0.1, playing, calm);
    await wait();
  }
};
beforeEach(() => {
  resetPacks();
  done = [];
  load = vi.fn(async () => {});
  packIO.load = () => load();
  packIO.inBuild = () => true;
  packIO.drop = vi.fn();
  onPack('cabin', () => [() => void done.push('a'), async () => void done.push('b'), () => void done.push('c')]);
});
afterEach(() => Object.assign(packIO, real));

describe('in the background', () => {
  it('nothing is fetched before play, nor in its first seconds', async () => {
    await run(30, false);
    await run(PACK.startAfter - 0.5);
    expect(load).not.toHaveBeenCalled();
    await run(1);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('a save opened at a reward does not wait: a movie may be next', async () => {
    tickPacks(0.1, false, true, true);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('is made ready one step at a time while Bolt stands still', async () => {
    await run(PACK.startAfter + 0.3);
    expect(done.length).toBeLessThan(3);
    await run(3 * PACK.stepGap + 0.5);
    expect(done).toEqual(['a', 'b', 'c']);
    expect(packPhase('cabin')).toBe('ready');
  });
  it('but does not wait for ever for him to stand still', async () => {
    await run(PACK.startAfter + 0.5, true, false);
    expect(done).toEqual([]);
    await run(3 * (PACK.stepPatience + PACK.stepGap) + 2, true, false);
    expect(done).toEqual(['a', 'b', 'c']);
  });
  it('tries again after a failure', async () => {
    load.mockRejectedValueOnce(new Error('offline'));
    await run(PACK.startAfter + 0.5);
    expect(packPhase('cabin')).toBe('failed');
    await run(PACK.retry[0] + 3);
    expect(load).toHaveBeenCalledTimes(2);
    expect(packPhase('cabin')).toBe('ready');
  });
});

it('what a chapter wants soon is fetched at once, also while nothing is played', async () => {
  wantPack('cabin');
  wantPack('cabin');
  wantPack('workshop'); // nobody has said how it is made ready: nothing happens
  await wait();
  expect(load).toHaveBeenCalledTimes(1);
  expect(packPhase('cabin')).toBe('steps');
  expect(done).toEqual([]);
});
describe('a server that never answers', () => {
  it('is asked again after a while, and whichever answer comes first is taken, once', async () => {
    let first = (): void => {};
    load.mockImplementationOnce(() => new Promise<void>((r) => (first = r)));
    await run(PACK.startAfter + 1);
    expect(packPhase('cabin')).toBe('loading');
    await run(PACK.stalled + PACK.retry[0] + 3);
    expect(load).toHaveBeenCalledTimes(2);
    expect(packPhase('cabin')).toBe('ready');
    first();
    await run(2);
    expect(packPhase('cabin')).toBe('ready');
    expect(done).toEqual(['a', 'b', 'c']);
  });
});

describe('when the story needs it', () => {
  const clock = (): { now: () => number; frame: () => Promise<void> } => {
    let t = 0;
    return { now: () => t, frame: async () => { t += 30; await wait(); } };
  };
  it('fetches at once and finishes every step', async () => {
    const c = clock();
    expect(await needPack('cabin', PACK.late, c.frame, c.now)).toBe(true);
    expect(done).toEqual(['a', 'b', 'c']);
  });
  it('a late pack ends in a calm no, and is still there for the next time', async () => {
    let arrive = (): void => {};
    load.mockImplementationOnce(() => new Promise<void>((r) => (arrive = r)));
    const c = clock();
    expect(await needPack('cabin', PACK.late, c.frame, c.now)).toBe(false);
    expect(c.now()).toBeLessThan(PACK.late + 100);
    arrive();
    await wait();
    expect(await needPack('cabin', PACK.late, c.frame, c.now)).toBe(true);
  });
  it('a pack that fails, breaks or is not in the build is a no, not an error', async () => {
    const c = clock();
    load.mockRejectedValueOnce(new Error('offline'));
    expect(await needPack('cabin', PACK.late, c.frame, c.now)).toBe(false);
    resetPacks();
    onPack('cabin', () => [() => { throw new Error('no memory'); }]);
    expect(await needPack('cabin', PACK.late, c.frame, c.now)).toBe(false);
    resetPacks();
    packIO.inBuild = () => false;
    onPack('cabin', () => []);
    const before = load.mock.calls.length;
    expect(await needPack('cabin', PACK.late, c.frame, c.now)).toBe(false);
    await run(PACK.startAfter + 5);
    expect(load.mock.calls.length).toBe(before);
  });
});

describe('thrown away', () => {
  const ask = (): Promise<boolean> => needPack('cabin', PACK.late, wait, (() => { let t = 0; return () => (t += 30); })());
  it('is not fetched again by itself, but for who needs it, and made ready once more', async () => {
    expect(await ask()).toBe(true);
    dropPack('cabin');
    dropPack('cabin');
    dropPack('workshop'); // nobody knows it: nothing happens
    expect(packPhase('cabin')).toBe('idle');
    expect(packIO.drop).toHaveBeenCalledWith('cabin');
    await run(PACK.startAfter + 20);
    expect(load).toHaveBeenCalledTimes(1);
    expect(await ask()).toBe(true);
    expect(load).toHaveBeenCalledTimes(2);
    expect(done).toEqual(['a', 'b', 'c', 'a', 'b', 'c']);
  });
  it('while it is still on its way: what comes then is let go again', async () => {
    let arrive = (): void => {};
    load.mockImplementationOnce(() => new Promise<void>((r) => (arrive = r)));
    wantPack('cabin');
    dropPack('cabin');
    vi.mocked(packIO.drop).mockClear();
    arrive();
    await wait();
    expect(packPhase('cabin')).toBe('idle');
    expect(packIO.drop).toHaveBeenCalledTimes(1);
  });
  it('in the middle of a step that builds in the background', async () => {
    let built = (): void => {};
    resetPacks();
    onPack('cabin', () => [() => new Promise<void>((r) => (built = r))]);
    wantPack('cabin');
    await wait();
    const yes = ask();
    await wait();
    dropPack('cabin');
    built();
    expect(await yes).toBe(false);
    expect(packPhase('cabin')).toBe('idle');
  });
});
it('a pack with a gate waits for it, and holds up no other', async () => {
  let open = false;
  const names: string[] = [];
  resetPacks();
  packIO.load = async (n) => void names.push(n);
  onPack('workshop', () => []);
  onPack('cabin', () => []);
  packFrom('workshop', () => open);
  await run(PACK.startAfter + 5);
  expect(names).toEqual(['cabin']);
  open = true;
  await run(1);
  expect(names).toEqual(['cabin', 'workshop']);
});
