// The dark floor of the south crater, in numbers: where one may walk, where the wall begins, and where things stand. All of it
// comes from areas/south.ts; here it only gets the words this set needs. Pure: no three.js, no DOM.
import { F, FLOOR_A, FLOOR_B, FLOOR_Y, MIRRORS, PIT, PROPS, RAMP, RIM_AZ, RIM_H, SHADOW_ENTRY } from '../../areas/south';
import { periodicCurve } from '../terrain/features';

export { F, FLOOR_Y, SHADOW_ENTRY };
const L = F.L;
export interface P2 {
  x: number;
  z: number;
}
export interface P3 extends P2 {
  y: number;
}

/** How high the rim stands over the floor in a direction (degrees from north, clockwise). */
export const rimAt = periodicCurve(RIM_AZ, RIM_H);
const WALL = Math.tan((65 * Math.PI) / 180);
/** The floor's edge in a direction (rad from north), metres from the middle. */
export const floorR = (a: number): number => 1 / Math.hypot(Math.sin(a) / FLOOR_A, Math.cos(a) / FLOOR_B);
/** ... and the rim's. */
export const rimR = (a: number): number => floorR(a) + rimAt((((a * 180) / Math.PI) % 360 + 360) % 360) / WALL;

/** The mirrors: on the rim (it stands in the sun), beside the great boulder, and the one that has fallen. */
export const MIRROR = { rim: MIRRORS.A, near: MIRRORS.B, far: MIRRORS.C, half: MIRRORS.A.size / 2 } as const;
/** The old ice stands up out of the pit: this is what the light has to reach. */
export const ICE = { x: PIT.x, z: PIT.z, y: FLOOR_Y + 0.35, r: 2.6, pit: PIT.r } as const;
export const BOULDER = PROPS.guardianRock;
/** Everything on the floor that light and steps go round. */
export const ROCKS = [
  { ...PROPS.guardianRock }, { ...PROPS.cradleRock }, { ...PROPS.similarRocks[0]! }, { ...PROPS.similarRocks[1]! },
] as const;

/** The plates that give light back to whoever sends it, each with a tip that points to the next; the last one to the fallen mirror. */
export const PLATES = (() => {
  const at: P2[] = [PROPS.reflectors[0]!, PROPS.reflectors[1]!, PROPS.reflectors[3]!], next: P2[] = [at[1]!, at[2]!, MIRROR.far];
  return at.map((p, i) => ({ x: p.x, z: p.z, y: FLOOR_Y + 0.55, to: Math.atan2(next[i]!.x - p.x, next[i]!.z - p.z) }));
})();

/** Where the visit begins: beside the mended mirror on the rim, at the head of the way down. */
export const START = { ...L(2.2, 24.2), face: Math.atan2(-2.2, 1) };
export const RAMP_TOP = L(0, 23.2), RAMP_FOOT = L(-19, 5);

/* ---------- where he may walk ---------- */
const EDGE = 0.9;
const nearest = {
  floor(u: number, v: number): [number, number] {
    const k = Math.hypot(u / (FLOOR_A - EDGE), v / (FLOOR_B - EDGE));
    return k <= 1 ? [u, v] : [u / k, v / k];
  },
  ramp(u: number, v: number): [number, number] {
    const a = [0, 23.2] as const, b = [-17.2, 6.7] as const, du = b[0] - a[0], dv = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv))), cu = a[0] + du * t, cv = a[1] + dv * t;
    const d = Math.hypot(u - cu, v - cv), w = RAMP.halfW - 0.45;
    return d <= w ? [u, v] : [cu + ((u - cu) / d) * w, cv + ((v - cv) / d) * w];
  },
  /** the flat band on the rim, round the head of the way down */
  rim(u: number, v: number): [number, number] {
    let x = Math.max(-5, Math.min(7.5, u)), y = Math.max(22.9 + 0.02 * u * u, Math.min(26.6, v));
    if (x > 4.6 && y < 23.6) y = 23.6; // the mirror's foot
    return [x, y];
  },
};
/** The nearest place to (x, z) where he may stand. */
export function keepIn(x: number, z: number): P2 {
  const { u, v } = F.toLocal({ x, z });
  let best: [number, number] = [u, v], d = Infinity;
  for (const f of Object.values(nearest)) {
    const p = f(u, v), e = Math.hypot(p[0] - u, p[1] - v);
    if (e < d) (best = p), (d = e);
  }
  return L(best[0], best[1]);
}
