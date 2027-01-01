// The first iron, in line, the plates it becomes and the holds (docs/design/healing-ship/build.md, sections 2.3, 3 and 5).
// Whoever builds the line owns this file.

/** The line: grains, seconds, metres. How much iron the bench wants first is BENCH.raiseAt (config/tools.ts). */
export const LINE = {
  /** where he stands when it begins [x, z]: before the tear, bench and dark sand beside him */
  start: [7.6, -3.9],
  dark: 0.6, light: 0.9, // the picture stays dark, and comes back
  look: 4.6, // the view on the tear at the beginning, unless the player leaves it
  spark: 1.35, // s after she begins to speak: the torn line sparks (0.45 s later) into the last sound of her voice
  back: 900, // ms from there to the camera behind him
  /** the view on the tear: m from the ship to him and so much farther, never nearer than least; rad beside him, and beside the tear at most; m over the ground; how far down from the tear towards the ground it looks (0..1) */
  view: { back: 6.2, least: 12.5, side: 0.2, aside: 0.5, over: 1.3, down: 0.36 },
  clear: 1.83, // at the end the view goes back behind him, at most so far (rad) round from her side of him
  speakEvery: 8, // the ship tries to speak again
  comb: 36, // grains on his back until he is sent home with them
  seal: 24, // grains since the tool that close the tear, and ...
  plates: [8, 16, 24], // ... at which its last three plates do; the first comes with the bench's iron
  stuck: 40, // without progress for so long the goal glows, and the tear's light rises
  /** after the last grain: her windows rise; she speaks (puzzle 2 begins); the view goes back to him; who leaves it ends it, from `act` on */
  end: { swell: 2, voice: 2.3, most: 3.5, act: 0.8 },
} as const;
/** Plates after the line: one for each of these amounts handed in altogether, or for the first good hand-ins (at least `good` of a full back), whichever are more. */
export const PLATE_AT = { given: [60, 200, 500, 1000, 1700, 2600, 3800, 5200, 6800, 8600, 10500], good: 0.5, goodMost: 4 } as const;

/** How long the button is held (real seconds). */
export const HOLDS = {
  pale: 0.85,
  second: 0.6, // of it: the second, shorter stroke; there it also strikes metal, if a part is within reach
  dark: [0.7, 0.7, 0.6, 0.55], // one scoop after the other in one press
  teeth: [1, 0.8, 0.65, 0.5], // times this by level of the teeth
  give: [1, 1.6], // handing in: a little, and a full back; both hand-ins of the line take the longer one
} as const;
