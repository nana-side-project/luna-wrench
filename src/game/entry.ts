// What the start button begins, when that is not the game from its first scene: a trial that is played before the chapters lead to it
// (debug/dark-hooks.ts, by an address parameter). null: the game as always.
export const entry: { play: (() => void | Promise<void>) | null } = { play: null };
