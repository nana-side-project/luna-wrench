// The lines that wait (ui/line-queue.ts), how long a line stands, and the words kept for reading again (ui/words.ts).
import { beforeEach, describe, expect, it } from 'vitest';
import { TEXT, WORDS } from '../../src/config/tuning';
import { LineQueue, beatMs, readMs, type LinePlace, type Waiting } from '../../src/ui/line-queue';
import { clearWords, keepWord, loadWords, words, wordsData } from '../../src/ui/words';

const gone: string[] = [];
const line = (text: string, o: LinePlace = {}, t = 0, moment = 'a', scene = 0): Waiting => ({ text, o, t, moment, scene, n: 0, done: () => void gone.push(text) });
const all = (q: LineQueue, t = 0, scene = 0, moment = 'a'): string[] => {
  const out: string[] = [];
  for (let w = q.take(t, scene, moment); w; w = q.take(t, scene, moment)) out.push(w.text);
  return out;
};

describe('waiting lines', () => {
  beforeEach(() => void (gone.length = 0));

  it('are said in the order they were asked for', () => {
    const q = new LineQueue();
    q.add([line('1'), line('2')]);
    q.add([line('3')]);
    expect(all(q)).toEqual(['1', '2', '3']);
    expect(gone).toEqual([]);
  });

  it('a reaction goes first, several of one reaction in their order', () => {
    const q = new LineQueue(), now = { now: true };
    q.add([line('hint')]);
    q.add([line('here', now), line('it is', now)]);
    expect(all(q)).toEqual(['here', 'it is', 'hint']);
  });

  it('the same words wait only once', () => {
    const q = new LineQueue();
    q.add([line('hurry')]);
    expect(q.add([line('hurry')])).toBe(false);
    expect(gone).toEqual(['hurry']);
    expect(all(q)).toEqual(['hurry']);
  });

  it('a line whose moment or scene has passed is given up, and whoever waits for it goes on', () => {
    const q = new LineQueue();
    q.add([line('old', {}, 0, 'searching'), line('other scene', {}, 0, 'found', 1), line('new', {}, 0, 'found', 2)]);
    expect(q.take(0, 2, 'found')?.text).toBe('new');
    expect(gone).toEqual(['old', 'other scene']);
  });

  it('an answer to the moment is not said late, any other line is', () => {
    const q = new LineQueue();
    q.add([line('near', { brief: true }), line('hint')]);
    expect(all(q, TEXT.briefMs + 1)).toEqual(['hint']);
  });

  it('a line cut short comes back after the reaction that cut in, before what waited behind it', () => {
    const q = new LineQueue(), o = {};
    const lines = [line('1', o), line('2', o), line('3', o)];
    q.add(lines);
    const cut = q.take(0, 0, 'a')!;
    q.add([line('no', { now: true, brief: true })]);
    q.putBack(cut);
    expect(all(q)).toEqual(['no', '1', '2', '3']);
  });

  it('a reaction cut short by a newer one comes back before its own next line', () => {
    const q = new LineQueue(), o = { now: true };
    q.add([line('hint')]);
    q.add([line('a1', o), line('a2', o)]);
    const cut = q.take(0, 0, 'a')!;
    q.add([line('b', { now: true })]);
    q.putBack(cut);
    expect(all(q)).toEqual(['b', 'a1', 'a2', 'hint']);
  });

  it('clear() gives all of them up', () => {
    const q = new LineQueue();
    q.add([line('1'), line('2')]);
    q.clear();
    expect(q.length).toBe(0);
    expect(gone).toEqual(['1', '2']);
  });
});

describe('time to read', () => {
  it('longer lines stand longer, in play more than in a scene', () => {
    for (const n of [5, 15, 40]) {
      expect(readMs(n + 10)).toBeGreaterThan(readMs(n));
      expect(readMs(n)).toBeGreaterThan(beatMs(n));
    }
    // the longest line of chapter 1 (41 characters): at most about six characters a second have to be read
    expect(readMs(41)).toBeGreaterThan((41 / 6) * 1000);
  });
});

describe('ミラのことば', () => {
  beforeEach(clearWords);

  it('newest first; words said again move up instead of standing there twice', () => {
    ['a', 'b', 'a'].forEach(keepWord);
    expect(words()).toEqual(['a', 'b']);
  });

  it('keeps the last ones only', () => {
    for (let i = 0; i < WORDS.keep + 5; i++) keepWord('w' + i);
    expect(words()).toHaveLength(WORDS.keep);
    expect(words()[0]).toBe('w' + (WORDS.keep + 4));
  });

  it('survives a save, and a broken one does no harm', () => {
    ['a', 'b'].forEach(keepWord);
    const data = JSON.parse(JSON.stringify(wordsData()));
    clearWords();
    loadWords(data);
    expect(words()).toEqual(['b', 'a']);
    for (const bad of [null, undefined, 5, 'x', { a: 1 }, [1, null, 'ok', 'x'.repeat(WORDS.longest + 1)]]) loadWords(bad);
    expect(words()).toEqual(['ok']);
  });
});
