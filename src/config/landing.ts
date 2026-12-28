// The ship comes down (docs/design/landing.md): the pictures of it on the real plain, for the opening (L0) and movie B (L1 to L6).
// Whoever builds the movies owns this file. What a number means and how it is drawn: world/landing.ts, world/landing-path.ts.

/** Her way over the ground from the first touch (t = 0) to where she lies. Metres, seconds, degrees. */
const X0 = -24, V0 = 8, V1 = 3;
export const DOWN = {
  x0: X0, v0: V0, v1: V1,
  /** the far bank of the hollow catches her feet */
  blow: (-X0 - V1 * 0.2) / ((V0 + V1) / 2),
  /** so long her upper half needs to fall over it */
  falls: 1.5,
  slope: -0.0417, sink: 2.1, hop: 1.1, hopUp: 0.34,
  /** Bolt's side goes ahead, turned by so much, until her last breath of gas swings it away from the blow */
  turn: -65, swing: [1.75, 3.7],
  /** she leans back so far as she comes in, and while her feet drag */
  approach: 13, lean: 5.5,
} as const;
/** The hour of the fall, the answer of puzzle 3 (TAU3). */
export const FALL_TAU = 0.54;

/** A row of numbers at a moment: the first is the time (s); between two rows everything moves smoothly. */
type Row = readonly number[];
export interface LandingShot {
  secs: number;
  /** the moment that stands for the shot with reduced motion */
  still: number;
  /** the ship: t, x, y, z of her feet (m); how far her nose leans to the east and to the south (degrees); how far she is still turned about herself */
  ship?: readonly Row[];
  /** or: her way over the ground, from this moment of it on */
  from?: number;
  /** the camera: t, x, y, z, and where it looks: x, y, z, then its angle and how far the picture is tilted (degrees) */
  cam: readonly Row[];
  /** her engine: t, strength */
  burn?: readonly Row[];
  /** breaths of gas: t, how long, azimuth and height on the ship, strength */
  gas?: readonly Row[];
  /** the camera trembles by so much (m): t, how much */
  shake?: readonly Row[];
  /** the eye opens this much wider (1: the hour's own exposure) */
  open?: number;
}
export const LANDING_SHOTS = {
  /** The opening: from the ground, the plain and the rabbit rock before us; she comes down out of the sky towards us. The ground stays in the picture, and she sinks to it: seen from below against the sky alone, she seemed to rise. */
  L0: {
    secs: 4.8, still: 2.7, // the picture goes with 「3、」 at about 3.9: by then she is close over the ground
    ship: [[0, -70, 34, -15, -50, 10, 40], [0.8, -64.5, 28, -11.5, -26, -20, 20], [1.55, -59.5, 22.5, -7.5, -56, 16, 4], [2.35, -53, 15.5, -2, -26, -16, -12], [3, -48.5, 10.5, 2.5, -44, 8, -24], [3.9, -42.5, 4.2, 6.2, -28, 3, -34], [4.8, -39, 1.4, 7.6, -20, 0, -40]],
    cam: [[0, -30, 1.5, 13, -62, 12, -10, 50, -3], [1.55, -30, 1.5, 13, -60, 11, -8, 50, 2], [2.7, -30, 1.5, 13, -53, 8.5, -2, 52, -2], [3.9, -30, 1.4, 13, -45, 6.4, 3, 56, 3], [4.8, -30, 1.4, 13, -42, 5, 4.6, 58, 3]],
    burn: [[0, 0], [0.3, 0], [0.45, 1.1], [1.3, 1.1], [1.45, 0], [2.1, 0], [2.25, 1.2], [3.1, 1.1], [3.2, 0.1], [3.35, 0.9], [3.45, 0.1], [3.6, 1.1], [4.8, 1]],
    gas: [[0.7, 0.35, -60, 8.6, 1.2], [1.55, 0.4, 120, 8.6, 1.2], [1.55, 0.4, -60, 2.4, 1], [2.45, 0.35, -40, 8.6, 1.2]],
    shake: [[0, 0.01], [2.2, 0.02], [3.9, 0.1], [4.8, 0.12]],
  },
  /** Flying beside her: over the rabbit rock, losing height, thrown over and caught again. */
  L1: {
    secs: 4.2, still: 2.2,
    ship: [[0, -84, 30, -6, -38, 0, -150], [1, -74, 24.5, -5, -52, 16, -146], [1.9, -65.5, 19.5, -4, -22, -14, -142], [2.9, -56, 14.8, -3, -47, 9, -140], [4.2, -45, 11, -2, -31, -2, -138]],
    cam: [[0, -72, 21, 24, -78, 27, -10, 50, 3], [2.1, -57, 12.5, 23, -61, 20.5, -8, 50, -2], [4.2, -40, 8, 21, -43.5, 14.5, -7, 50, 3]],
    burn: [[0, 0.2], [0.25, 1], [1.5, 1.1], [1.7, 0], [2.2, 0], [2.35, 1.2], [3.5, 1.1], [3.65, 0.1], [3.8, 0.8], [3.95, 0], [4.2, 0]],
    gas: [[0.9, 0.35, -75, 8.8, 1.1], [1.7, 0.4, 100, 8.8, 1.2], [1.7, 0.4, -80, 2.4, 0.8], [2.7, 0.3, -75, 8.8, 1]],
    shake: [[0, 0.03], [4.2, 0.03]],
  },
  /** From above her: a crater under her feet. Not there: she pushes herself sideways to where it is flat. */
  L2: {
    secs: 3.8, still: 2.4,
    ship: [[0, -31.6, 14.5, -8, -8, 2, 115], [0.7, -31.4, 12.6, -7.6, -10, -17, 115], [1.7, -30, 10.4, -4.4, -8, -11, 113], [2.6, -28.6, 9, -0.4, -10, 15, 112], [3.8, -27, 7.2, 1.3, -12, 1, 110]],
    cam: [[0, -54, 23, -5, -30, 7.6, -5, 54, 0], [3.8, -50.5, 19.5, -3, -28, 6.6, -2, 54, -2]],
    burn: [[0, 1], [0.7, 0.9], [0.9, 0.2], [1.3, 1.1], [3.6, 1]],
    gas: [[0.2, 1.3, 45, 8.8, 1.3], [0.25, 1.2, 45, 2.4, 1.2], [2.0, 0.6, -135, 8.8, 1.2]],
    shake: [[0, 0.02], [3.6, 0.03]],
  },
  /** From the soil: the engine throws the dust out flat, coughs, and catches her once more, close over the ground. */
  L3: {
    secs: 3, still: 1.7, open: 1.15,
    ship: [[0, -33.5, 12, 1.4, -20, 4, -48], [1, -30.8, 7.6, 1.3, -9, -7, -52], [1.8, -28.9, 5.2, 1.2, -19, 5, -58], [3, -26.4, 2.4, 1.1, -13, 0, -64]],
    cam: [[0, -14.5, 1.2, 10.5, -31, 9, 1, 58, 2], [3, -15, 1.1, 9.8, -26.4, 5, 1, 60, -1]],
    burn: [[0, 1], [0.8, 1.1], [0.9, 0.15], [1.05, 0.7], [1.15, 0.1], [1.3, 1.2], [2.6, 1.1], [2.75, 0.2], [2.85, 0.5], [3, 0]],
    gas: [[0.6, 0.3, 10, 8.8, 1], [1.4, 0.35, -170, 8.8, 1]],
    shake: [[0, 0.02], [3, 0.05]],
  },
  /** She touches, hops, a wing is torn off, and she drags. */
  L4: {
    secs: 2.5, still: 1.0, open: 1.15, from: -0.6,
    cam: [[0, -13.2, 1.0, 10.6, -26, 4.6, 0.6, 62, -2], [0.6, -13, 1.0, 10.4, -22.5, 4.2, 0.8, 62, -2], [2.5, -9, 1.4, 14, -12, 4.6, 0.4, 62, 2]],
    shake: [[0, 0.01], [0.58, 0.01], [0.64, 0.12], [1.2, 0.03], [1.68, 0.03], [1.74, 0.09], [2.5, 0.06]],
  },
  /** The bank of the hollow is ahead of her. Her last gas turns Bolt's side away from it. Then the blow. */
  L5: {
    secs: 3.25, still: 2.9, open: 1.35, from: 1.7,
    cam: [[0, 6.2, 1.9, -12, -8.5, 4.2, 0, 62, -2], [1.7, 5.8, 1.9, -12.2, -3.2, 4.2, 0, 62, 0], [3.25, 5.6, 2.0, -12.2, -0.6, 4.4, -0.3, 62, 3]],
    gas: [[0.05, 1.7, 60, 8.8, 1.7], [0.05, 1.7, -120, 2.4, 1.3]],
    shake: [[0, 0.05], [2.5, 0.05], [2.58, 0.2], [3, 0.05], [3.25, 0.02]],
  },
  /** All is still. The dust comes down in its slow arcs. */
  L6: {
    secs: 3.2, still: 2.8, open: 1.25, from: DOWN.blow + 1.2,
    cam: [[0, -6.4, 3.4, -13.4, -1.6, 3.6, -0.4, 54, 0], [3.2, -7.6, 4.0, -14.2, -2.0, 3.4, -0.4, 54, 0]],
  },
} as const satisfies Record<string, LandingShot>;
export type LandingShotName = keyof typeof LANDING_SHOTS;
