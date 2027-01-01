// The tools of the workbench as data: what each level costs, when it opens and what it gives (docs/design/gathering.md,
// tables A and B). Pure numbers: the rules are in game/tools.ts, the words in the chapters' content, the looks with the
// bench and with Bolt's gear. Prices and values are provisional; only this file knows them.

export type ToolId = 'width' | 'basket' | 'throw' | 'pull' | 'legs' | 'teeth' | 'aim' | 'auto';

export interface ToolLevel {
  /** grains; 0: free */
  price: number;
  /** what this level gives, in the unit of its line */
  v: number;
  /** the chapter it opens in, ... */
  ch: 1 | 2 | 3 | 5;
  /** ... and the part of chapter 1 that must be on the ship: 1 pump, 2 antenna, 3 navigation core */
  part: 1 | 2 | 3;
  /** levels he must have made before, of whichever tool */
  made?: number;
}
export interface ToolLine {
  /** what he has without the tool */
  base: number;
  levels: readonly ToolLevel[];
  /** false: planned, but its effect is not in the game yet, so the bench never speaks of it */
  ready: boolean;
}

const at = (ch: 1 | 2 | 3 | 5, price: number, v: number): ToolLevel => ({ price, v, ch, part: 1 });
const after = (part: 2 | 3, price: number, v: number): ToolLevel => ({ price, v, ch: 1, part });
/** In the order in which they always stand. The last level of a line is its MAX. */
export const TOOLS: Readonly<Record<ToolId, ToolLine>> = {
  /** m: the rake he pulls behind him (0: none) */
  width: { base: 0, ready: true, levels: [at(1, 12, 0.8), at(1, 260, 1.3), at(1, 900, 2.1), at(2, 6000, 3.4), at(5, 12000, 5.4)] },
  /** grains his back holds */
  basket: { base: 40, ready: true, levels: [at(1, 90, 100), at(1, 520, 260), at(1, 900, 700), at(3, 8000, 1900)] },
  /** m a ball of sand flies */
  throw: { base: 14, ready: true, levels: [at(1, 150, 22), at(1, 700, 34), at(2, 3500, 50), at(5, 8000, 70)] },
  /** m on each side of the rake from which the grains come along; the first one is a present, after three things made */
  pull: { base: 0, ready: true, levels: [{ ...at(1, 0, 0.5), made: 3 }, { ...at(1, 900, 1), made: 3 }, at(2, 5000, 1.6), at(5, 13000, 2.4)] },
  /** times his speed on foot */
  legs: { base: 1, ready: false, levels: [after(2, 340, 1.1), after(2, 1100, 1.21), at(2, 6500, 1.34)] },
  /** layers of the dark sand the rake reaches */
  teeth: { base: 1, ready: false, levels: [after(2, 600, 2), after(2, 1300, 3), at(3, 8000, 4)] },
  /** degrees beside the ship a throw may point and still goes in */
  aim: { base: 0, ready: false, levels: [after(2, 0, 12), after(2, 1500, 30), at(3, 5000, 180)] },
  /** 0 by hand, 1 as he passes the ship, 2 a full back throws by itself from 0.7 of his reach, 3 from all of it */
  auto: { base: 0, ready: false, levels: [after(2, 400, 1), after(3, 500, 2), at(3, 6000, 3)] },
};
export const TOOL_IDS = Object.keys(TOOLS) as readonly ToolId[];

export const BENCH = {
  raiseAt: 12, // grains handed in altogether from which the ship melts enough iron for it: the wreck beside her can be put together
  first: 'width' as ToolId, // the one tool there is until the tear is closed
  tiles: 3, // tools he has not made yet that are shown at once until the second part is on the ship; from then on everything that is open
  at: [5.5, -6.1] as const, // m, x and z: on the side of the hatch, clear of the ways to the puzzles
  r: 0.9, // m: what he bumps into
  openR: 2.6, // m from which it can be opened
} as const;

/** 「作業台で強化する」 for whoever has forgotten the bench (docs/design/decisions.md, 作業台の案内): seconds. soon: after one that was cut short; near: m from the ship within which its clock runs. */
export const REMIND = { first: 90, again: 180, shown: 6, soon: 4, near: 25 } as const;
