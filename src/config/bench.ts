// The looks and the moments of the workbench: seconds, metres, radians. (What it sells: config/tools.ts.)
export const BENCH_FEEL = {
  noBuy: 0.5, // s after it opened in which a tap buys nothing: the finger that opened it may still be down
  back: 0.9, // ... and after a scene, in which he may have tapped the word that leaves: it lies where the page has its buttons
  rest: 0.35, // s without a tap until then, and between two purchases of the same tool; a double tap counts once
  /* the view while he works: from the side, bench and Bolt in the free part of the picture, the ship behind them */
  view: { round: 1, dist: 6.1, narrow: 0.9, over: 1.95, look: 1.05, out: 0.12, outNarrow: 0.2, room: 0.49, tight: [13, 6] }, // rad from straight outside; m from it, and more on a narrow screen; over the ground; what it looks at, over the ground and outside the bench's middle (and on a narrow screen); with less of the picture free than room, so much farther off and farther out for each part of it: his back, the basket and the rake stay clear of the page
  least: 0.3, most: 0.5, // share of the picture that is his, whatever the page leaves
  ease: 420, // ms to that view and back
  aside: 0.5, // s from there until the page comes, the first time: it never opens over him
  stand: 1.5, // m from its middle: where he works
  step: 5.5, // m/s, going round to it
  /* putting it together */
  raise: 2.6, settle: 0.5, // s; and until the page opens by itself, the first time
  /* making a tool */
  make: 1.8, more: 1.2, next: 0.9, hurry: 1.35, // s until it is on him: a new tool, a further level, and when more are waiting; and how much faster he works then
  hop: 0.22, // of it: from the plate onto him
  show: 0.45, proud: 0.35, // s he turns so that it is seen, and is pleased with it
  grains: 14, // specks that come over from the ship for it
} as const;
