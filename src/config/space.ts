// The space set of the movies (docs/design/healing-ship/build.md, section 6). Whoever builds the movies owns this file.
// The ship's middle is at the origin and her nose points along NOSE; `roll` tilts the picture, `spin` turns her about her own axis (degrees).
type V3 = readonly [number, number, number];
export interface SpaceShot {
  /** s it lasts */
  secs: number;
  pos: V3;
  look: V3;
  /** the look drifts here over the shot */
  lookTo?: V3;
  fov: number;
  roll: number;
  spin?: number;
}
export const NOSE: V3 = [0.93, 0.2, -0.3];
/** O1 the lit ship over the Moon; O2 dark and falling; B0 on her way, the Earth ahead; B2 the stone; B5 lamps out, gas puffs; B7 O2 again, silent. */
export const SPACE_SHOTS = {
  O1: { secs: 5.2, pos: [4, 17, 35], look: [5.5, -1.8, 0], lookTo: [6.5, -1.8, 0], fov: 40, roll: -7 },
  O2: { secs: 7, pos: [-8, 30, 42], look: [4, -4.5, 0], fov: 40, roll: 9 },
  B0: { secs: 4, pos: [-2, 8, 33], look: [9.5, 1.6, 0], fov: 40, roll: -5 },
  B2: { secs: 4.2, pos: [-3.6, 2, 11.2], look: [-2.6, -0.35, 0], fov: 40, roll: -4, spin: -222 },
  B5: { secs: 2.2, pos: [-5, 4, 21], look: [1.5, 1.6, 0], fov: 40, roll: 6 },
  B7: { secs: 2, pos: [-8, 30, 42], look: [4, -4.5, 0], fov: 40, roll: 9 },
} as const satisfies Record<string, SpaceShot>;
export type SpaceShotName = keyof typeof SPACE_SHOTS;
