// The movies say exactly what docs/design/story.md says, and the code that runs them stays free of their words.
import { describe, expect, it } from 'vitest';
import story from '../../docs/design/story.md?raw';
import a from '../../src/story/movies/a-lamps.ts?raw';
import b from '../../src/story/movies/b-three-days.ts?raw';
import c from '../../src/story/movies/c-lower-letters.ts?raw';

const JA = /[ぁ-んァ-ヶ一-龠]/;
/** Strings with Japanese in them, comments left out. */
const words = (src: string): string[] => [...src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '').matchAll(/'([^'\n]*)'/g)].map((m) => m[1]!).filter((s) => JA.test(s));

describe('the words of the movies', () => {
  it('come from the approved story, letter for letter', () => {
    const all = [...words(a), ...words(b), ...words(c)];
    expect(all.length).toBeGreaterThan(15);
    for (const w of all) expect(story.includes(w), w).toBe(true);
  });
  it('systems hold none', () => {
    const src = import.meta.glob(['../../src/core/packs.ts', '../../src/world/cabin.ts', '../../src/world/dish.ts', '../../src/ui/movie-ui.ts', '../../src/actors/bolt-stage.ts', '../../src/render/stage.ts', '../../src/world/space.ts', '../../src/world/moon-map.ts', '../../src/config/space.ts', '../../src/world/ship-name.ts', '../../src/world/earth-line.ts', '../../src/actors/bolt-wipe.ts', '../../src/world/landing.ts', '../../src/world/landing-path.ts', '../../src/world/landing-way.ts', '../../src/world/flying-ship.ts', '../../src/world/memory-loss.ts', '../../src/world/memory-alone.ts', '../../src/world/memory-fade.ts', '../../src/config/memory.ts', '../../src/config/landing.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(src)).toHaveLength(21);
    for (const [f, s] of Object.entries(src)) expect(words(s), f).toEqual([]);
  });
});
