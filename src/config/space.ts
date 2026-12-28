// The space set of the movies (docs/design/healing-ship/build.md, section 6). Whoever builds the movies owns this file.
// The ship's middle is at the origin and her nose points along NOSE; `roll` tilts the picture, `spin` turns her about her own axis (degrees).
// What moves in a shot, and how, is in world/space.ts: every shot there is a function of its own time, so it can be shown at any moment.
type V3 = readonly [number, number, number];
export interface SpaceShot {
  /** s it lasts */
  secs: number;
  pos: V3;
  /** the camera drifts here over the shot */
  posTo?: V3;
  look: V3;
  /** the look drifts here over the shot */
  lookTo?: V3;
  fov: number;
  roll: number;
  spin?: number;
  /** the moment (s) that stands for the shot with reduced motion */
  still: number;
}
export const NOSE: V3 = [0.93, 0.2, -0.3];
/** O1 the lit ship over the Moon; O2 dark, end over end; B0 on her way, the Earth ahead; B2 the stone; B5 breaths of gas stop her turning. How she comes down after that: config/landing.ts. */
export const SPACE_SHOTS = {
  O1: { secs: 5, pos: [3.4, 14.2, 29.4], look: [4.6, -1.5, 0], lookTo: [5.4, -1.5, 0], fov: 40, roll: -7, spin: -40, still: 1.2 },
  O2: { secs: 9, pos: [-6.2, 23, 32.5], look: [3.1, -3.4, 0], fov: 40, roll: 9, still: 1.4 },
  B0: { secs: 3.2, pos: [-2, 6.9, 28.5], look: [8.4, 1.4, 0], fov: 40, roll: -5, spin: -40, still: 2 },
  B2: { secs: 3.8, pos: [-3.6, 2, 11.2], look: [-2.6, -0.35, 0], fov: 40, roll: -4, spin: -222, still: 0.7 },
  B5: { secs: 3.5, pos: [-5, 5, 23], look: [0.6, 0.2, 0], fov: 40, roll: 6, spin: -140, still: 3 },
} as const satisfies Record<string, SpaceShot>;
export type SpaceShotName = keyof typeof SPACE_SHOTS;

/** B2: when the stone touches her tail (s), and the moment after it that a still shows. */
export const STONE = { touch: 2, still: 3.3, size: 0.26 } as const;
/** B5: she turns by so many degrees a second; at these moments a breath of gas, `secs` long, takes so much of it away. The third is a little too much, and the last puts it right. */
export const BRAKE = { turn: 74, at: [0.35, 1.05, 1.75, 2.55], off: [24, 26, 34, -10], secs: 0.4 } as const;
/** Getting ready: ms of work a frame behind the start screen and in play; the most the story waits in the dark for the map of the Moon, and for all of it. */
export const SPACE_READY = { slice: 7, map: 1500, late: 8000 } as const;
