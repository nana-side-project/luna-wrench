// What of her words a game that goes on still says (ui/words.ts), also with a save from before chapter 1's words were changed
// (2026-12-30), and what she answers in the wrong shadows of puzzle 4 (puzzles/p4-wrong.ts).
import { beforeEach, describe, expect, it } from 'vitest';
import { wrongShadow } from '../../src/puzzles/p4-wrong';
import { clearWords, keepWord, loadWords, stillToSay } from '../../src/ui/words';

describe('the first words of a puzzle, in a game that goes on', () => {
  beforeEach(clearWords);

  it('those she has not said yet, in their order', () => {
    expect(stillToSay(['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
    keepWord('a');
    expect(stillToSay(['a', 'b', 'c'])).toEqual(['b', 'c']);
    keepWord('b');
    keepWord('c');
    expect(stillToSay(['a', 'b', 'c'])).toEqual([]);
  });

  it('an old save that has heard the last one hears none of the new ones', () => {
    loadWords(['old a', 'old b', 'c', 'a hint']);
    expect(stillToSay(['new a', 'new b', 'new b2', 'c'])).toEqual([]);
  });

  it('an old save left in the middle hears the new ones from the start', () => {
    loadWords(['old a']);
    expect(stillToSay(['new a', 'new b', 'c'])).toEqual(['new a', 'new b', 'c']);
  });
});

describe('the wrong shadows of puzzle 4', () => {
  it('the first is cold, the next is cold too, then in turn', () => {
    wrongShadow.n = 0;
    const said = [1, 2, 3, 4].map(() => wrongShadow.next());
    expect(said[0]).toMatch(/^寒い……/);
    expect(said[1]).toMatch(/^ここも寒いね。/);
    expect(said.slice(2)).toEqual(said.slice(0, 2));
  });

  it('a new search begins with the first again', () => {
    wrongShadow.next();
    wrongShadow.n = 0;
    expect(wrongShadow.next()).toMatch(/^寒い……/);
  });

  it('a game that goes on: not the one she said last', () => {
    wrongShadow.n = 0;
    const [cold, too] = [wrongShadow.next(), wrongShadow.next()];
    for (const [said, next] of [[[], cold], [['a hint', cold], too], [[too, cold], cold], [[cold, too], too]] as const) {
      wrongShadow.goOn(said);
      expect(wrongShadow.next()).toBe(next);
    }
  });
});
