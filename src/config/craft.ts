// What Bolt does at the workbench when he makes the first of a tool: a list of steps, as config/mend.ts has them for the ship.
// Played by fx/bench-film.ts, the sums are in fx/craft-score.ts. Seconds, metres, radians.
// Places and views are in the bench's own frame: x along the table, y over the soil, z out from the ship; he works at [0, 0, 1.5]
// and the board stands at -z. Points on the piece are in the piece's own frame. `turned`: his heading there, 0: outwards, pi: to the bench.
import type { ToolId } from './tools';

export type P3 = readonly [x: number, y: number, z: number];
export interface Shot {
  eye: P3;
  look: P3;
}
/**
 * ton, ten, kan: blows (heavy, light, the last). lift: he takes the piece up and shows it. hang: it goes over to its place on him, and
 * sits there with the end of it. walk: he goes outwards. hop: a small leap. toss: he throws a lump over to the ship. draw: grains
 * beside him leap to his rake. turn: he only turns. All but the blows last `secs`.
 */
export type Deed = 'ton' | 'ten' | 'kan' | 'lift' | 'hang' | 'walk' | 'hop' | 'toss' | 'draw' | 'turn';
export interface Step {
  do: Deed;
  /** s from the moment before to this one */
  gap: number;
  secs?: number;
  /** a blow: where on the piece the wrench lands, and its note */
  aim?: P3;
  note?: string;
  /** he turns there, from the moment on */
  turned?: number;
  /** lift: where the piece is then (his own frame: x his left, z ahead), the way from its head to his hand, and how it is turned round that */
  held?: { at: P3; along: P3; roll?: number };
  /** hang, without a lift before it: the point of the piece his hand takes it by; or he only holds his arm there (his own frame) */
  grab?: P3;
  arm?: P3;
  /** walk: so far (m); hang: so high over the straight way */
  far?: number;
  /** the view goes there, in so many seconds */
  cam?: Shot & { secs: number };
}
export interface Craft {
  /** the piece on the table: where its origin (or its point `mid`) lies, how it is turned (about y, then upside down) */
  lie: { at: P3; yaw: number; mid?: P3; flip?: boolean };
  /** how hot it is worked, 0..1 */
  hot: number;
  /** his right hand on the table meanwhile */
  palm: P3;
  view: Shot;
  steps: readonly Step[];
  /** s after the last moment until the game goes on */
  end: number;
}

const { PI } = Math;
/** From his left, across the table: bench, iron and Bolt side by side before the sky. */
const TABLE: Shot = { eye: [-2.15, 1.7, 0.62], look: [0.1, 1.15, 0.8] };
/** Rake: the bar grows long under two heavy blows, then every light one draws out a tine. */
const tine = (i: number): P3 => [(i - 1.5) * 0.21, 0.2, 0];
export const CRAFT: Partial<Record<ToolId, Craft>> = {
  width: {
    lie: { at: [0, 1.24, 0.5], yaw: 1.25, flip: true },
    hot: 1,
    palm: [0.34, 1.04, 0.98],
    view: TABLE,
    steps: [
      { do: 'ton', gap: 0.72, aim: [-0.12, 0.2, 0], note: 'A3' },
      { do: 'ton', gap: 0.42, aim: [0.18, 0.2, 0], note: 'D4' },
      { do: 'ten', gap: 0.38, aim: tine(3), note: 'A4' },
      { do: 'ten', gap: 0.3, aim: tine(2), note: 'B4' },
      { do: 'ten', gap: 0.3, aim: tine(1), note: 'D5' },
      { do: 'ten', gap: 0.3, aim: tine(0), note: 'E5' },
      { do: 'kan', gap: 0.48, aim: [0, 0.2, 0], note: 'A5' },
      { do: 'lift', gap: 0.28, secs: 0.72, turned: -PI / 2 + 0.35, held: { at: [-0.52, 1.92, 0.36], along: [0.26, -0.1, -0.95], roll: 0.16 }, cam: { eye: [-2.95, 1.3, 1.9], look: [-0.1, 1.74, 1.45], secs: 0.85 } },
      { do: 'hang', gap: 1.42, secs: 0.72, turned: 0, cam: { eye: [-2.75, 1.75, 1.75], look: [0, 0.85, 1.2], secs: 0.6 } },
      { do: 'walk', gap: 0.5, secs: 2.6, far: 4.4, cam: { eye: [-2.5, 2.15, 1.9], look: [0, 0.62, 4.35], secs: 1.7 } },
    ],
    end: 2.75,
  },
  // four walls out of one torn sheet, one with each blow, and the rim; then it sits on his back and its lamps run through
  basket: {
    lie: { at: [0.05, 1, 0.45], yaw: 1.5, mid: [0, 0, -0.15] },
    hot: 0.22,
    palm: [0.36, 1.04, 0.95],
    view: TABLE,
    steps: [
      { do: 'ton', gap: 0.62, aim: [0, 0.12, -0.24], note: 'F#3' },
      { do: 'ten', gap: 0.27, aim: [-0.22, 0.16, -0.15], note: 'B3' },
      { do: 'ten', gap: 0.27, aim: [0.22, 0.16, -0.15], note: 'D4' },
      { do: 'ten', gap: 0.27, aim: [0, 0.16, 0], note: 'F#4' },
      { do: 'kan', gap: 0.4, aim: [0, 0.34, -0.15], note: 'B4' },
      { do: 'hang', gap: 0.24, secs: 0.72, far: 0.75, turned: 0.95, grab: [0.2, 0.34, -0.1], cam: { eye: [-2.05, 1.62, 0.8], look: [0.05, 1.12, 1.5], secs: 0.9 } },
      { do: 'hop', gap: 0.78, secs: 0.5 },
    ],
    end: 1.35,
  },
  // cuff, two rings, a clamp; it slips over his right arm, and a lump of sand goes over to the ship
  throw: {
    lie: { at: [0, 1.12, 0.5], yaw: 0.4, mid: [0, -0.22, 0] },
    hot: 0.55,
    palm: [0.34, 1.04, 0.98],
    view: TABLE,
    steps: [
      { do: 'ton', gap: 0.6, aim: [0, -0.15, 0], note: 'D4' },
      { do: 'ten', gap: 0.27, aim: [0, -0.15, 0.08], note: 'F#4' },
      { do: 'ten', gap: 0.27, aim: [0, -0.15, -0.08], note: 'A4' },
      { do: 'ten', gap: 0.27, aim: [0, -0.15, 0.08], note: 'B4' },
      { do: 'kan', gap: 0.4, aim: [0, -0.15, -0.1], note: 'D5' },
      { do: 'hang', gap: 0.2, secs: 0.42, far: 0.16, turned: -1.75, arm: [-0.42, 1.5, 0.6], cam: { eye: [-2.15, 1.6, 1.15], look: [0, 1.4, 1.35], secs: 0.45 } },
      { do: 'turn', gap: 0.72, turned: PI, cam: { eye: [-1.5, 2.05, 4.1], look: [0.3, 2.15, -1], secs: 0.6 } },
      { do: 'toss', gap: 0.35, secs: 1.4 },
    ],
    end: 1.8,
  },
  // two cores wound with copper, a turn with each blow; under his pack they draw the sand from both sides to the rake
  pull: {
    lie: { at: [0, 1.14, 0.45], yaw: 1.45, mid: [0, -0.08, -0.6] },
    hot: 0.35,
    palm: [0.36, 1.04, 0.95],
    view: TABLE,
    steps: [
      { do: 'ton', gap: 0.6, aim: [-0.33, 0, -0.6], note: 'A3' },
      { do: 'ten', gap: 0.27, aim: [0.33, 0, -0.6], note: 'D4' },
      { do: 'ten', gap: 0.27, aim: [-0.33, 0, -0.65], note: 'F#4' },
      { do: 'ten', gap: 0.27, aim: [0.33, 0, -0.65], note: 'A4' },
      { do: 'kan', gap: 0.4, aim: [0, 0, -0.6], note: 'D5' },
      { do: 'hang', gap: 0.2, secs: 0.55, far: 0.45, turned: 0, grab: [-0.3, -0.05, -0.55], cam: { eye: [-2.7, 1.9, 0.5], look: [0, 0.85, 1.9], secs: 0.8 } },
      { do: 'walk', gap: 0.6, secs: 1.7, far: 2.2, cam: { eye: [-2.2, 2.1, 0.9], look: [0, 0.55, 2.7], secs: 1.3 } },
      { do: 'draw', gap: 0.15, secs: 1.4 },
    ],
    end: 1.75,
  },
};
