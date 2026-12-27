// How Bolt mends the ship: for every part he fits a list of beats, and in each of them he does one thing and she changes by one
// step. Played by story/mending.ts, the sums are in story/mend-score.ts. Seconds, metres, degrees.
// Places on the ground are [az, r]: az from the porthole side, r from her axis; heights above the soil under her middle.
// Points on her are [az, r, y] in her own frame, and move with the joint they name.
import type { Group } from '../world/ship-parts';
import type { Joint } from '../world/ship-stance';

type P3 = readonly [number, number, number];

/**
 * What a beat can change on her: 1 as the part before has left her .. 0 mended. dust: how much lies on her; part: how far the new part
 * still stands out of its seat (of SEAT.out); sleep: it is dark still, and the antenna hangs on its joint; ajar: a torn wing is back, but stands off; cover: it hangs open.
 */
export type Value = 'lean' | 'terminal' | 'nose' | 'loose' | 'fin110' | 'finL' | 'ajar110' | 'ajarL' | 'cover' | 'dust' | 'part' | 'sleep';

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
  /** the wrench on a nut: its handle hangs so many degrees below level, and comes up to so many with a pull */
  pull?: readonly [number, number];
  /** on a way that rides along (Beat.ride): his right palm lies here, on the same joint */
  palm?: P3;
}
/**
 * Where he stands: a place, or `out` metres outside a point of her (side: to his right of it), or he hangs on her hull, his right palm
 * and his soles on it. off: his feet are so high above the soil: he floats there, at the top of a leap.
 */
export type Spot = ({ on: readonly [az: number, r: number] } | { out: number; side?: number; of: Aim } | { cling: readonly [az: number, y: number] }) & { off?: number };
export interface Shot {
  eye: P3;
  look: P3;
}
/** The view goes there. early: with his way, so many seconds before he sets out (below 0: after); moving: only on the way, with reduced motion it is not shown. */
export interface Move {
  to: Shot;
  secs: number;
  early?: number;
  moving?: boolean;
}
/**
 * ton, ten, kan: blows. turn: a pull at the wrench, heave: he lifts something with it that hangs from its jaws, tap: a small blow.
 * set: the part comes to its place. go: he goes somewhere. All but the last two wait for the player's finger, those come by themselves.
 */
export type Deed = 'set' | 'go' | 'ton' | 'ten' | 'kan' | 'turn' | 'heave' | 'tap';
export interface Beat {
  do: Deed;
  /** from the moment before to this one, when he works in his own rhythm */
  gap: number;
  /** he is on his way for `secs` and there `early` before the moment (a step after a blow begins BLOW.step after it); high: how high he leaps; dip: so long of it he crouches first */
  way?: { secs: number; early?: number; high?: number; dip?: number };
  /** where he stands from then on; without it he stays */
  spot?: Spot;
  /** a cut: with this moment he is there, and the view too */
  cut?: boolean;
  /** on this way he goes along with what flies: `to` happens on the way, and he keeps his place (`spot`, out of an aim) beside it */
  ride?: boolean;
  /** a blow that he follows: with the piece he goes there */
  drive?: Spot;
  aim?: Aim;
  /** what she comes to with this beat */
  to?: Partial<Record<Value, number>>;
  /** how long that takes, and how far it goes beyond (share of the way) */
  secs?: number;
  over?: number;
  /** an iron plate: with this blow it stands off by only so much of config/ship.ts, LOOSE (0: it is home) */
  plate?: { n: number; to: number };
  /** ... and the clap at its end (`shut`) lets this sink there */
  jolt?: Partial<Record<Value, number>>;
  /** this trembles from the moment on, until the next one */
  tremble?: Value;
  /** what hangs loose on her swings on by so much */
  shake?: number;
  /** new pieces (world/ship-mend.ts) that hold it from now on */
  hold?: readonly string[];
  /** ... one so long after the other (s) */
  apart?: number;
  /** parts of her that come or go with it, or so many seconds later */
  show?: Partial<Record<Group, boolean>>;
  shut?: number;
  note?: string;
  /** all her voices sound with it */
  voices?: boolean;
  /** soil thrown up at the low foot, or `at` [az, r]: [s after the moment, grains, m/s, clouds]; shed: dust runs off her */
  soil?: readonly (readonly [number, number, number, number])[];
  at?: readonly [az: number, r: number];
  shed?: number;
  /** two heartbeats in her, and her windows dip */
  beats?: boolean;
  /** the view moves on, from the moment or with his way */
  cam?: Move | readonly Move[];
}
export interface Score {
  from: Spot;
  cam: Shot;
  /** the part he brings sits here, and slides in from outside along this azimuth; up: where its upper side looks then, in her frame (else up along her) */
  seat?: { at: P3; az: number; up?: P3 };
  beats: readonly Beat[];
  /** parts of her that are not (or still) there until a beat shows them */
  begin?: Partial<Record<Group, boolean>>;
  /** the wide picture after the last blow; without it the scene ends WIDE.after later (the plates). view: times of its own */
  wide?: Shot;
  view?: { after: number; secs: number; rest: number };
  /** after the last blow he sinks to the ground there: from `after` on, in `secs` */
  down?: { spot: Spot; after: number; secs: number };
  /** the iron plates he drives home in it. It is no scene of its own then: it goes in his own rhythm, held or not, and whenever the player leaves, he sinks to the ground at `down` */
  plates?: readonly number[];
  /** what he looks up at then: so high above the soil (m) */
  gaze?: number;
  /** the picture is not given back at the end: another scene follows at once (the test fire) */
  goesOn?: boolean;
  /** where he stands afterwards */
  end: readonly [az: number, r: number];
}

/** The hand and the clock. fall: from raised to the metal (a tap is heard after so long); rest: the wrench lies on the metal. */
export const BLOW = {
  fall: 0.12, rest: { ton: 0.035, ten: 0.03, kan: 0.06, turn: 0.1, heave: 0.5, tap: 0.03, set: 0, go: 0 }, up: 0.42,
  /** shortest time between two blows, and from arriving or setting the part to the first one */
  least: 0.36, first: { set: 0.36, go: 0.16 },
  /** a pull takes longer, and the wrench has to go back before the next; and it leaves the nut before a tap */
  turned: { secs: 0.44, back: 0.17, least: 0.64, tap: 0.95 },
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
export const WIDE = { after: 0.45, secs: 1.8, rest: 0.6, tap: 1.2, still: 1.5, apart: 0.15, again: 0.7, cool: 2.4 } as const;
/** New steel: how hot it comes, and how long it cools. */
export const STEEL = { hot: 0.75, cool: 2, snap: 0.09 } as const;
/** How far a new part stands out before he drives it in. */
export const SEAT = { out: 0.09 } as const;

/** The foot that is thrown out: he drives it home from outside. */
const FOOT: Aim = { at: [104, 2.55, 1.62], joint: 'leg', dir: [-0.35, -0.95, 0.75], crouch: 1 };
const PUMP: Aim = { at: [36, 1.6, 2.75], dir: [-0.15, -0.25, 1], crouch: 0.25 };
const BY_THE_FOOT: Spot = { out: 0.98, side: -0.1, of: FOOT };

/** The antenna, over his head at the top of a leap. */
const DISH: Aim = { at: [9, 2.1, 5.1], dir: [-0.1, 0.45, 0.9] };
/** The wing that stands in the sand behind her: where he strikes it free, and its low end once it is home; then the flat one before her. */
const FAR = (() => {
  const foot: Aim = { at: [110, 2.45, 5.3], joint: 'fin110', dir: [0.3, 0.2, 0.9] }, low: Aim = { at: [110, 2.42, 4.3], joint: 'fin110', high: 1, palm: [110, 2.4, 3.95] };
  return { foot, low, stand: { out: 0.95, side: -0.36, of: low, off: 1.7 } as Spot };
})();
const NEAR = (() => {
  const flat: Aim = { at: [-42, 1.95, 5.4], joint: 'finL', dir: [0, -0.8, 0.6], crouch: 1 }, low: Aim = { at: [-42, 2.42, 4.3], joint: 'finL', high: 1, dir: [-0.1, 0.1, 1], palm: [-42, 2.4, 3.95] };
  return { flat, low, stand: { out: 0.95, side: -0.2, of: low, off: 1.95 } as Spot };
})();
const CORE: Aim = { at: [4, 1.95, 2] };
/** The nut on the hinge of her neck: from here the wrench and her head turn about nearly the same axis. */
const NUT: Aim = { at: [40, 1, 9.95], up: [1, 0, 0], twist: 0.35, pull: [52, 4] };
const IGNITER: Aim = { at: [146, 1.55, 2.3] };
/** The outer edge of the open cover. */
const COVER: Aim = { at: [181, 2.17, 1.78], joint: 'cover', dir: [0, -0.1, 1], crouch: 0.9 };
const LAST: Aim = { at: [222, 2.4, 3.95], joint: 'fin222' };

export const MENDS: Readonly<Record<1 | 2 | 3 | 4, Score>> = {
  // the pump: he sets it and drives it in, her heart beats; then three blows on the thrown-out foot, and she stands up
  1: {
    from: { on: [34, 4.2] },
    cam: { eye: [72, 5.6, 1.8], look: [46, 1.9, 1.8] },
    seat: { at: [36, 1.6, 2.75], az: 36 },
    beats: [
      { do: 'set', gap: 0.5, way: { secs: 0.38, early: 0.12, high: 0.07 }, spot: { on: [34, 3] }, aim: PUMP },
      { do: 'ton', gap: 0.5, aim: PUMP, to: { part: 0.4, sleep: 0 }, secs: 0.16, note: 'D5' },
      { do: 'ten', gap: 0.6, aim: PUMP, to: { part: 0 }, secs: 0.16, note: 'E5', beats: true },
      { do: 'go', gap: 1.3, way: { secs: 0.9, high: 0.3 }, spot: BY_THE_FOOT, aim: FOOT, cam: { to: { eye: [47, 7.2, 1.9], look: [88, 2.7, 1.7] }, secs: 1.15, early: 0.4 } },
      { do: 'ton', gap: 0.42, spot: BY_THE_FOOT, aim: FOOT, to: { lean: 0.67, dust: 0.76 }, shake: 0.022, hold: ['cuff0'], note: 'F#5', soil: [[0, 18, 1.2, 0], [0.14, 14, 1, 4]], shed: 2 },
      { do: 'ten', gap: 0.62, way: { secs: 0.32 }, spot: BY_THE_FOOT, aim: FOOT, to: { lean: 0.33, dust: 0.72 }, shake: 0.022, hold: ['cuff1'], note: 'A5', soil: [[0, 18, 1.2, 0], [0.14, 14, 1, 4]], shed: 2, cam: { to: { eye: [47, 7.9, 1.9], look: [88, 2.7, 2] }, secs: 0.7 } },
      { do: 'kan', gap: 0.7, way: { secs: 0.32 }, spot: BY_THE_FOOT, aim: FOOT, to: { lean: 0, terminal: 0, dust: 0.66 }, over: 0.1, shake: 0.04, hold: ['cuff2'], note: 'D5', soil: [[0, 20, 1.3, 2], [0.22, 34, 1.9, 9]], shed: 8, cam: { to: { eye: [47, 9.4, 1.9], look: [88, 2.7, 2.8] }, secs: 0.8 } },
    ],
    wide: { eye: [12, 14.8, 2], look: [0, 0, 5.1] },
    end: [72, 7.5],
  },
  // the antenna: he leaps up to it, then brings the torn wings home, each in one flight, and drives them in while he floats. Light
  2: {
    from: { on: [14, 4.2] },
    cam: { eye: [48, 8.1, 2.5], look: [14, 2, 3.35] },
    seat: { at: [7, 2.05, 5.2], az: 7, up: [0.55, -0.12, 0.83] },
    begin: { lamp2: false },
    beats: [
      { do: 'set', gap: 1.05, way: { secs: 0.95, early: 0.1, dip: 0.18 }, spot: { on: [14, 3], off: 2.15 }, aim: DISH },
      { do: 'ton', gap: 0.45, aim: DISH, to: { part: 0, sleep: 0, dust: 0.62 }, secs: 0.24, over: 0.12, show: { lamp2: true }, note: 'A5', shed: 2 },
      { do: 'go', gap: 0.42, cut: true, spot: { out: 0.75, side: 0.85, of: FAR.foot }, aim: FAR.foot, cam: { to: { eye: [188, 11.6, 2.3], look: [221, 4.6, 2.3] }, secs: 0 } },
      { do: 'ton', gap: 0.42, aim: FAR.foot, to: { fin110: 0.93 }, secs: 0.4, over: 0.2, note: 'D5', at: [222, 8], soil: [[0, 26, 1.3, 5], [0.12, 16, 0.9, 3]], cam: { to: { eye: [186, 13, 2.6], look: [190, 1.6, 2.9] }, secs: 1.3, moving: true } },
      { do: 'go', gap: 2.67, ride: true, way: { secs: 2.37 }, spot: FAR.stand, aim: FAR.low, to: { fin110: 0 }, cam: { to: { eye: [170, 7.6, 2.6], look: [124, 2.2, 3.7] }, secs: 1.6, early: -0.55 } },
      { do: 'ten', gap: 0.42, aim: FAR.low, drive: FAR.stand, to: { ajar110: 0.45, dust: 0.58 }, over: 0.1, hold: ['lug_fin110_0'], note: 'F#5', shed: 2 },
      { do: 'kan', gap: 0.55, aim: FAR.low, drive: FAR.stand, to: { ajar110: 0, dust: 0.55 }, hold: ['lug_fin110_1', 'lug_fin110_2'], apart: 0.09, note: 'A5', shed: 6 },
      { do: 'go', gap: 0.48, cut: true, spot: { out: 0.95, side: -0.2, of: NEAR.flat }, aim: NEAR.flat, cam: { to: { eye: [16, 9, 2.5], look: [-44, 3.4, 3.55] }, secs: 0 } },
      { do: 'ton', gap: 0.42, aim: NEAR.flat, to: { finL: 0.9 }, secs: 0.4, over: 0.2, note: 'F#5', at: [317, 5.5], soil: [[0, 26, 1.3, 5], [0.12, 16, 0.9, 3]] },
      { do: 'go', gap: 1.35, ride: true, way: { secs: 1.12 }, spot: NEAR.stand, aim: NEAR.low, to: { finL: 0 } },
      { do: 'kan', gap: 0.5, aim: NEAR.low, drive: NEAR.stand, to: { ajarL: 0, dust: 0.5 }, hold: ['lug_finL_0', 'lug_finL_1', 'lug_finL_2'], apart: 0.09, note: 'D5', shed: 8 },
    ],
    wide: { eye: [12, 14.8, 2], look: [0, 0, 5.1] },
    down: { spot: { ...NEAR.stand, off: 0 }, after: 0.55, secs: 1.25 },
    end: [72, 7.5],
  },
  // the core: its screen wakes, her head stirs; he climbs up to her and turns it up with his wrench, hand and head as one. Tender
  3: {
    from: { on: [14, 4.2] },
    cam: { eye: [48, 5.6, 1.8], look: [10, 1.9, 1.7] },
    seat: { at: [0, 1.8, 1.76], az: 0 },
    beats: [
      { do: 'set', gap: 0.5, way: { secs: 0.38, early: 0.12, high: 0.07 }, spot: { on: [14, 3.05] }, aim: CORE },
      { do: 'ton', gap: 0.5, aim: CORE, to: { part: 0, sleep: 0, dust: 0.47 }, secs: 0.16, shake: 0.05, note: 'A4', shed: 2 },
      { do: 'go', gap: 1.15, way: { secs: 0.85, dip: 0.2 }, spot: { cling: [38, 4.3] }, aim: NUT, note: 'D4', cam: { to: { eye: [30, 9, 5.4], look: [50, 1.4, 6.6] }, secs: 1.7, early: 0.15 } },
      { do: 'go', gap: 0.72, way: { secs: 0.62 }, spot: { cling: [50, 6.6] }, aim: NUT, note: 'F#4' },
      { do: 'go', gap: 0.74, way: { secs: 0.64 }, spot: { cling: [58, 8.95] }, aim: NUT, note: 'A4', cam: { to: { eye: [-6, 5.4, 8.9], look: [58, 1.35, 9.4] }, secs: 1.35, early: 0.45 } },
      { do: 'turn', gap: 0.55, aim: NUT, to: { nose: 0.66, dust: 0.44 }, secs: 0.44, over: 0.06, note: 'D5', shed: 1 },
      { do: 'turn', gap: 0.8, aim: NUT, to: { nose: 0.32, dust: 0.41 }, secs: 0.44, over: 0.06, note: 'E5', shed: 1 },
      { do: 'turn', gap: 0.8, aim: NUT, to: { nose: 0.04, dust: 0.38 }, secs: 0.44, over: 0.07, note: 'F#5', shed: 1 },
      { do: 'tap', gap: 1.2, aim: { ...NUT, dir: [0.1, 0.3, 0.95], pull: undefined }, to: { nose: 0, dust: 0.36 }, secs: 0.2, hold: ['clamp0', 'clamp1', 'clamp2'], apart: 0.12, note: 'A5', shed: 2 },
    ],
    wide: { eye: [12, 14.8, 2], look: [0, 0, 5.1] },
    gaze: 13,
    end: [72, 7.5],
  },
  // the igniter: it catches, he hooks the cover and heaves it shut, and one great leap closes the last wing. Then the fire
  4: {
    from: { on: [156, 4.1] },
    cam: { eye: [126, 6.2, 1.9], look: [156, 1.4, 2.1] },
    seat: { at: [146, 1.46, 2.3], az: 146 },
    begin: { tip4: false, torn: true },
    beats: [
      { do: 'set', gap: 0.5, way: { secs: 0.38, early: 0.12, high: 0.07 }, spot: { on: [158, 2.75] }, aim: IGNITER },
      { do: 'ton', gap: 0.5, aim: IGNITER, to: { part: 0, sleep: 0 }, secs: 0.16, show: { tip4: true }, note: 'D5', shed: 2 },
      { do: 'go', gap: 1, way: { secs: 0.75, high: 0.12 }, spot: { on: [190, 3.9] }, aim: COVER, tremble: 'cover', cam: { to: { eye: [156, 7.4, 1.7], look: [192, 1.6, 2.2] }, secs: 1.1, early: 0.2 } },
      { do: 'heave', gap: 0.5, aim: COVER, to: { cover: 0 }, secs: 0.42, over: 0, shut: 0.4, jolt: { loose: 0.4 }, show: { torn: false }, note: 'F#5', shed: 4 },
      { do: 'go', gap: 1.95, way: { secs: 1.4, early: 0.05, dip: 0.35 }, spot: { out: 0.6, side: 0.2, of: LAST, off: 2.2 }, aim: LAST, cam: { to: { eye: [152, 7.8, 2], look: [203, 2.3, 3.5] }, secs: 1.2, early: 0.1 } },
      { do: 'kan', gap: 0.42, aim: LAST, drive: { out: 0.9, side: 0.2, of: LAST, off: 1.85 }, to: { loose: 0 }, secs: 0.34, over: 0.08, hold: ['lug_fin222_0', 'lug_fin222_1', 'lug_fin222_2'], apart: 0.09, note: 'D5', voices: true, shed: 14 },
    ],
    wide: { eye: [156, 14.8, 2], look: [0, 0, 5.1] },
    view: { after: 0.4, secs: 1.4, rest: 0.8 },
    down: { spot: { on: [204, 4.2] }, after: 0.5, secs: 1.25 },
    end: [168, 7.5],
    goesOn: true,
  },
};
