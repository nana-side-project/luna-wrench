// World design: every named place on the map. x = east, n = north, world z = -north (metres).
// The rocket stands at the origin. Positions, seeds and radii are the approved prototype layout.
import * as THREE from 'three';
import { mulberry32, rad } from '../core/math';

/** A point on the ground (world x, world z). */
export interface GP {
  x: number;
  z: number;
}
export interface Crater extends GP {
  r: number;
  dep: number;
}
export interface ShadowZone extends GP {
  r: number;
  crater?: boolean;
}
export interface Rille extends GP {
  o: number; // orientation, degrees from north
  ax: GP; // unit axis along the rille
  pts: GP[]; // the winding centre line
}

/** Map coordinates (east, north) to a ground point. */
export const W = (x: number, n: number): GP => ({ x, z: -n });
/** Compass azimuth in degrees (0 = north, 90 = east) of a ground direction. */
export const azOf = (x: number, z: number): number => ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360;
export function dirOf(az: number): string {
  if (az >= 315 || az < 45) return '北';
  if (az < 135) return '東';
  if (az < 225) return '南';
  return '西';
}
/** Unit vector for an azimuth and elevation in degrees. */
export const dirAzEl = (az: number, el: number): THREE.Vector3 =>
  new THREE.Vector3(Math.sin(rad(az)) * Math.cos(rad(el)), Math.sin(rad(el)), -Math.cos(rad(az)) * Math.cos(rad(el)));

/** Direction to the sun. Mutable: the sun path (sky.ts setSun) rewrites it in place. Starts at dawn: east, 7 deg up. */
export const SUN_DIR = dirAzEl(90, 7);
/** Direction to the Earth: 15 deg east of north, 10 deg up. */
export const EARTH_DIR = dirAzEl(15, 10);
/** Toward Earth on the ground. */
export const ED2: GP = { x: Math.sin(rad(15)), z: -Math.cos(rad(15)) };
/** Perpendicular to ED2, to the right. */
export const EP2: GP = { x: Math.cos(rad(15)), z: Math.sin(rad(15)) };
export const addG = (p: GP, v: GP, s: number): GP => ({ x: p.x + v.x * s, z: p.z + v.z * s });

// puzzle 1: the rabbit rock, and the hollow its photo was taken from (26 m short of it, looking toward Earth)
export const RABBIT = W(-62.2, 12.9);
export const VIEW = addG(RABBIT, ED2, -26);
/** Along the ground from the rabbit rock back down the line the photo was taken from. */
export const PHOTO_DIR: GP = { x: -ED2.x, z: -ED2.z };

export const CRATERS: Crater[] = [
  { ...W(28.3, 60.7), r: 7, dep: 2.4 },
  { ...W(30.5, 5.4), r: 6, dep: 2.0 },
  { ...W(-8.8, -32.8), r: 7, dep: 2.6 },
  { ...W(16.5, 93.6), r: 8, dep: 2.8 },
  { x: VIEW.x, z: VIEW.z, r: 8.5, dep: 1.1 },
  { x: 0, z: 0, r: 4.6, dep: 0.6 },
];
/** Permanent shadows: cold, frosty, dark ground. Index 4 is the one behind the wall rock (puzzle 4). */
export const SHADOWZ: ShadowZone[] = [
  { ...W(28.3, 60.7), r: 10, crater: true },
  { ...W(-8.8, -32.8), r: 10, crater: true },
  { ...W(16.5, 93.6), r: 11, crater: true },
  { x: VIEW.x, z: VIEW.z, r: 11, crater: true },
  { ...W(50.2, 13.5), r: 9 },
  { ...W(-95, 0), r: 11 },
];
/** Boulder fields. */
export const ROCKF: GP[] = [W(-4.9, 27.6), W(-86.6, 50), W(50.2, 13.5)];
/** Ruined bases. */
export const BASES: GP[] = [W(55.4, -32), W(0, -92)];
/** Rilles: winding trenches. */
export const RILLES: Rille[] = [
  { ...W(98.5, -17.4), o: 30 },
  { ...W(-95, 0), o: 150 },
  { ...W(-53.7, -31), o: 70 },
  { ...W(-16.6, 61.8), o: 110 },
].map((r) => {
  const ax = { x: Math.sin(rad(r.o)), z: -Math.cos(rad(r.o)) }, pp = { x: Math.cos(rad(r.o)), z: Math.sin(rad(r.o)) };
  const pts: GP[] = [];
  for (let t = -25; t <= 25.01; t += 1.25) {
    const off = 2.2 * Math.sin(t * 0.22 + 1.3);
    pts.push({ x: r.x + ax.x * t + pp.x * off, z: r.z + ax.z * t + pp.z * off });
  }
  return { ...r, ax, pts };
});

// puzzle 2: the antenna part sits at the bottom of the northern rille; on the ground its signal echoes off the rabbit rock
export const T2: GP = { x: RILLES[3].pts[20].x, z: RILLES[3].pts[20].z };

/** Where Bolt wakes up in the opening, and the opening walk to the rocket. */
export const OPENING_START = W(11.6, 43.5);
/** Where Bolt stands when the opening is skipped or the game restarts without it. */
export const SKIP_START: GP = { x: -9, z: 2.5 };
/** The knee-high ridge across the opening walk: the first jump. */
export const RIDGE_C = W(7.5, 27);

// decorative craters, kept clear of every designed spot and of the opening walk
const KEYPTS: GP[] = [...CRATERS, ...ROCKF, ...BASES, ...RILLES, RABBIT, W(11.6, 43.5), W(9, 34), W(7.5, 27), W(5.8, 21.7), W(3.5, 13)];
{
  const r = mulberry32(4242);
  let n = 0;
  while (n < 46) {
    const a = r() * Math.PI * 2, d = 26 + r() * 150, x = Math.cos(a) * d, z = Math.sin(a) * d, rr = 2 + Math.pow(r(), 2) * 7;
    if (KEYPTS.some((p) => Math.hypot(p.x - x, p.z - z) < rr + 11)) continue;
    CRATERS.push({ x, z, r: rr, dep: rr * 0.28 });
    n++;
  }
}

// puzzle 4: the shadow behind the wall rock, where Earth cannot be seen
export const Z4 = SHADOWZ[4];
/** Centre of the wall rock that hides Earth, and its half-width along EP2. */
export const WALL_C = addG(Z4, ED2, 10.5);
export const WALL_HALF = 9.5;
/** Where the igniter is buried. */
export const P4 = addG(Z4, ED2, 3.5);
