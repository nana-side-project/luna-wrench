// Numbers of chapter 2 beside the ship (docs/design/ch2-run.md, 4, package ship): the gauge, how he lies down in the sun, his boots in the
// old prints, the lamp on his forehead, the crack low on her side. Metres, seconds and degrees; x, z as in the game (south is +z).

import type { Aim, Score, Spot } from './mend';

/** The fuel gauge on her hull. az, y: where; out: m from the hull to its face; down: degrees it looks down. Shares of the glass where not in metres. */
export const GAUGE = {
  percent: 3, az: -20, y: 4.15, out: 0.24, down: 2, w: 1.16, h: 0.62,
  glass: { w: 1.02, h: 0.5 },
  row: { wide: 0.74, high: 0.27, y: -0.3 }, // the eight windows
  small: { x: 0.2, y: 0.13, s: 0.36 }, big: { x: 0.44, y: 0.16, s: 0.52 },
  number: { x: 0.36, y: 0.17, s: 0.3 },
  gain: 1.15, breath: 0.06, breathSecs: 3,
} as const;

/**
 * His boots in the old prints. near: m from the middle of a row; turn: degrees his way may differ from it; a step goes to a print up to
 * `aside` beside and `ahead` before or behind where it would come down; step: m from print to print in each row, which his legs keep to.
 */
export const FIT = { near: 0.6, turn: 35, aside: 0.24, ahead: 0.42, step: { out: 0.6, back: 0.55 } } as const;

/** The lamp on his forehead (y, z: from his head's joint). on, off: how much of the sun reaches the ground (0..1); secs: to come up; angle: half the cone (rad); down: m it falls on 5. */
export const LAMP = { y: 0.6, z: 0.42, on: 0.35, off: 0.55, secs: 0.4, angle: 0.62, range: 16, power: 16, down: 0.9, glow: 0.5 } as const;

/** Where he lies in the evening sun: ground that looks into the sun, on the old way back. face: his feet point there (radians); from: where his new prints begin; step: m between them. */
export const BED = { x: -0.6, z: 38, face: 2.25, from: [-4.2, 39.6], step: 0.62, foot: 0.2 } as const;

/** `rest`, seconds from its first frame. */
export const REST = {
  stand: { az: -35, r: 6.5 }, // where he looks up at her, in front of the gauge
  bell: { eye: [4.6, 1.3, 5.2], look: [0.2, 1.5, 0], fov: 36, glow: [0.12, 0.02], ticks: [0.5, 1.4, 2.5], grains: 24 },
  gauge: { at: 3, eye: [0.55, -0.3, 2.05], look: [-0.16, -0.17, 0], fov: 36, nearer: 0.12, click: 3.4, line: 3.6 },
  eyes: { at: 8, off: 2.35, h: 0.95, aside: 22, look: 1.32, fov: 34, sink: 1.6, catch: 0.9, to: 0.35, sways: 8.7, sway: 7, step: 0.17, line: 9.3 },
  sleep: { at: 12, eye: [0.2, 1.35, 43.9], look: [0.62, 0.75, 34], fov: 36, near: 1.35, speed: 0.8, sits: 13.3, lies: 14.6, line: 14.2, shut: 17.2, shutTo: 0.12, yes: [19.3, 19.75], lift: 0.28, bed: 14, piano: 20.4, sun: 20.1, sunFor: 2, dark: 22.1, darkFor: 1.2 },
  faint: 0.22,
} as const;

/** `prints`, seconds. walk: m/s until he has turned round once; then `ease` s back to his own pace. */
export const WAKE = {
  dark: 0.1, breathes: 10, eyes: 5.6, lookYaw: 172, lookPitch: -0.03, walk: 2.6, ease: 2.5, fits: 8, far: 8,
  // the look back happens between `from` and `to` (z), however he goes: from there his new prints lie before him;
  // last: nearer to the ship it does not wait any longer
  from: 36.4, to: 32.6, last: 28.6,
  // z: the old print it is taken at, always this one: the sun lies across its bars there, while the way he walks on falls away from the sun
  boot: { z: 59, eye: [0.62, 0.92, 1.3], look: [0.13, 0.12, 0.1], fov: 34, up: [0.5, 1.1], down: [2, 2.5], secs: 3.1 },
  back: { eye: [0.75, 3.1, -3.3], look: [-0.35, 0.3, 7.5], fov: 46, turn: 0.7, still: 3.6, tilt: 1.2, after: 1.6 },
  rest: 3, glint: { still: 12, again: 20, secs: 2.8, long: 9 },
  tune: ['D4', 'F#4', 'A4', 'E4'], touch: 38,
} as const;

/**
 * The crack in her white skirt, beside the leg on her shaded side. az, y: its middle, in her frame (az: 72 on the compass. The skirt
 * begins at y 3.35, 1.9 m over the soil: the 1.5 m of the paper is open air); lift: m from hullR to the steel there. line, twigs: [m to the right, m up, half its width].
 */
export const CRACK = {
  az: 88, y: 3.66, lift: 0.07,
  line: [[0.05, 0.27, 0], [-0.025, 0.19, 0.016], [0.055, 0.11, 0.024], [-0.05, 0.01, 0.032], [0.04, -0.075, 0.029], [-0.015, -0.16, 0.021], [0.05, -0.26, 0.005]],
  twigs: [[[0.05, 0.12, 0.01], [0.1, 0.175, 0.007], [0.145, 0.17, 0]], [[-0.045, 0.01, 0.011], [-0.11, -0.03, 0.008], [-0.165, 0, 0]], [[-0.015, -0.17, 0.009], [-0.07, -0.19, 0.006], [-0.11, -0.17, 0]]],
  frost: { az: 87, r: 2.65, size: 0.62 }, // on the soil under it
  grains: { n: 4, secs: 4.4, out: 0.12, drift: 0.26, size: 0.09, heard: 9 },
  // he can begin within `reach` m of `stand`; lost: s without finding it, then her windows on that side breathe, every `again` s
  stand: [73, 2.85], reach: 2.1, lost: 15, again: 9, from: [3, 4],
} as const;
const CRACKED: Aim = { at: [CRACK.az, 2.04, CRACK.y], high: 1, dir: [-0.1, 0.35, 0.9] }, BY_THE_CRACK: Spot = { on: CRACK.stand };
const at = (right: number, up: number): Aim => ({ ...CRACKED, at: [CRACK.az + (right / 2.04) * 57.3, 2.04, CRACK.y + up] });
/** The plate: half its width and height, and how far it still stands off after each blow (m). rivets: [right, up], as his blows bring them. */
export const PATCH = {
  // his right palm lies on it (right, up), from the moment he lifts it, `low` m below and `far` m before her, until the third blow
  palm: [0.11, -0.13], lifts: [0.55, 1.5], low: 0.85, far: 0.62,
  w: 0.19, h: 0.31, off: [0.085, 0.06, 0.035, 0.018, 0.012, 0.006, 0], rivets: [[-0.14, 0.255], [0.14, 0.255], [-0.14, -0.255], [0.14, -0.255]] } as const;
/** How he closes it: he holds the plate up, three blows, and three more lower down. */
export const CRACK_WORK: Score = {
  from: BY_THE_CRACK,
  cam: { eye: [88, 5.7, 1.6], look: [84, 2, 1.95] },
  beats: [
    { do: 'go', gap: 1.6, aim: CRACKED },
    { do: 'ton', gap: 0.85, aim: at(-0.14, 0.255), hold: ['rivet0'], note: 'D5' },
    { do: 'ten', gap: 0.7, aim: at(0.14, 0.255), hold: ['rivet1'], note: 'F#5' },
    { do: 'kan', gap: 0.8, aim: at(0, 0.24), note: 'A5' },
    { do: 'ton', gap: 1.5, aim: at(-0.14, -0.255), hold: ['rivet2'], note: 'D5', cam: { to: { eye: [92, 4.7, 1.65], look: [84, 2, 2] }, secs: 1.8 } },
    { do: 'ten', gap: 0.7, aim: at(0.14, -0.255), hold: ['rivet3'], note: 'F#5' },
    { do: 'kan', gap: 0.9, aim: at(0, 0), note: 'D5' },
  ],
  wide: { eye: [84, 7.4, 1.7], look: [80, 0.6, 2.6] },
  view: { after: 1.1, secs: 2, rest: 0.5 },
  end: [74, 3.5],
};
