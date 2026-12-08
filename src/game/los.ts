// Line of sight over the terrain (docs/design/chapter2.md 9 #13, 2-1): a straight 3D segment, sampled every 2 m
// against the ground height; it is blocked where the ground rises 0.3 m or more above the line. The relay lamps
// (4 Hz while carrying), the relay placing test, Mira's eye and the design tests all use this one function.
// Pure (the height function can be passed in); no allocation per call when an `out` record is given.
import { RELAY } from '../config/tuning';
import { heightAt } from '../world/terrain';

/** Ground height function, world (x, z) -> y. */
export type HeightFn = (x: number, z: number) => number;

export const LOS_STEP: number = RELAY.losStep;
export const LOS_TOL: number = RELAY.losTol;

/** What a sight-line test found. */
export interface LosHit {
  /** true when nothing blocks the line */
  clear: boolean;
  /** first blocking sample (world), valid when !clear */
  x: number;
  y: number;
  z: number;
  /** 0..1 along the segment of the first blocking sample (1 when clear) */
  t: number;
  /** smallest (line height - ground) over the samples (m); < tol means blocked */
  minClear: number;
}

/** A fresh result record (reuse it across calls to avoid allocating). */
export const losHit = (): LosHit => ({ clear: true, x: 0, y: 0, z: 0, t: 1, minClear: Infinity });

/**
 * Sight line from A to B (world points). Samples the interior of the segment every `step` m (the end points are not
 * sampled: they are a head and a target, above the ground by construction).
 */
export function losTest(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  out: LosHit = losHit(),
  h: HeightFn = heightAt,
  step: number = LOS_STEP,
  tol: number = LOS_TOL,
): LosHit {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const n = Math.max(1, Math.ceil(len / step));
  out.clear = true;
  out.t = 1;
  out.minClear = Infinity;
  for (let i = 1; i < n; i++) {
    const t = i / n, x = ax + dx * t, y = ay + dy * t, z = az + dz * t;
    const c = y - h(x, z);
    if (c < out.minClear) out.minClear = c;
    if (c <= -tol && out.clear) {
      out.clear = false;
      out.x = x;
      out.y = y;
      out.z = z;
      out.t = t;
    }
  }
  return out;
}

/** True when nothing blocks the line A -> B. */
export function losClear(ax: number, ay: number, az: number, bx: number, by: number, bz: number, h: HeightFn = heightAt): boolean {
  return losTest(ax, ay, az, bx, by, bz, SCRATCH, h).clear;
}
const SCRATCH = losHit();

/**
 * Sight from a head `headH` m above the ground at (x, z) to a fixed world target, cached per 1 m ground cell:
 * the answer is computed at the cell's centre and reused while the carrier stays in that cell. For the 4 Hz relay
 * lamps; the placing test should use the same cache (or the same cell centre) so the lamps and the result agree.
 */
export class LosCellCache {
  private cx = NaN;
  private cz = NaN;
  readonly hit: LosHit = losHit();
  constructor(
    public tx: number,
    public ty: number,
    public tz: number,
    public headH: number = RELAY.headH,
    private readonly h: HeightFn = heightAt,
  ) {}

  /** Move the target (clears the cache). */
  setTarget(tx: number, ty: number, tz: number): void {
    this.tx = tx;
    this.ty = ty;
    this.tz = tz;
    this.invalidate();
  }

  invalidate(): void {
    this.cx = NaN;
  }

  /** The sight result for the 1 m cell holding (x, z). */
  test(x: number, z: number): LosHit {
    const cx = Math.floor(x), cz = Math.floor(z);
    if (cx === this.cx && cz === this.cz) return this.hit;
    this.cx = cx;
    this.cz = cz;
    const px = cx + 0.5, pz = cz + 0.5;
    return losTest(px, this.h(px, pz) + this.headH, pz, this.tx, this.ty, this.tz, this.hit, this.h);
  }
}
