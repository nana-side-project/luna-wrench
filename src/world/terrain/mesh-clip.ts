// The plain's mesh as nested square grids round a focus (Bolt): level 0 has 6 cm cells and reaches 2.25 m, each further
// level doubles both. This file is the pure part: which grid points exist, their heights (kept up to date strip by
// strip as the focus moves), and the rendered surface as a function, for the tests. mesh.ts draws it; its vertex shader
// repeats vertexHeight() exactly.
//
// No cracks and no popping: towards its outer edge a level's extra points slide onto the next level's surface (morph),
// and where a finer level lies on top, the coarser one is pulled down out of sight (sink).
import type { HeightFn } from '../../game/los';
import { smooth } from '../../core/math';
import { heightAt } from '../terrain';
import { CORRIDOR, WALK_EDGE, beforeSouth, inBox, reach, southOpen } from './region';
import { valleyDist } from './valley-walk';

export const LEVELS = 9;
/** How many of them are drawn. The last one lies beyond the plain, wherever he stands on it; from the rim of the crater the ship is seen across it. */
export const levelsNow = (): number => (southOpen() ? LEVELS : LEVELS - 1);
/** Cells per side of a level (a multiple of 4). */
export const N = 72;
export const CELL0 = 0.0625;
/** Side of a level's height store: a window of N + 1 points wraps round in it. */
export const STORE = N + 4;
/** From here outwards (m from the rocket) the plain dips under the rim landscape's mesh, which starts at 140 m. */
export const PLAIN_EDGE = 149;
const EDGE_DIP = 0.5;
/** Points further out than this are never seen: no need to ask heightAt. */
const BLIND = PLAIN_EDGE + 24;
/** Levels finer than this one (cells up to 25 cm) may interpolate. */
const SMOOTH_LEVELS = 3;
const MORPH0 = N * 0.34, MORPH1 = N / 2 - 1.01;
/** Constants the vertex shader needs to repeat vertexHeight(). */
export const CLIP_DEFINES = { LW_N: N, LW_STORE: STORE, LW_LEVELS: LEVELS, LW_CELL0: CELL0, LW_EDGE: PLAIN_EDGE, LW_DIP: EDGE_DIP, LW_M0: MORPH0, LW_M1: MORPH1 } as const;

export const cellOf = (level: number): number => CELL0 * 2 ** level;
const wrap = (i: number): number => ((i % STORE) + STORE) % STORE;

export { WALK_EDGE };
/** Round the corridor, up to where nothing is seen any more. step, wide: of the table and the mean, in m and in points each way. */
const MEAN = { x0: CORRIDOR.x0 - 45, x1: CORRIDOR.x1 + 45, z0: 100, z1: CORRIDOR.z1 + 45, step: 2.5, wide: 2 };
/** The same within the corridor, over some 5 m: for the walls he walks beside. */
const NEAR = { x0: CORRIDOR.x0 - 3, x1: CORRIDOR.x1 + 3, z0: CORRIDOR.z0 - 3, z1: CORRIDOR.z1 + 3, step: 1.2, wide: 2 };
let mean: HeightFn | null = null, near: HeightFn | null = null;
beforeSouth(() => void ((mean ??= meanTable(heightAt)), (near ??= meanTable(heightAt, NEAR))));
function meanTable(h: HeightFn, box: typeof MEAN = MEAN): HeightFn {
  const { x0, z0, step, wide } = box, nx = Math.ceil((box.x1 - x0) / step) + 1, nz = Math.ceil((box.z1 - z0) / step) + 1;
  let a = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) a[j * nx + i] = h(x0 + i * step, z0 + j * step);
  for (const [di, dj] of [[1, 0], [0, 1]] as const) {
    const b = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        let sum = 0;
        for (let k = -wide; k <= wide; k++) sum += a[Math.min(nz - 1, Math.max(0, j + k * dj)) * nx + Math.min(nx - 1, Math.max(0, i + k * di))]!;
        b[j * nx + i] = sum / (2 * wide + 1);
      }
    a = b;
  }
  return (x, z) => {
    const u = (x - x0) / step, v = (z - z0) / step, i = Math.min(nx - 2, Math.floor(u)), j = Math.min(nz - 2, Math.floor(v)), s = u - i, t = v - j, k = j * nx + i;
    return (a[k]! * (1 - s) + a[k + 1]! * s) * (1 - t) + (a[k + nx]! * (1 - s) + a[k + nx + 1]! * s) * t;
  };
}

/**
 * The heights to draw. Within WALK_EDGE exactly `h`; beyond it, where the coarse grid would turn chapter 2's sheer
 * cliffs into saw teeth, a mean over some 10 m, so that they read as broken slopes.
 */
export function drawnHeight(h: HeightFn): HeightFn {
  return (x, z) => {
    // in the corridor of the south he walks on the floor alone: the walls beside it are smoothed too, from their foot on, the further up the
    // wider: a sheer edge across the coarser grids comes out as a saw
    const r = reach(x, z), past = Math.sqrt(x * x + z * z) - WALK_EDGE, foot = southOpen() && r <= WALK_EDGE && past > 0 ? Math.min(past * 0.35, 1.3 - valleyDist(x, z)) : 0, off = r > WALK_EDGE ? r - WALK_EDGE : foot - 2.2;
    let own = h(x, z);
    if (foot > 0) own += ((near ??= meanTable(heightAt, NEAR))(x, z) - own) * smooth(0, 2.2, foot);
    if (off <= 0) return own;
    const w = Math.min(1, off / 5);
    if (southOpen() && x > MEAN.x0 && x < MEAN.x1 && z > MEAN.z0 && z < MEAN.z1) return own + ((mean ??= meanTable(heightAt))(x, z) - own) * w; // the same mean, from a table: he walks beside those walls
    let sum = own;
    for (let k = 0; k < 8; k++) sum += h(x + Math.cos(k * 0.785) * 3 * w, z + Math.sin(k * 0.785) * 3 * w) + h(x + Math.cos(k * 0.785 + 0.39) * 6.5 * w, z + Math.sin(k * 0.785 + 0.39) * 6.5 * w);
    return own + (sum / 17 - own) * w;
  };
}

/** The rim's triangles that do not stand in the corridor of the south, whose ground is the plain's while it is open. */
export function outsideCorridor(tris: ArrayLike<number>, pos: ArrayLike<number>): number[] {
  const c = CORRIDOR, out: number[] = [], within = (i: number): boolean => inBox(pos[i * 3]!, pos[i * 3 + 2]!, c.x0, c.x1, c.z0, c.z1, c.round) > 0;
  for (let t = 0; t < tris.length; t += 3) if (!within(tris[t]!) && !within(tris[t + 1]!) && !within(tris[t + 2]!)) out.push(tris[t]!, tris[t + 1]!, tris[t + 2]!);
  return out;
}

/** Let the inner rings of the rim's mesh (x, y, z triples, metres) run out just below the drawn plain, so that no edge floats. */
export function settleRim(pos: Float32Array | Float64Array, h: HeightFn): void {
  for (let i = 0; i < pos.length; i += 3) {
    const t = (Math.hypot(pos[i], pos[i + 2]) - 140.5) / 9;
    if (t >= 1) continue;
    const w = t <= 0 ? 0 : t * t * (3 - 2 * t);
    pos[i + 1] = (h(pos[i], pos[i + 2]) - 0.9) * (1 - w) + pos[i + 1] * w;
  }
}

/**
 * The rim landscape's surface as a height function; -9 on its inside, where the plain is. `pos` is the rim's polar grid
 * as game_ground.py writes it: columns by azimuth (the two at the seams double), rings outwards.
 */
export function rimHeight(pos: ArrayLike<number>): HeightFn {
  const n = pos.length / 3;
  let K = 1;
  while (K < n && Math.hypot(pos[K * 3], pos[K * 3 + 2]) > Math.hypot(pos[K * 3 - 3], pos[K * 3 - 1])) K++;
  const cols = n / K, half = cols / 2 - 1, rad = new Float32Array(n);
  for (let i = 0; i < n; i++) rad[i] = Math.sqrt(pos[i * 3] ** 2 + pos[i * 3 + 2] ** 2);
  return (x, z) => {
    const r = Math.sqrt(x * x + z * z), a = ((Math.atan2(x, -z) / Math.PI + 2) % 2) * half, c = Math.min(2 * half - 1, Math.floor(a)), col = (c < half ? c : c + 1) * K, f = a - c;
    if (r < rad[col]) return -9; // the plain
    let k = 0;
    while (k < K - 2 && rad[col + k + 1] < r) k++;
    const g = Math.min(1, (r - rad[col + k]) / (rad[col + k + 1] - rad[col + k])), at = (q: number): number => pos[q * 3 + 1] * (1 - g) + pos[q * 3 + 4] * g;
    return at(col + k) * (1 - f) + at(col + K + k) * f;
  };
}

/** The surface a player sees at a point: heightAt where he can walk; beyond, the smoothed plain or the rim's mesh, whichever lies on top. */
export function seenHeight(h: HeightFn, rim: HeightFn): HeightFn {
  const plain = drawnHeight(h);
  return (x, z) => {
    const r = reach(x, z);
    if (r <= WALK_EDGE) return plain(x, z);
    return Math.max(plain(x, z) - EDGE_DIP * Math.max(0, r - PLAIN_EDGE), r > 140 ? rim(x, z) : -99);
  };
}

/**
 * How high the rim landscape stands before each of its vertices, looking east, south, west and north: tangent of the
 * horizon's elevation / 1.5, 0..255. The shadow map does not reach out there, so the rim shades itself with this.
 */
export function rimHorizon(pos: ArrayLike<number>): Uint8Array {
  const n = pos.length / 3, out = new Uint8Array(n * 4), height = rimHeight(pos);
  for (let i = 0; i < n; i++)
    for (let d = 0; d < 4; d++) {
      const dx = d === 0 ? 1 : d === 2 ? -1 : 0, dz = d === 1 ? 1 : d === 3 ? -1 : 0, y = pos[i * 3 + 1] + 0.3;
      let top = 0;
      for (let s = 5; s < 170; s *= 1.5) top = Math.max(top, (height(pos[i * 3] + dx * s, pos[i * 3 + 2] + dz * s) - y) / s);
      out[i * 4 + d] = Math.min(255, (top / 1.5) * 255);
    }
  return out;
}

export class ClipField {
  /** LEVELS layers of STORE x STORE heights; grid point (i, k) of a level sits at [wrap(k) * STORE + wrap(i)]. */
  readonly data = new Float32Array(LEVELS * STORE * STORE);
  /** Centre of each level in its own cells (always even): x, z pairs. */
  readonly centre = new Int32Array(LEVELS * 2);
  /** Levels whose heights changed in the last moveTo(). */
  readonly dirty = new Uint8Array(LEVELS);
  fx = NaN;
  fz = NaN;
  private filled = false;

  constructor(private readonly h: HeightFn) {}

  /**
   * The height function is asked only for points no coarser level has. On the fine levels, points in between are
   * interpolated as long as the ground there is smooth (not on the edge of a rille), which spares a running Bolt nine
   * in ten calls and their garbage. The result depends on the point alone, never on the way he came.
   */
  private put(level: number, i: number, k: number): void {
    const data = this.data, slot = (level * STORE + wrap(k)) * STORE + wrap(i), c = cellOf(level), x = i * c, z = k * c;
    if (reach(x, z) > BLIND) {
      data[slot] = 0;
      return;
    }
    if (level < LEVELS - 1) {
      const oi = i & 1, ok = k & 1, up = (level + 1) * STORE, a = i >> 1, b = k >> 1;
      if (!oi && !ok) {
        data[slot] = data[(up + wrap(b)) * STORE + wrap(a)];
        return;
      }
      if (level < SMOOTH_LEVELS) {
        // four points in a row through this one; in the middle of a cell along the diagonal
        const p = data[(up + wrap(b - ok)) * STORE + wrap(a - oi)], q = data[(up + wrap(b)) * STORE + wrap(a)], r = data[(up + wrap(b + ok)) * STORE + wrap(a + oi)], s = data[(up + wrap(b + 2 * ok)) * STORE + wrap(a + 2 * oi)];
        const bend = (q + r - p - s) / 16;
        if (bend < 0.0015 && bend > -0.0015) {
          data[slot] = (q + r) * 0.5 + bend;
          return;
        }
      }
    }
    data[slot] = this.h(x, z);
  }

  /** Centre the grids on a point; only the newly uncovered strips are computed. Returns whether any height changed. */
  moveTo(x: number, z: number): boolean {
    this.fx = x;
    this.fz = z;
    let any = false;
    for (let L = LEVELS - 1; L >= 0; L--) { // coarse to fine: each takes half its points from the one above
      const s = 2 * cellOf(L), cx = 2 * Math.round(x / s), cz = 2 * Math.round(z / s), ox = this.centre[L * 2], oz = this.centre[L * 2 + 1];
      this.dirty[L] = 0;
      if (this.filled && cx === ox && cz === oz) continue;
      this.centre[L * 2] = cx;
      this.centre[L * 2 + 1] = cz;
      this.dirty[L] = 1;
      any = true;
      const H = N / 2, whole = !this.filled || Math.abs(cx - ox) > N || Math.abs(cz - oz) > N;
      for (let k = cz - H; k <= cz + H; k++) {
        const old = !whole && k >= oz - H && k <= oz + H; // this row was there before: only its new ends
        for (let i = cx - H; i <= cx + H; i++) {
          if (old && i >= ox - H && i <= ox + H) {
            i = ox + H;
            continue;
          }
          this.put(L, i, k);
        }
      }
    }
    this.filled = true;
    return any;
  }

  /** Ask again for every point further than `from` m from the ship: the ground out there has become another. */
  refresh(from: number): void {
    if (!this.filled) return;
    for (let L = LEVELS - 1; L >= 0; L--) {
      const c = cellOf(L), cx = this.centre[L * 2], cz = this.centre[L * 2 + 1], H = N / 2;
      if (Math.hypot(cx, cz) * c + H * c * Math.SQRT2 < from) continue;
      for (let k = cz - H; k <= cz + H; k++) for (let i = cx - H; i <= cx + H; i++) if ((i * i + k * k) * c * c > from * from) this.put(L, i, k);
      this.dirty[L] = 1;
    }
  }

  private at(level: number, i: number, k: number): number {
    return this.data[(level * STORE + wrap(k)) * STORE + wrap(i)];
  }

  /** Height the vertex shader gives grid point (i, k) of a level. */
  vertexHeight(level: number, i: number, k: number): number {
    const c = cellOf(level), x = i * c, z = k * c;
    let h = this.at(level, i, k);
    if (level < levelsNow() - 1) {
      const m = Math.min(1, Math.max(0, (Math.max(Math.abs(x - this.fx), Math.abs(z - this.fz)) / c - MORPH0) / (MORPH1 - MORPH0)));
      const oi = i & 1, ok = k & 1;
      if (m > 0 && (oi || ok)) h += m * (0.5 * (this.at(level, i + oi, k - ok) + this.at(level, i - oi, k + ok)) - h);
    }
    if (level > 0) {
      const d = Math.max(Math.abs(i - this.centre[level * 2 - 2] * 0.5), Math.abs(k - this.centre[level * 2 - 1] * 0.5));
      if (d < N / 4 - 0.5) h -= 1.5 * c;
    }
    return h - EDGE_DIP * Math.max(0, reach(x, z) - PLAIN_EDGE);
  }

  /** The finest level that covers a point, or -1. */
  levelAt(x: number, z: number): number {
    for (let L = 0; L < levelsNow(); L++) {
      const c = cellOf(L);
      if (Math.max(Math.abs(x / c - this.centre[L * 2]), Math.abs(z / c - this.centre[L * 2 + 1])) <= N / 2) return L;
    }
    return -1;
  }

  /** The rendered surface at a point: the triangle of the finest level there. */
  surface(x: number, z: number, level = this.levelAt(x, z)): number {
    const c = cellOf(level), gx = x / c, gz = z / c;
    const i = Math.min(Math.floor(gx), this.centre[level * 2] + N / 2 - 1), k = Math.min(Math.floor(gz), this.centre[level * 2 + 1] + N / 2 - 1), u = gx - i, v = gz - k;
    const b = this.vertexHeight(level, i + 1, k), d = this.vertexHeight(level, i, k + 1); // the shared diagonal
    if (u + v <= 1) {
      const a = this.vertexHeight(level, i, k);
      return a + (b - a) * u + (d - a) * v;
    }
    const e = this.vertexHeight(level, i + 1, k + 1);
    return e + (d - e) * (1 - u) + (b - e) * (1 - v);
  }
}

/** Triangles of one level as grid offsets from its centre: [i0, k0, i1, k1, i2, k2] each. Level > 0 leaves out what the finer level always covers. */
export function levelTriangles(level: number): Int16Array {
  const H = N / 2, hole = N / 4 - 2, out: number[] = [];
  for (let k = -H; k < H; k++)
    for (let i = -H; i < H; i++) {
      if (level > 0 && i >= -hole && i < hole && k >= -hole && k < hole) continue;
      out.push(i, k, i, k + 1, i + 1, k, i + 1, k, i, k + 1, i + 1, k + 1);
    }
  return Int16Array.from(out);
}

/**
 * Which part of a compass-ordered index to draw: the shortest arc of sectors that holds every visible one.
 * Returns the first sector (the index holds the full circle twice, so an arc may run past the end); `count` is set on out.
 */
export function visibleArc(visible: Uint8Array, out: { start: number; count: number }): void {
  const n = visible.length;
  let gap = 0, gapEnd = 0, run = 0;
  for (let i = 0; i < 2 * n; i++) {
    if (visible[i % n]) run = 0;
    else if (++run > gap) {
      gap = run;
      gapEnd = i;
    }
  }
  if (gap >= n) {
    out.start = out.count = 0;
    return;
  }
  out.start = gap ? (gapEnd + 1) % n : 0;
  out.count = n - gap;
}
