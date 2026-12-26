// The looks and the moments of the workbench and of what Bolt wears: seconds, metres. (What it sells: config/tools.ts.)
export const BENCH_FEEL = {
  noBuy: 0.5, // s after it opened in which a tap buys nothing: the finger that opened it may still be down
  rest: 0.35, // s between two purchases; a double tap counts once
} as const;
