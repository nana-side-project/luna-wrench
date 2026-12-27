// The numbers of throwing a ball of sand and of the rake: seconds, metres, degrees. Their reach and width are tools
// (config/tools.ts, read from game/iron.ts's `kit`). They are those of the approved prototype.
export const THROW = {
  tap: 0.22, // s: a press shorter than that throws at once, as he runs; a longer one stands and lets him turn finely
  windup: 0.2, letGo: 0.24, end: 0.6, // of the movement of his arm
  mouth: 2.8, // m his reach may fall short of the ship's middle: her hull stands out that far
  wide: 4.5, // m beside it at which it still goes in: the magnet in the hatch draws it
  centreM: 1.2, centreDeg: 3, centrePay: 1.3, centreFrom: 8, // the middle: within the larger of the two, and thrown from so far (m), she makes three tenths more of it
  turn: 1.6, turnFine: 0.5, fineDeg: 10, // rad/s while he aims, and slower so near the ship's direction
  slide: 0.006, slideDead: 8, // rad for each px the thumb on the button slides (half of it near the ship's direction), after so many px that do nothing: a tap stays a tap
  behind: 3, over: 0.3, // 1/s: the view comes round behind him while he aims, and up to this pitch (rad), to see over his head where it comes down
  touch: 1.6, // m: he picks a ball up by walking there
  gravity: 1.62,
  flight: [2.6, 0.03], // s in the air: a + b * m; where the land is in the way it goes higher, up to `most`
  most: 6, clear: 0.35, // s, and m it keeps over the ground
  rollWait: 1.5, // s a ball lies before the ship's magnet has it
  magnet: 12, roll: 1.2, lift: 3.9, hop: 0.7, // so near (m) it rolls to her by itself, so fast (m/s), and lifts off into the hatch from there, in so long (s)
  grab: 0.26, // s: a ball he walks up to is in his hand
  lying: 12, // balls that may lie about; an older one comes home to the ship
  edge: 85, // m from the ship: none comes down farther out
} as const;
/** What is seen of it (fx/throw-feel.ts). */
export const THROW_FEEL = {
  ball: [0.13, 0.17], // m: radius of the smallest, and how much a great load adds
  grow: 0.022, // of its size for each metre from the camera, in the air: it has to be followed
  call: 0.7, // how much its glow swells while it passes on the signal of puzzle 2
  dots: 18, // of the line he aims by
  bell: 0.65, // s: the ring at the hatch after a hit in the very middle
} as const;
export const RAKE = {
  up: 8, // m from the ship within which it is raised: what was just handed in does not cling again
  perM2: 2.4, // grains a layer of dark sand gives
  rod: [1.15, 1.15, 1.3, 1.45, 1.45], // m from his middle to the bar, by level
  cold: 0.02, // of a permanent shadow from which it is raised: frost is not for raking, and tells the way in puzzle 4
  lower: 16, lift: 9, // 1/s
  jump: 6, // m: he is somewhere else at once
  dark: 0.5, // s for which it still counts as pulled through dark sand
} as const;
export const RAKE_FEEL = {
  specks: 9, // drawn for a m² of dark sand
  dust: 5, // puffs a second for each metre of its width
  calmBy: 12, // s of raking without a stop until it is heard only half as loud
  quick: 8, // s: a back that is full in less than that would play its lamps like a run: only the middle one is heard
} as const;
