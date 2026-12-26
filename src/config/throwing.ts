// The numbers of throwing a ball of sand and of the rake: seconds, metres, degrees. Their reach and width are tools
// (config/tools.ts, read from game/iron.ts's `kit`). They are those of the approved prototype.
export const THROW = {
  tap: 0.22, // s: a press shorter than that throws at once, a longer one stands and lets him turn finely
  windup: 0.2, letGo: 0.24, end: 0.6, // of the movement of his arm
  mouth: 2.8, // m: so near the ship's middle a ball is in
  wide: 4.5, // m beside it at which it still goes in
  centreM: 1.2, centreDeg: 3, centrePay: 1.3, // the middle: within that, she makes three tenths more of it
  touch: 1.6, // m: he picks a ball up by walking there
  gravity: 1.62,
  flight: [2.6, 0.03], // s in the air: a + b * m
  rollWait: 1.5, roll: 1.2, // until his first ball is in, every one comes home by itself after so long, in so long
  lying: 12, // balls that may lie about; an older one comes home to the ship
} as const;
export const RAKE = {
  up: 8, // m from the ship within which it is raised: what was just handed in does not cling again
  perM2: 2.4, // grains a layer of dark sand gives
} as const;
