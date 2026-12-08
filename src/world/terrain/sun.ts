// The sun path as plain numbers (no three.js), for the terrain bake, the light tests and anything that runs in node.
// It is the same path as world/sky.ts sunAt() (which returns a THREE.Vector3 and imports the renderer): for
// tau < 0.8 (day) azimuth 90 -> 270 deg and elevation 7 + 33 sin(pi s); the night half dips below the horizon.
// Azimuth: degrees clockwise from north. Directions: x = east, y = up, z = -north (world).

const D2R = Math.PI / 180;

/** Sun azimuth and elevation (degrees) at lunar time of day tau (0..1). */
export function sunAzEl(tau: number): { az: number; el: number } {
  tau = ((tau % 1) + 1) % 1;
  if (tau < 0.8) {
    const s = tau / 0.8;
    return { az: 90 + 180 * s, el: 7 + 33 * Math.sin(Math.PI * s) };
  }
  const u = (tau - 0.8) / 0.2;
  return { az: (270 + 180 * u) % 360, el: 7 - 32 * Math.sin(Math.PI * u) };
}

/** Unit direction for an azimuth/elevation pair (same convention as layout.ts dirAzEl). */
export function dirOfAzEl(az: number, el: number, out: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 }): { x: number; y: number; z: number } {
  const ca = Math.cos(el * D2R);
  out.x = Math.sin(az * D2R) * ca;
  out.y = Math.sin(el * D2R);
  out.z = -Math.cos(az * D2R) * ca;
  return out;
}

/** Clock text (06:00 at dawn, 18:00 at sunset), the same rule as sky.ts lunarClock. */
export function clockOf(tau: number): string {
  const h = tau < 0.8 ? 6 + (tau / 0.8) * 12 : 18 + ((tau - 0.8) / 0.2) * 12, m = Math.floor(h * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** The Earth never moves in the sky (layout.ts EARTH_DIR). */
export const EARTH_AZEL = { az: 15, el: 10 } as const;
