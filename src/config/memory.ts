// How the landing damages Mira's memory (docs/design/landing.md): seconds since the blow. The picture (world/memory-loss.ts), the sounds
// (movie B, tools/render-audio.mjs) and the tests read the same numbers.
export const LOSS = {
  /** a cable is torn out of the wall: one short */
  short: 0.4,
  /** its current runs along the others into the head of her column */
  run: [0.8, 1.25],
  /** the picture cuts to her screen */
  near: 1.7,
  /** each of the five pictures comes; the first is the photo of puzzle 1 and stays longest */
  pictures: [1.5, 2.5, 2.85, 3.2, 3.55],
  /** the last one slips away from her, and what she gets back of it: when, how much of it (from the top), how bright */
  slips: 4.15,
  catches: [[4.42, 0.72, 0.62], [4.8, 0.4, 0.36], [5.14, 0.12, 0.2]],
  /** the screen is dark */
  dark: 5.3,
  /** and the movie goes on */
  secs: 5.6,
} as const;
/** What the pictures sing as they come (Hz): down the scale of the game. */
export const PICTURE_NOTES = [1174.7, 987.8, 880, 740, 659.3] as const;
