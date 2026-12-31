// Ground temperature on the plain and in the valley (docs/design/chapter2.md 9 #14); the dark crater has its own (Place.cold):
//   - a chapter-1 permanent shadow zone: -231 (the approved chapter-1 readout, "永久影");
//   - in the sun: the prototype's day formula, -40 + 4.2 (sunEl - 7) rounded (-170 when the sun is down), the same
//     numbers ui/hud.ts shows in chapter 1 (about -2 at chapter 2's tau 0.73);
//   - baked ground the sun does not reach (the valley's evening shade): -150, shown as 日かげ.
// Pure apart from reading the baked light data; tau is passed in (sky.ts imports the renderer). No allocation when
// an `out` record is given.
import { CH2, THERMAL_CH2 } from '../config/tuning';
import { inShadow } from './terrain';
import { inBake, sunVisAt } from './terrain/bake';
import { sunAzEl } from './terrain/sun';

export type TempKind = 'sun' | 'permanent' | 'shade';
export interface TempReading {
  /** degrees Celsius (whole numbers) */
  c: number;
  kind: TempKind;
}
export const tempReading = (): TempReading => ({ c: 0, kind: 'sun' });

/** Chapter 1's readouts (ui/hud.ts updateHud). */
export const CH1_PERMANENT = -231;
export function sunlitTemp(sunEl: number): number {
  return sunEl < -2 ? -170 : Math.round(-40 + Math.max(0, sunEl - 7) * 4.2);
}

/** Sun visibility below which ground counts as shaded. */
const SHADED = 0.5;

/** Temperature reading at (x, z) at time of day tau. */
export function readTemp(x: number, z: number, tau: number = CH2.tau, out: TempReading = tempReading()): TempReading {
  if (inShadow(x, z)) {
    out.c = CH1_PERMANENT;
    out.kind = 'permanent';
    return out;
  }
  const lit = sunVisAt(x, z, tau) >= SHADED;
  if (!lit) {
    if (inBake(x, z)) {
      out.c = THERMAL_CH2.shade;
      out.kind = 'shade';
      return out;
    }
  }
  out.c = sunlitTemp(sunAzEl(tau).el);
  out.kind = 'sun';
  return out;
}

const R = tempReading();
/** Temperature (deg C) at (x, z) at time of day tau. */
export function tempAt(x: number, z: number, tau: number = CH2.tau): number {
  return readTemp(x, z, tau, R).c;
}
