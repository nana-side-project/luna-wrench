// Chapter 2 framework rules that need no DOM: the widget owner rule (3.8), MiraVoice's queue (9 #7) and the
// chapter registry (states, requires, progress/solve, save and restore).
import { beforeEach, describe, expect, it } from 'vitest';
import { owner, pickOwner, type WidgetCandidate } from '../../src/ui/widget';
import { clearVoice, resetVoice, sayLine, tickVoice, voice, voiceOut, type VoiceLine } from '../../src/ui/mira-voice';
import {
  CH,
  activePuzzles,
  chapterRecords,
  enterChapter,
  progress,
  puzzleState,
  recapLine,
  registerChapter,
  resetChapters,
  restoreChapter,
  savePuzzles,
  solve,
} from '../../src/game/chapters';
import { hasHints, hintClock, hintStep, tickHints, hintCfg, hintOut, resetHints, ask } from '../../src/game/hints';
import type { ChapterPuzzle } from '../../src/game/puzzle';
import { emptySave } from '../../src/game/save';

/* ---------- widget owner ---------- */

const at = (x: number, z: number) => () => ({ x, y: 0, z });
const cands: WidgetCandidate[] = [
  { key: 'a', anchor: at(0, 0) },
  { key: 'b', anchor: at(30, 0) },
  { key: 'c', anchor: at(0, 40) },
];
function reset(): void {
  Object.assign(owner, { key: null, since: -1e9, tapKey: null, tapT: -1e9 });
}
function step(bx: number, bz: number, now: number): string | null {
  const k = pickOwner(owner, cands, bx, bz, now);
  if (k !== owner.key) {
    owner.key = k;
    owner.since = now;
  }
  return k;
}

describe('widget owner (3.8)', () => {
  beforeEach(reset);
  it('is the nearest anchor at first', () => {
    expect(step(28, 0, 0)).toBe('b');
  });
  it('switches only when another anchor is 8 m nearer, and not within 5 s of the last switch', () => {
    step(2, 0, 0); // a
    expect(step(13, 0, 10)).toBe('a'); // b is 17 m, a 13 m
    expect(step(17, 0, 11)).toBe('a'); // b 13 m, a 17 m: only 4 m nearer
    expect(step(20, 0, 12)).toBe('b'); // b 10 m, a 20 m: 10 m nearer, 12 s since the switch
    expect(step(1, 0, 14)).toBe('b'); // a is nearer by 28 m, but only 2 s since the switch
    expect(step(1, 0, 17.5)).toBe('a');
  });
  it('a tapped row owns the slot for 60 s', () => {
    step(1, 0, 0);
    owner.tapKey = 'c';
    owner.tapT = 1;
    expect(step(1, 0, 2)).toBe('c');
    expect(step(1, 0, 60)).toBe('c');
    expect(step(1, 0, 61.5)).toBe('a');
  });
  it('a solved (gone) owner hands over at once; no candidates gives no owner', () => {
    step(29, 0, 0);
    expect(pickOwner(owner, [cands[0], cands[2]], 29, 0, 1)).toBe('a');
    expect(pickOwner(owner, [], 0, 0, 1)).toBeNull();
  });
});

/* ---------- MiraVoice ---------- */

describe('MiraVoice queue', () => {
  let clock = 0;
  let said: string[] = [];
  let finishCur: (() => void) | null = null;
  beforeEach(() => {
    resetVoice();
    clock = 100;
    said = [];
    finishCur = null;
    voiceOut.now = () => clock;
    voiceOut.externalBusy = () => false;
    voiceOut.externalEnd = () => -1e9;
    voiceOut.speak = (l: VoiceLine) =>
      new Promise<void>((res) => {
        said.push(l.text);
        finishCur = res;
      });
  });
  const finish = async (): Promise<void> => {
    const f = finishCur;
    finishCur = null;
    f?.();
    await Promise.resolve();
    await Promise.resolve();
  };

  it('story goes before wrong replies, hints, gaze and ambient lines; one line at a time', async () => {
    void sayLine({ text: 'first', prio: 'hint' });
    void sayLine({ text: 'amb', prio: 'ambient' });
    void sayLine({ text: 'gaze', prio: 'gaze' });
    void sayLine({ text: 'hint2', prio: 'hint' });
    void sayLine({ text: 'wrong', prio: 'wrong', kind: 'w' });
    void sayLine({ text: 'story', prio: 'story' });
    expect(said).toEqual(['first']);
    expect(voice.busy).toBe(true);
    await finish();
    expect(said).toEqual(['first', 'story']);
    await finish();
    await finish();
    expect(said).toEqual(['first', 'story', 'wrong', 'hint2']);
    await finish();
    // gaze/ambient wait 12 s after any line
    tickVoice();
    expect(said.length).toBe(4);
    clock += 12.5;
    tickVoice();
    expect(said[4]).toBe('amb'); // the gaze line, queued 12.5 s ago, was stale (> 10 s) and dropped
  });

  it('the same kind of wrong reply at most once per 8 s', async () => {
    void sayLine({ text: 'w1', prio: 'wrong', kind: 'relay' });
    await finish();
    clock += 3;
    void sayLine({ text: 'w2', prio: 'wrong', kind: 'relay' });
    void sayLine({ text: 'other', prio: 'wrong', kind: 'mirror' });
    await finish();
    expect(said).toEqual(['w1', 'other']);
    clock += 6;
    void sayLine({ text: 'w3', prio: 'wrong', kind: 'relay' });
    expect(said).toEqual(['w1', 'other', 'w3']);
  });

  it('a gaze line older than 10 s is dropped; it waits while chapter 1 code speaks', async () => {
    let ext = true;
    voiceOut.externalBusy = () => ext;
    const p = sayLine({ text: 'look', prio: 'gaze' });
    tickVoice();
    expect(said).toEqual([]);
    clock += 11;
    ext = false;
    tickVoice();
    await p; // resolved without being said
    expect(said).toEqual([]);
  });

  it('a line whose moment is over when its turn comes is not said, and the next one follows at once', async () => {
    let there = true;
    void sayLine({ text: 'first', prio: 'story' });
    const p = sayLine({ text: 'here it is', prio: 'story', fits: () => there });
    void sayLine({ text: 'still true', prio: 'story', fits: () => true });
    there = false;
    await finish();
    await p;
    expect(said).toEqual(['first', 'still true']);
  });

  it('clearVoice drops what is queued (a skipped cinematic)', async () => {
    void sayLine({ text: 'a', prio: 'story' });
    const b = sayLine({ text: 'b', prio: 'story' });
    clearVoice();
    await b;
    await finish();
    expect(said).toEqual(['a']);
  });
});

/* ---------- chapter registry ---------- */

function pz(key: string, extra: Partial<ChapterPuzzle> = {}): ChapterPuzzle & { started: number; data: unknown } {
  const p = {
    key,
    title: key.toUpperCase(),
    started: 0,
    data: null as unknown,
    start() {
      p.started++;
    },
    goal: () => ({ t: key, p: '' }),
    save: () => ({ k: key }),
    load(d: unknown) {
      p.data = d;
    },
    recap: () => `recap ${key}`,
    hints: { lines: ['1', '2', '3'] as [string, string, string], profile: 'normal' as const },
    ...extra,
  };
  return p;
}

describe('chapter registry', () => {
  beforeEach(() => {
    resetChapters();
    resetHints();
    hintOut.say = () => {};
    hintOut.speaking = () => false;
    hintCfg.enabled = true;
  });

  it('free order: a puzzle with requires waits for all of them; solving unlocks; hint ladders follow', async () => {
    const a = pz('x-a'), b = pz('x-b'), c = pz('x-c', { requires: ['x-a', 'x-b'] });
    let begun = 0;
    registerChapter({ id: 7, title: 'T', order: 'free', puzzles: [a, b, c], begin: () => void begun++, resume: () => {} });
    await enterChapter(7);
    expect(CH.current).toBe(7);
    expect(begun).toBe(1);
    expect(activePuzzles().map((p) => p.key)).toEqual(['x-a', 'x-b']);
    expect(puzzleState('x-c')).toBe('locked');
    expect(hasHints('x-a') && hasHints('x-b') && !hasHints('x-c')).toBe(true);
    solve('x-a');
    expect(puzzleState('x-c')).toBe('locked');
    expect(hasHints('x-a')).toBe(false);
    solve('x-b');
    expect(puzzleState('x-c')).toBe('active');
    expect(c.started).toBe(1);
    expect(activePuzzles().map((p) => p.key)).toEqual(['x-c']);
  });

  it('linear order: each needs the one before; progress() resets that hint clock', async () => {
    const a = pz('l-a'), b = pz('l-b');
    registerChapter({ id: 8, title: 'L', order: 'linear', puzzles: [a, b], begin: () => {}, resume: () => {} });
    await enterChapter(8);
    expect(activePuzzles().map((p) => p.key)).toEqual(['l-a']);
    hintCfg.target = () => 'l-a';
    for (let i = 0; i < 300; i++) tickHints(0.1, true);
    expect(hintClock('l-a')).toBeGreaterThan(29);
    progress('l-a');
    expect(hintClock('l-a')).toBe(0);
    solve('l-a');
    expect(activePuzzles().map((p) => p.key)).toEqual(['l-b']);
  });

  it('saves and restores states, flags, hint steps and clocks, data, and the recap line', async () => {
    const a = pz('s-a'), b = pz('s-b');
    registerChapter({ id: 9, title: 'S', order: 'free', puzzles: [a, b], begin: () => {}, resume: () => {} });
    await enterChapter(9);
    hintCfg.target = () => 's-b';
    ask('s-b');
    for (let i = 0; i < 125; i++) tickHints(0.1, true); // 12.5 s on s-b's hint clock
    solve('s-a');
    CH.times['s-b'] = 42;
    const save = { ...emptySave(), chapter: 9, puzzles: savePuzzles({}) };
    expect(save.puzzles['s-a'].state).toBe('solved');
    expect(save.puzzles['s-b']).toMatchObject({ state: 'active', hintStep: 1, time: 42, data: { k: 's-b' } });
    expect(save.puzzles['s-b'].hintClock).toBeCloseTo(12.5, 5);
    resetChapters();
    resetHints();
    b.started = 0;
    restoreChapter(save);
    expect(CH.current).toBe(9);
    expect(puzzleState('s-a')).toBe('solved');
    expect(puzzleState('s-b')).toBe('active');
    expect(b.started).toBe(0); // restored, not started again
    expect(b.data).toEqual({ k: 's-b' });
    expect(hintStep('s-b')).toBe(1); // the step never goes back
    expect(hintClock('s-b')).toBeCloseTo(12.5, 5); // the clock picks up where it was
    expect(recapLine(save)).toBe('recap s-b');
    expect(chapterRecords()).toEqual([
      { label: 'S-A', secs: 0, done: true },
      { label: 'S-B', secs: 42, done: false },
    ]);
  });
});
