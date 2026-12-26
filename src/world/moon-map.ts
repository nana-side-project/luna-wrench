// The Moon as it is seen from a ship: its hills, seas and craters, stamped into one map by code (nothing to download).
// Pure (no three.js). It is made bit by bit, so that nobody notices: moonMap() stops for breath about every millisecond.
import { mulberry32 } from '../core/math';

/** How far the work may still go: set `enough` and it finishes with the craters it has (the largest come first). */
export interface MoonJob {
  enough: boolean;
}

/** A field of soft noise, `cells` across the map, with `octaves` finer ones over it. */
function field(r: () => number): (x: number, y: number, octaves: number) => number {
  const M = 127, g = new Float32Array((M + 1) ** 2).map(() => r());
  const at = (x: number, y: number): number => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), w = h * h * (3 - 2 * h);
    const a = (j & M) * (M + 1), b = ((j + 1) & M) * (M + 1), p = i & M, q = (i + 1) & M;
    return (g[a + p]! * (1 - u) + g[a + q]! * u) * (1 - w) + (g[b + p]! * (1 - u) + g[b + q]! * u) * w;
  };
  return (x, y, octaves) => {
    let s = 0, k = 1, n = 0;
    for (let o = 0; o < octaves; o++) {
      s += k * at(x + o * 17, y + o * 31);
      n += k;
      k *= 0.55;
      x *= 2;
      y *= 2;
    }
    return s / n;
  };
}

/**
 * A square map of n x n pixels, four bytes each: the slope to the right and the slope downwards (128 = level, the square root
 * of its size in sixths, so that gentle slopes keep their detail), how bright the soil is, and 255.
 */
export function* moonMap(n: number, job: MoonJob = { enough: false }): Generator<void, Uint8Array<ArrayBuffer>> {
  const r = mulberry32(21), noise = field(r), h = new Float32Array(n * n), soil = new Float32Array(n * n), px = n / 1024;
  // the great seas, dark and smooth: drawn coarsely and stretched, they have no edges to lose
  const C = 128, sea = new Float32Array((C + 1) ** 2);
  for (let y = 0; y <= C; y++) for (let x = 0; x <= C; x++) sea[y * (C + 1) + x] = Math.min(1, Math.max(0, (noise((x / C) * 5 + 3, (y / C) * 5 + 1, 5) - 0.44) / 0.1));
  yield;
  for (let y = 0; y < n; y++) {
    const v = (y / n) * C, j = Math.floor(v), f = v - j;
    for (let x = 0; x < n; x++) {
      const u = (x / n) * C, i = Math.floor(u), g = u - i, a = j * (C + 1) + i, b = a + C + 1, i0 = y * n + x;
      const high = (sea[a]! * (1 - g) + sea[a + 1]! * g) * (1 - f) + (sea[b]! * (1 - g) + sea[b + 1]! * g) * f;
      const fine = noise((x / n) * 62, (y / n) * 62, 4) - 0.5;
      h[i0] = fine * 2.1 * px * (0.35 + 0.65 * high);
      soil[i0] = 1 - 0.42 * (1 - high) + fine * 0.25;
    }
    if (y % 4 === 3) yield;
  }
  // craters, many small ones and few large, the large ones first: a later one cuts into those before it
  const list: [size: number, x: number, y: number, fresh: number][] = [];
  for (let i = 0; i < 19000; i++) list.push([Math.min(47, 1.15 * (1 - r() * 0.99997) ** -0.47) * px, r() * n, r() * n, r() ** 1.5]);
  list.sort((a, b) => b[0] - a[0]);
  yield;
  let work = 0;
  for (const [size, cx, cy, f] of list) {
    if (job.enough) break;
    const big = size / px, fresh = big > 20 ? 0.25 + 0.75 * f : f, R = size * 2.6, deep = size * (0.27 - 0.0014 * Math.min(90, big)) * (0.12 + 0.88 * fresh), e = 1 + 0.12 * Math.sin(cx);
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(n - 1, cy + R); y++) {
      for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(n - 1, cx + R); x++) {
        const dx = x - cx, dy = (y - cy) * e, d = Math.sqrt(dx * dx + dy * dy) / size;
        if (d > 2.7) continue;
        const a = big > 3 ? Math.atan2(dy, dx) : 0, q = d / (big > 3 ? 1 + 0.03 * Math.sin(a * 3 + cy) + 0.02 * Math.sin(a * 7 + cx) : 1), i = y * n + x;
        if (q > 2.6) continue;
        if (q < 1) h[i] = h[i]! * (1 - 0.6 * fresh * (1 - q * q)) + Math.max(-1, -1.02 + 1.32 * q ** 4) * deep + (big > 17 ? 0.4 * deep * Math.exp(-q * q * 30) : 0);
        else h[i]! += deep * 0.3 * Math.exp(-(q - 1) * 3.2);
        if (fresh > 0.93 && big > 5) soil[i]! += 0.22 * Math.exp(-(q - 0.6) * 1.6) * (0.6 + 0.4 * Math.sin(a * 13 + cy) ** 2); // rays of bright dust
      }
    }
    if ((work += R * R) > 4000) {
      work = 0;
      yield;
    }
  }
  const out = new Uint8Array(n * n * 4), slope = (v: number): number => 127.5 + 127.5 * Math.sign(v) * Math.sqrt(Math.min(1, Math.abs(v) / 6));
  const soft = (x: number, y: number): number => {
    const i = Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x));
    return h[i]!;
  };
  for (let y = 0; y < n; y++) {
    // slopes of the softened height: Sobel's sums, so that no crater shows the steps of the grid
    for (let x = 0; x < n; x++) {
      const l = soft(x - 1, y - 1) + 2 * soft(x - 1, y) + soft(x - 1, y + 1), rr = soft(x + 1, y - 1) + 2 * soft(x + 1, y) + soft(x + 1, y + 1);
      const u = soft(x - 1, y - 1) + 2 * soft(x, y - 1) + soft(x + 1, y - 1), d = soft(x - 1, y + 1) + 2 * soft(x, y + 1) + soft(x + 1, y + 1);
      out.set([slope((rr - l) / 4), slope((d - u) / 4), Math.min(255, Math.max(0, soil[y * n + x]! * 170)), 255], (y * n + x) * 4);
    }
    if (y % 8 === 7) yield;
  }
  return out;
}
