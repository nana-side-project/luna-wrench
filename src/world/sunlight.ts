// Is the evening sun on this place? For his headlamp and for whatever else lives by light and shade in chapter 2. Pure but for the baked
// maps, which are fetched with the first question (sunny until then). The maps know the land alone, so the ship's own shadow is worked out here.
import { rad, smooth } from '../core/math';
import { SUN_DIR } from './layout';
import { sunVisAt } from './terrain/bake';

/** The ship as a post: how thick and how high (m). */
const SHIP = { r: 2.1, h: 11 } as const;
/** 1: the ground here lies in the sun, 0: in the ship's shadow, soft at its edge. */
export function shipShade(x: number, z: number): number {
  const flat = Math.hypot(SUN_DIR.x, SUN_DIR.z);
  if (SUN_DIR.y <= Math.sin(rad(1)) || flat < 1e-3) return 1;
  const sx = SUN_DIR.x / flat, sz = SUN_DIR.z / flat, along = -(x * sx + z * sz), aside = Math.abs(x * sz - z * sx); // along: m behind the ship, as the sun sees it
  if (along < -SHIP.r) return 1;
  const end = (SHIP.h * flat) / SUN_DIR.y;
  return Math.max(smooth(SHIP.r - 0.3, SHIP.r + 0.5, aside), smooth(end - 1, end + 1, along), smooth(-0.3, -SHIP.r, along));
}
/** 0..1: how much of the sun reaches the ground here in the evening. */
export const inSun = (x: number, z: number): number => Math.min(sunVisAt(x, z), shipShade(x, z));
