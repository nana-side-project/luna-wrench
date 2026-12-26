// The first iron, in line, and the longer holds (docs/design/healing-ship/build.md, sections 3 and 5). Whoever builds the
// line owns this file. Nothing here is used yet but for what game/holds.ts reads; the approved numbers of today stand in config/tuning.ts.

/** The line: grains, seconds, metres. */
export const LINE = {
  /** where he stands when it begins [x, z] */
  start: [7.6, -3.9],
  dark: 0.6,
  /** view on the tear, or his first movement */
  look: 3,
  /** the ship tries to speak again */
  speakEvery: 8,
  dig: 12,
  raise: 12,
  comb: 36,
  seal: 24,
  /** grains since the tool at which the last three plates of the tear close */
  plates: [8, 16, 24],
  /** without progress for so long the goal glows once */
  stuck: 40,
} as const;
/** Plates after the line: one for each of these amounts handed in altogether, and for the first good hand-ins (at least `good` of a full back). */
export const PLATE_AT = { given: [60, 200, 500, 1000, 1700, 2600, 3800, 5200, 6800, 8600, 10500], good: 0.5, goodMost: 4 } as const;

/** The holds to come (s). */
export const HOLDS = {
  fit: { all: 2.4, marks: [0.9, 1.4, 1.9] },
  pale: 0.85,
  dark: [0.7, 0.7, 0.6, 0.55],
  /** times this by level of the teeth */
  teeth: [1, 0.8, 0.65, 0.5],
  give: [1, 1.6],
} as const;
