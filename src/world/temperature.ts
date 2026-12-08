// Ground temperature (docs/design/chapter2.md 2-5, 9 #14). One function for every place:
//   - a chapter-1 permanent shadow zone: -231 (the approved chapter-1 readout, "永久影");
//   - in the sun: the prototype's day formula, -40 + 4.2 (sunEl - 7) rounded (-170 when the sun is down), the same
//     numbers ui/hud.ts shows in chapter 1 (about -2 at chapter 2's tau 0.73);
//   - inside a crater thermal field (areas: `thermal`) and out of the sun: -250 + 520 w + 0.12 d, -2 more in the pit,
//     clamped to [-248, -205] (w = baked view factor of sunlit ground, made monotone toward the pit, see
//     bake-compute.ts thermalEnvelope; d = m from the pit's centre);
//   - other baked ground the sun does not reach (the valley's evening shade): -150, shown as 日かげ.
// Pure apart from reading the baked light data; tau is passed in (sky.ts imports the renderer). No allocation when
// an `out` record is given.
import { CH2, THERMAL_CH2 } from '../config/tuning';
import { AREAS } from '../areas';
import type { ThermalSpec } from './macro';
import { getFeature, inShadow } from './terrain';
import { inBake, sunVisAt, thermalViewFactor } from './terrain/bake';
import type { CraterFeature } from './terrain/features';
import { sunAzEl } from './terrain/sun';

export type TempKind = 'sun' | 'permanent' | 'shade' | 'crater';
export interface TempReading {
  /** degrees Celsius (sun and chapter-1 values are whole numbers, crater values are not rounded) */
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

interface Field {
  spec: ThermalSpec;
  crater: CraterFeature;
}
let fields: Field[] | null = null;
function getFields(): Field[] {
  if (!fields) {
    fields = [];
    for (const a of AREAS)
      for (const t of a.thermal ?? []) {
        const c = getFeature<CraterFeature>(t.crater);
        if (c) fields.push({ spec: t, crater: c });
      }
  }
  return fields;
}

/** The thermal field holding (x, z): inside its crater's inner rim edge. */
function fieldAt(x: number, z: number): Field | null {
  for (const f of getFields()) {
    // the crater's centre is its bounds circle's centre
    const b = f.crater.bounds[0], dx = x - b.x, dz = z - b.z;
    const az = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
    if (dx * dx + dz * dz <= f.crater.innerR(az) ** 2) return f;
  }
  return null;
}

/** Crater formula at (x, z) for a field (no sun test). */
export function craterTemp(x: number, z: number, spec: ThermalSpec): number {
  const T = THERMAL_CH2, d = Math.hypot(x - spec.pit.x, z - spec.pit.z);
  let c = T.base + T.wK * thermalViewFactor(x, z) + T.dK * d;
  if (d < spec.pit.r) c += T.pit;
  return Math.max(T.min, Math.min(T.max, c));
}

/** Temperature reading at (x, z) at time of day tau. */
export function readTemp(x: number, z: number, tau: number = CH2.tau, out: TempReading = tempReading()): TempReading {
  if (inShadow(x, z)) {
    out.c = CH1_PERMANENT;
    out.kind = 'permanent';
    return out;
  }
  const lit = sunVisAt(x, z, tau) >= SHADED;
  if (!lit) {
    const f = fieldAt(x, z);
    if (f) {
      out.c = craterTemp(x, z, f.spec);
      out.kind = 'crater';
      return out;
    }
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
