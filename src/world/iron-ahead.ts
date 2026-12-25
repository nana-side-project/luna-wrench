// Which dark sand before Bolt his sight can name (story/sight-things.ts). Pure.
import { GATHER_SIGHT } from '../config/tuning';
import { richAt } from './iron-dug';

/** A place on the plain. */
interface Flat {
  x: number;
  z: number;
}
/** What is tried, best first: m before him, and rad aside. */
const ASIDE = [0.32, -0.32, 0.18, -0.18, 0.5, -0.5, 0.05], AWAY = [7, 8.5, 5.5, 10, 12, 4.5, 14];
/**
 * Where dark sand lies before him that can be seen from `eye` looking along (dx, dz): well beside him on the picture, and
 * not behind the ship.
 */
export function ironAhead(at: Flat, eye: Flat, dx: number, dz: number): Flat | null {
  const a = Math.atan2(dz, dx), him = Math.atan2(at.z - eye.z, at.x - eye.x);
  for (const d of AWAY)
    for (const o of ASIDE) {
      const p = { x: at.x + Math.cos(a + o) * d, z: at.z + Math.sin(a + o) * d }, vx = p.x - eye.x, vz = p.z - eye.z;
      const off = Math.atan2(vz, vx) - him;
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < GATHER_SIGHT.beside) continue;
      const k = Math.max(0, Math.min(1, -(eye.x * vx + eye.z * vz) / (vx * vx + vz * vz)));
      if (Math.hypot(eye.x + vx * k, eye.z + vz * k) < GATHER_SIGHT.shipR) continue;
      if (richAt(p.x, p.z, 0.9) >= 1) return p; // as large as its circle
    }
  return null;
}
