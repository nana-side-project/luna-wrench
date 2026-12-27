// Where Bolt's 24 iron plates lie on her hull: pure sums (config/ship.ts has the holes). Used by the mesh (ship-mend.ts), by
// the plates on their way (ship-plates.ts) and by the list of blows with which he drives one home (story/plate-score.ts).
import { HOLES, PLATES } from '../config/ship';
import { mulberry32 } from '../core/math';
import { hullR } from './ship-stance';

/** Which quarter of its hole plate n covers. */
export const quarter = (n: number): { hole: number; right: number; up: number } => ({ hole: Math.floor(n / PLATES.each), right: n % 2, up: (n >> 1) % 2 });
/** Metres a plate laps over the edge of its hole. */
const LAP = 0.045;
/** Plate n before its corners are cut askew: az from and to, y from and to; scale: degrees a metre there. */
export function plateBox(n: number): { a0: number; a1: number; y0: number; y1: number; scale: number } {
  const { hole, right, up } = quarter(n), [a0, a1, y0, y1] = HOLES[hole]!, rh = mulberry32(400 + hole), am = a0 + (a1 - a0) * (0.5 + (rh() - 0.5) * 0.14), ym = y0 + (y1 - y0) * (0.5 + (rh() - 0.5) * 0.12), scale = 57.3 / hullR((y0 + y1) / 2);
  return { a0: right ? am - 0.02 * scale : a0 - LAP * scale, a1: right ? a1 + LAP * scale : am + 0.02 * scale, y0: up ? ym - 0.02 : y0 - LAP, y1: up ? y1 + LAP : ym + 0.02, scale };
}
/** The middle of each plate on the hull: azimuth and height. */
export const plateAt: readonly { az: number; y: number }[] = Array.from({ length: PLATES.all }, (_, n) => {
  const b = plateBox(n);
  return { az: (b.a0 + b.a1) / 2, y: (b.y0 + b.y1) / 2 };
});
