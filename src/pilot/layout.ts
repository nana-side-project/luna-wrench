// All composition numbers in one place. World space: metres, +Y up; the rocket stands on the origin.
import * as THREE from 'three';
import { rng } from './util';

const deg = Math.PI / 180;

export const VIEW = {
  pos: new THREE.Vector3(6.3, 3.35, 8.9),
  target: new THREE.Vector3(-0.13, 2.06, 2.61),
  fov: 42,
};

/** Compass direction in the scene: 0 = +Z, 90 = +X. */
export const heading = (d: number, elevation = 0): THREE.Vector3 =>
  new THREE.Vector3(Math.sin(d * deg) * Math.cos(elevation * deg), Math.sin(elevation * deg), Math.cos(d * deg) * Math.cos(elevation * deg));

/** The visible sun (low enough for the crater rim to cut its lower part), and the key light (cheated further round and higher so the hull and Bolt catch it). */
export const SUN_DIR = heading(260, -0.14);
export const KEY_DIR = heading(288, 6.8);
export const EARTH_DIR = heading(246, 6.3);

export const ROCKET_YAW = -26 * deg;

export interface Spot { x: number; z: number; yaw: number; scale?: number; sink?: number }
export const PROPS: Record<'Toolbox' | 'BatteryCase' | 'ToolMat' | 'Dish' | 'Debris', Spot> = {
  Toolbox: { x: -2.15, z: 6.25, yaw: 1.75, scale: 1.44, sink: 0.035 },
  BatteryCase: { x: -1.42, z: 4.47, yaw: 0.5, scale: 1.15 },
  ToolMat: { x: -0.55, z: 5.55, yaw: 0.62 },
  Dish: { x: -21.5, z: -1.2, yaw: 0.9 },
  Debris: { x: -19.5, z: -0.6, yaw: 0.75 },
};

export const FREEZE_TIME = 6.12; // a moment inside a weld burst, used for deterministic screenshots

/** Bolt: offset from the weld point to his feet, facing, and size (a little larger than in the game, as in the reference). */
export const BOLT = { dx: -1.25, dz: 0.45, yaw: 108 * deg, scale: 1.2, headTurn: -0.15, headPitch: 0.02 };
/** The weld must stay below Bolt's visor: his chin height in metres. */
export const CHIN = 1.55;
/** Radians round the bell from Weld_Target to the seam Bolt works on. */
export const WELD_STEP = 0.2;
/** The legs are swung round the rocket: the left one stands behind Bolt instead of beside him, the front one moves its pad into frame. */
export const LEG_SWING: Record<string, number> = { Rocket_Leg_2: -50 * deg, Rocket_Leg_0: 21 * deg };
/** Radius round each footpad and round Bolt that is kept free of the ground asset's rocks. */
export const CLEAR = { pad: 1.0, bolt: 0.5 };
/** The HUD marker, relative to Engine_Marker: just above the throat of the bell. */
export const MARKER_SHIFT = new THREE.Vector3(0, -0.45, -0.85);

/** Extra rocks near the lens: [rock variant, degrees left of the view axis, distance from the camera, radius, lift (share of the radius)]. */
export type LensRock = [variant: number, left: number, distance: number, radius: number, lift: number];
/** The heap in the corner overlaps on purpose: many edges for the low sun to catch. */
const CORNER: LensRock[] = [
  [1, 34, 6.1, 0.48, 1.35], [2, 29.5, 5.8, 0.42, 1.25], [1, 25, 5.85, 0.27, 1.0], [2, 32, 5.75, 0.3, 0.85],
  [2, 21.5, 5.85, 0.18, 0.75], [1, 38.5, 6.9, 0.5, 1.2], [1, 27, 6.4, 0.3, 0.9],
  [2, 34.5, 6.25, 0.5, 0.3], [1, 30, 5.95, 0.46, 0.35], [2, 38.5, 7.0, 0.55, 0.35], // what the upper ones lie on
];
/** A loose row of small stones along the lower edge of the picture. */
const ROW: LensRock[] = (() => {
  const r = rng(41);
  return Array.from({ length: 30 }, (_, i): LensRock => {
    const left = 23 - i * 1.25 + r() * 1.2;
    return [1 + Math.floor(r() * 3), left, (5.85 + 0.55 * r()) / Math.cos(left * deg), 0.07 + 0.12 * r() * r(), 0.5];
  });
})();
export const FOREGROUND_ROCKS: LensRock[] = [...CORNER, ...ROW, [2, -4, 6.5, 0.17, 0.4], [1, -12, 6.8, 0.14, 0.4]];
