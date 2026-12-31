// Where he stands when his left boot fills an old print, and the one print the picture of it is taken at. Pure.
import { WAKE as W } from '../../../config/ch2-ship';
import type { OldPrint } from '../../../world/old-way';
import { rowPrints } from '../../../world/valley-rows';

/** The print the picture of his boot is taken at, and where he stands in it; whatever way he goes, it is this one (WAKE.boot). */
export function bootPlace(): { x: number; z: number; face: number; prints: OldPrint[] } {
  const near = rowPrints('back').filter((p) => Math.abs(p.z - W.boot.z) < 1.6).sort((a, b) => Math.abs(a.z - W.boot.z) - Math.abs(b.z - W.boot.z)), p = near[0]!;
  return { ...stoodIn(p, p.yaw), prints: near };
}
/** Where he stands when his left boot fills this print. */
export const stoodIn = (p: { x: number; z: number }, face: number): { x: number; z: number; face: number } => ({ x: p.x - Math.cos(face) * 0.235 - Math.sin(face) * 0.045, z: p.z + Math.sin(face) * 0.235 - Math.cos(face) * 0.045, face });
