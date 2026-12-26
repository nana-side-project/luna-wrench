// How Bolt mends the ship: for every part he fits a list of beats, and in each of them he does one thing and she changes by one
// step. Played by story/mending.ts, the sums are in story/mend-score.ts. Seconds, metres, degrees.
// Places on the ground are [az, r]: az from the porthole side, r from her axis; heights above the soil under her middle.
// Points on her are [az, r, y] in her own frame, and move with the joint they name.
import type { Joint } from '../world/ship-stance';

type P3 = readonly [number, number, number];

/** What a beat can change on her: 1 as the part before has left her .. 0 mended. dust: how much lies on her; part: how far the new part still stands out of its seat (of SEAT.out). */
export type Value = 'lean' | 'terminal' | 'nose' | 'loose' | 'fin110' | 'finL' | 'dust' | 'part';

/** Where the wrench lands. dir: which way it points there, up: its flat side (his own frame: x his left, z ahead). */
export interface Aim {
  at: P3;
  joint?: Joint;
  dir?: P3;
  up?: P3;
  /** 0..1: raised over his head instead of out beside it: wherever the picture shows him from his right */
  high?: number;
  /** 0..1: how deep he goes into the blow; twist: how far he stands turned to the left (rad) */
  crouch?: number;
  twist?: number;
}
/** Where he stands: a place, or `out` metres outside a point of her (side: to his right of it). off: his feet are so high above the soil. */
export type Spot = ({ on: readonly [az: number, r: number] } | { out: number; side?: number; of: Aim }) & { off?: number };
export interface Shot {
  eye: P3;
  look: P3;
}
/** ton, ten, kan: blows. turn: a pull at the wrench, tap: a small one. set: the part comes to its place. go: he goes somewhere. Blows wait for the player's finger, the others come by themselves. */
export type Deed = 'set' | 'go' | 'ton' | 'ten' | 'kan' | 'turn' | 'tap';
export interface Beat {
  do: Deed;
  /** from the moment before to this one, when he works in his own rhythm */
  gap: number;
  /** he is on his way for `secs` and there `early` before the moment (a step after a blow begins STEP.after it); high: how high he leaps */
  way?: { secs: number; early?: number; high?: number };
  /** where he stands from then on; without it he stays */
  spot?: Spot;
  aim?: Aim;
  /** what she comes to with this beat */
  to?: Partial<Record<Value, number>>;
  /** how long that takes, and how far it goes beyond (share of the way) */
  secs?: number;
  over?: number;
  /** what hangs loose on her swings on by so much */
  shake?: number;
  /** new pieces (world/ship-mend.ts) that hold it from now on */
  hold?: readonly string[];
  note?: string;
  /** soil thrown up at the low foot: [s after the moment, grains, m/s, clouds]; shed: dust runs off her */
  soil?: readonly (readonly [number, number, number, number])[];
  shed?: number;
  /** two heartbeats in her, and her windows dip */
  beats?: boolean;
  /** the view moves on, from the moment (or with his way, `early` seconds before he sets out) */
  cam?: { to: Shot; secs: number; early?: number };
}
export interface Score {
  from: Spot;
  cam: Shot;
  /** the part he brings sits here, and slides in from outside along this azimuth */
  seat?: { at: P3; az: number };
  beats: readonly Beat[];
  /** the wide picture after the last blow; without it the scene ends WIDE.after later (the plates) */
  wide?: Shot;
  /** where he stands afterwards */
  end: readonly [az: number, r: number];
}

/** The hand and the clock. fall: from raised to the metal (a tap is heard after so long); rest: the wrench lies on the metal. */
export const BLOW = {
  fall: 0.12, rest: { ton: 0.035, ten: 0.03, kan: 0.06, turn: 0.1, tap: 0.03, set: 0, go: 0 }, up: 0.42,
  /** shortest time between two blows, and from arriving or setting the part to the first one */
  least: 0.36, first: { set: 0.36, go: 0.16 },
  /** nobody touches anything: so long he waits, and then works on alone in this rhythm */
  wait: 1.2, alone: 0.95,
  /** a tap on the way makes the way so much faster */
  hurry: 1.6,
  /** a step after a blow begins so long after it */
  step: 0.12,
} as const;
/** The stick: pushed over `on` for `secs` it ends the scene; one that is pushed already must come back under `off` first. ease: what is left eases home, then: until the reward. */
export const LEAVE = { on: 0.5, off: 0.2, secs: 0.25, ease: 0.5, then: 0.45 } as const;
/** After the last blow: the picture rests, draws back, rests. A tap ends it only after `tap`. still: with reduced motion. again: the new pieces glow once more, `apart` s from one to the next. */
export const WIDE = { after: 0.45, secs: 1.8, rest: 0.6, tap: 1.2, still: 1.5, apart: 0.15, again: 0.33, cool: 2.4 } as const;
/** New steel: how hot it comes, and how long it cools. */
export const STEEL = { hot: 0.4, cool: 2, snap: 0.09 } as const;
/** How far a new part stands out before he drives it in. */
export const SEAT = { out: 0.09 } as const;

/** The foot that is thrown out: he drives it home from outside. */
const FOOT: Aim = { at: [104, 2.55, 1.62], joint: 'leg', dir: [-0.35, -0.95, 0.75], crouch: 1 };
const PUMP: Aim = { at: [36, 1.6, 2.75], dir: [-0.15, -0.25, 1], crouch: 0.25 };
const BY_THE_FOOT: Spot = { out: 0.98, side: -0.1, of: FOOT };

export const MENDS: Readonly<Partial<Record<1 | 2 | 3 | 4, Score>>> = {
  // the pump: he sets it and drives it in, her heart beats; then three blows on the thrown-out foot, and she stands up
  1: {
    from: { on: [34, 4.2] },
    cam: { eye: [72, 5.6, 1.8], look: [46, 1.9, 1.8] },
    seat: { at: [36, 1.6, 2.75], az: 36 },
    beats: [
      { do: 'set', gap: 0.5, way: { secs: 0.38, early: 0.12, high: 0.07 }, spot: { on: [34, 3] }, aim: PUMP },
      { do: 'ton', gap: 0.5, aim: PUMP, to: { part: 0.4 }, secs: 0.16, note: 'D5' },
      { do: 'ten', gap: 0.6, aim: PUMP, to: { part: 0 }, secs: 0.16, note: 'E5', beats: true },
      { do: 'go', gap: 1.3, way: { secs: 0.9, high: 0.3 }, spot: BY_THE_FOOT, aim: FOOT, cam: { to: { eye: [47, 7.2, 1.9], look: [88, 2.7, 1.7] }, secs: 1.15, early: 0.4 } },
      { do: 'ton', gap: 0.42, spot: BY_THE_FOOT, aim: FOOT, to: { lean: 0.67, dust: 0.76 }, shake: 0.022, hold: ['cuff0'], note: 'F#5', soil: [[0, 18, 1.2, 0], [0.14, 14, 1, 4]], shed: 2 },
      { do: 'ten', gap: 0.62, way: { secs: 0.32 }, spot: BY_THE_FOOT, aim: FOOT, to: { lean: 0.33, dust: 0.72 }, shake: 0.022, hold: ['cuff1'], note: 'A5', soil: [[0, 18, 1.2, 0], [0.14, 14, 1, 4]], shed: 2, cam: { to: { eye: [47, 7.9, 1.9], look: [88, 2.7, 2] }, secs: 0.7 } },
      { do: 'kan', gap: 0.7, way: { secs: 0.32 }, spot: BY_THE_FOOT, aim: FOOT, to: { lean: 0, terminal: 0, dust: 0.66 }, over: 0.1, shake: 0.04, hold: ['cuff2'], note: 'D5', soil: [[0, 20, 1.3, 2], [0.22, 34, 1.9, 9]], shed: 8, cam: { to: { eye: [47, 9.4, 1.9], look: [88, 2.7, 2.8] }, secs: 0.8 } },
    ],
    wide: { eye: [12, 14.8, 2], look: [0, 0, 5.1] },
    end: [72, 7.5],
  },
};
