// The stones of the valley (docs/design/ch2-parts/south.md 6): the fallen heap that closes the wide bright way, the big one somebody walked
// round twice, a row of low ones between the two trails in the slit, and rubble at the foot of the walls. Pure; world/props.ts draws them.
import { GULLY, PROPS } from '../areas/south';
import { hash3, mulberry32 } from '../core/math';
import { heightAt } from './terrain';
import { valleyDist } from './terrain/valley-walk';
import { rowPrints } from './valley-rows';

export interface ValleyRock {
  x: number;
  z: number;
  /** its foot */
  y: number;
  /** half-widths and half-height (m) */
  w: number;
  h: number;
  turn: [number, number, number];
  kind: 'heap' | 'stray' | 'slit' | 'rubble';
}
let made: ValleyRock[] | null = null;
/** The big ones first: those cast. */
export function valleyRocks(): readonly ValleyRock[] {
  if (made) return made;
  const out: ValleyRock[] = [], rng = mulberry32(153), prints = [...rowPrints('out'), ...rowPrints('back')].filter((p) => p.z > 125);
  const put = (kind: ValleyRock['kind'], x: number, z: number, w: number, h: number, up = 0): void => {
    const k = out.length, low = Math.min(...[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => heightAt(x + a! * w * 0.6, z + b! * w * 0.6)));
    out.push({ kind, x, z, y: low + up, w, h, turn: [(hash3(k, 1, 5) - 0.5) * 0.7, hash3(k, 2, 5) * 6.3, (hash3(k, 3, 5) - 0.5) * 0.7] });
  };
  const free = (x: number, z: number): number => Math.min(...prints.map((p) => Math.hypot(p.x - x, p.z - z)));
  put('stray', PROPS.strayStone.x, PROPS.strayStone.z, 1.55, PROPS.strayStone.h * 0.62);
  // the heap: from wall to wall across the end of the gully, the largest in the middle, two on top of the others
  const end = GULLY.end + 2.6;
  for (const [dx, dz, w, h, up] of [[0, -3.9, 1.5, 1.2, 0], [0, -1.5, 1.9, 1.7, 0], [-0.3, 1.2, 2, 1.8, 0], [0.4, 3.9, 1.6, 1.4, 0], [2.4, -2.8, 2, 1.9, 0.3], [2.6, 0.4, 2.1, 2, 0.5], [2.2, 3.4, 1.8, 1.8, 0.3], [1, -0.3, 1.2, 1, 2], [-1.7, -2.6, 0.8, 0.7, 0]] as const) put('heap', end + dx, GULLY.z + dz, w, h, up);
  // between the way out and the way back, so that one does not compare the steps yet: each stone lies where it is furthest from both
  for (let i = 0; i < 12; i++) {
    const t = i / 11, x = -26.2 - 8.3 * t, z = 165.6 + 10 * t, s = 0.22 + 0.2 * rng();
    let best = 0, at = [x, z] as [number, number];
    for (let d = -2.4; d <= 2.4; d += 0.2) {
      const q: [number, number] = [x + 0.78 * d, z - 0.62 * d], f = free(...q);
      if (f > best) [best, at] = [f, q];
    }
    put('slit', at[0] + (rng() - 0.5) * 0.4, at[1] + (rng() - 0.5) * 0.4, s * 1.15, s);
  }
  for (let left = 40, tries = 0; left && tries < 4000; tries++) {
    const x = -55 + 78 * rng(), z = 133 + 100 * rng(), d = valleyDist(x, z), s = 0.14 + 0.34 * rng() ** 2;
    if (d < -0.5 || d > 0.9 || free(x, z) < 1.2 || Math.hypot(heightAt(x + 0.4, z) - heightAt(x - 0.4, z), heightAt(x, z + 0.4) - heightAt(x, z - 0.4)) > 0.5) continue;
    put('rubble', x, z, s, s * 0.8);
    left--;
  }
  return (made = out);
}
