// 「ここを掘る」 and the dig are one rule: whatever way he looks, where the words stand he finds the part, and only there.
import { describe, expect, it } from 'vitest';
import { ARM, faceTo, handAt, reach, within } from '../../src/game/dig-rules';

const HOME = { x: -10, z: 40 };
const PARTS: [string, number][] = [['pump', 6.5], ['antenna', 5.5], ['core', 6], ['igniter', 5.5]];
const from = (d: number, a = 0.7) => ({ x: HOME.x + Math.sin(a) * d, z: HOME.z + Math.cos(a) * d });

describe('digging', () => {
  for (const [name, hit] of PARTS)
    it(`${name}: found wherever it is announced, from no place where it is not`, () => {
      const wrong: string[] = [];
      for (let d = 0; d <= 14; d += 0.05)
        for (let turn = 0; turn < 6.28; turn += 0.2) {
          const p = from(d), face = faceTo(p, HOME) + turn, r = reach(p, face, HOME, hit), now = within(handAt(p, face), HOME, hit), turned = within(handAt(p, faceTo(p, HOME)), HOME, hit);
          if (r !== (now ? 'hand' : turned ? 'turn' : null)) wrong.push(`${d} m, ${turn}: ${r}`);
          if (!r) for (let f = 0; f < 6.28; f += 0.1) if (within(handAt(p, f), HOME, hit)) wrong.push(`${d} m: ${f} finds it unannounced`);
        }
      expect(wrong).toEqual([]);
    });
  it('standing still, only the distance counts, not the way he looks', () => {
    for (const [, hit] of PARTS)
      for (let turn = 0; turn < 6.28; turn += 0.1) {
        expect(reach(from(hit + ARM - 0.02), turn, HOME, hit)).not.toBeNull();
        expect(reach(from(hit + ARM + 0.02), turn, HOME, hit)).toBeNull();
      }
  });
  it('the antenna at the places of the outside test: 12.4, 10 and 6.9 m no, 5.3 and 4.1 m yes', () => {
    const says = (d: number) => [0, 1.57, 3.14, 4.71].map((t) => !!reach(from(d), faceTo(from(d), HOME) + t, HOME, 5.5));
    for (const d of [12.4, 10, 6.9]) expect(says(d)).toEqual([false, false, false, false]);
    for (const d of [5.3, 4.1]) expect(says(d)).toEqual([true, true, true, true]);
  });
});
