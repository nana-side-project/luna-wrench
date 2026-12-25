// The ground as a store of iron grains, and the marks the comb leaves in it. Pure arrays, no scene.
// One grid of 720 x 720 texels (0.25 m) serves both: how many grains lie in a texel, and what the ground shader reads:
// R layers taken (0, 64, 128, 192, 255), G sideways place under the comb, from which the shader draws the furrows, B how dark
// with iron the soil is, A how fully the comb has passed (soft at the rims).
import { mulberry32, noise2, smooth } from '../core/math';
import { DARK_C, N, PATCHES, PLAIN_C, RAYS, far, rayHalf } from './table';

export const SIZE = 720, SPAN = 180, CELL = SPAN / SIZE, HALF = SPAN / 2, A = CELL * CELL;
/** G covers this many metres either side of the comb's middle. */
export const LAT = 2.95;
const LAYER = [0, 64, 128, 192, 255];

/** Grains of one unit layer in a texel (0: nothing here), kind of soil, layers taken. */
const base = new Float32Array(SIZE * SIZE), dark = new Uint8Array(SIZE * SIZE), took = new Uint8Array(SIZE * SIZE), blocked = new Uint8Array(SIZE * SIZE);
export const tex = new Uint8Array(SIZE * SIZE * 4);
/** The changed rectangle, in texels: x0, y0, x1, y1 (exclusive). Empty when x1 <= x0. */
export const dirty = { x0: SIZE, y0: SIZE, x1: 0, y1: 0 };
/** teeth: how many layers the comb reaches (1..4). */
export const know = { teeth: 1 };

const grow = (i: number, j: number): void => {
  if (i < dirty.x0) dirty.x0 = i;
  if (j < dirty.y0) dirty.y0 = j;
  if (i >= dirty.x1) dirty.x1 = i + 1;
  if (j >= dirty.y1) dirty.y1 = j + 1;
};
export function cleanRect(): void {
  dirty.x0 = dirty.y0 = SIZE;
  dirty.x1 = dirty.y1 = 0;
}
const idx = (x: number, z: number): number => {
  const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL);
  return i < 0 || j < 0 || i >= SIZE || j >= SIZE ? -1 : j * SIZE + i;
};

/** 0..1: how dark with iron the soil lies here after the landing. Above a half it also pays as dark soil: what is seen is what is there. */
const splinters = (() => {
  const r = mulberry32(88);
  return RAYS.flatMap(([a, len]) => Array.from({ length: 5 }, () => ({ a: a + (r() - 0.5) * 0.34, d0: 9 + r() * (len - 22), l: 5 + r() * 9, w: 0.28 + r() * 0.3 })));
})();
function darkness(x: number, z: number, d: number): number {
  const a = Math.atan2(z, x), rag = noise2(x * 0.85 + 60, z * 0.85 + 60) - 0.5, fine = noise2(x * 2.6 + 9, z * 2.6 + 30) - 0.5;
  let e = -9; // m inside the edge
  if (d < 74)
    for (const [b, len] of RAYS) {
      const q = Math.atan2(Math.sin(a - b), Math.cos(a - b));
      if (Math.abs(q) > 0.9) continue;
      const h = d < 5 ? 0.35 + d * 0.11 : rayHalf(d, len); // the streaks meet in a star under the engine
      if (h > 0) e = Math.max(e, h - Math.abs(q * d) + rag * 0.75 * Math.min(1, d / 14));
    }
  // gaps, more of them the farther out
  if (e > 0 && d > 16) e -= 2.2 * smooth(0.66, 0.86, noise2(d * 0.55 + a * 40, a * 9 + 5)) * smooth(16, 60, d);
  for (const s of splinters) {
    const q = Math.atan2(Math.sin(a - s.a), Math.cos(a - s.a)), u = (d - s.d0) / s.l;
    if (u > 0 && u < 1 && Math.abs(q) < 0.5) e = Math.max(e, s.w * Math.sin(Math.PI * Math.sqrt(u)) - Math.abs(q * d) + fine * 0.2);
  }
  for (const [px, pz, pr] of PATCHES) {
    const r = Math.hypot(x - px, z - pz);
    if (r < pr + 2.5) e = Math.max(e, pr - r + rag * 2.6 + fine * 0.6);
  }
  return smooth(-0.2, 0.2, e + fine * 0.16);
}

/** Where he has dug by hand: a place in dark soil pays well a few times before it is empty. */
const dug: { x: number; z: number; n: number; rich: boolean }[] = [];
let first: Uint8Array | null = null; // the dark after the landing: reckoned once
export function resetField(blocks: readonly { x: number; z: number; r: number }[]): void {
  dug.length = 0;
  know.teeth = 1;
  tex.fill(0);
  took.fill(0);
  blocked.fill(0);
  base.fill(0);
  if (!first) {
    first = new Uint8Array(SIZE * SIZE);
    for (let j = 0; j < SIZE; j++)
      for (let i = 0; i < SIZE; i++) {
        const x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF, d = Math.hypot(x, z);
        if (d < N.radius + 2) first[j * SIZE + i] = 255 * darkness(x, z, d);
      }
  }
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      const x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF, d = Math.hypot(x, z), k = j * SIZE + i;
      tex[k * 4 + 2] = first[k]!;
      dark[k] = first[k]! > 127 ? 1 : 0;
      if (d < N.noComb) blocked[k] = 1;
      else if (d <= N.radius + 2) base[k] = far(d) * A;
    }
  for (const c of blocks) {
    const r = c.r + 0.1, i0 = Math.floor((c.x - r + HALF) / CELL), i1 = Math.ceil((c.x + r + HALF) / CELL), j0 = Math.floor((c.z - r + HALF) / CELL), j1 = Math.ceil((c.z + r + HALF) / CELL);
    for (let j = Math.max(0, j0); j < Math.min(SIZE, j1); j++)
      for (let i = Math.max(0, i0); i < Math.min(SIZE, i1); i++) {
        if (Math.hypot((i + 0.5) * CELL - HALF - c.x, (j + 0.5) * CELL - HALF - c.z) > r) continue;
        blocked[j * SIZE + i] = 1;
      }
  }
  dirty.x0 = dirty.y0 = 0;
  dirty.x1 = dirty.y1 = SIZE;
}

const cum = (k: number, t: number): number => (dark[k] ? N.dark * DARK_C[t]! : N.plain * PLAIN_C[t]!);
/** Grains a tooth that reaches t layers would take from texel k now. */
const val = (k: number, t: number): number => (blocked[k] || took[k]! >= t ? 0 : base[k]! * (cum(k, t) - cum(k, took[k]!)));
/** Grains per m2 at a place, as the player's tools see it (for the bot and for Mira). */
export function density(x: number, z: number): number {
  const k = idx(x, z);
  return k < 0 ? 0 : val(k, know.teeth) / A;
}
/** Dark soil not yet combed. */
export function darkAt(x: number, z: number): boolean {
  const k = idx(x, z);
  return k >= 0 && !!dark[k] && !took[k] && !blocked[k];
}
/** The comb has been here (small stones are gone from it). */
export function combed(x: number, z: number): boolean {
  const k = idx(x, z);
  return k >= 0 && took[k]! > 0;
}

export interface Swept { got: number; area: number; dark: number; n: number; x: Float32Array; z: Float32Array; side: Uint8Array }
/** Result of the last stroke: grains taken, m2 passed, m2 of dark soil in it, a few of the places they came from. */
export const swept: Swept = { got: 0, area: 0, dark: 0, n: 0, x: new Float32Array(64), z: new Float32Array(64), side: new Uint8Array(64) };

/**
 * Pull a comb of width w from (x0, z0) to (x1, z1). (ax, az) / (bx, bz): its heading at the start and the end (unit), so
 * that a curved pull leaves no gap at the outer edge. `pull`: a strip of so many metres on each side, whose top layer comes
 * along. Takes at most `room` grains.
 */
export function stroke(x0: number, z0: number, ax: number, az: number, x1: number, z1: number, bx: number, bz: number, w: number, pull: number, room: number): Swept {
  const S = swept, h = w / 2, all = h + pull, m = all + CELL * 1.6, T = know.teeth;
  S.got = S.area = S.dark = S.n = 0;
  let dx = x1 - x0, dz = z1 - z0, seen = 0;
  const L = Math.hypot(dx, dz);
  if (L < 1e-4) return S;
  dx /= L;
  dz /= L;
  const turn = Math.atan2(ax * bz - az * bx, ax * bx + az * bz); // heading change over the pull
  const cx = [x0 - az * m, x0 + az * m, x1 - bz * m, x1 + bz * m], cz = [z0 + ax * m, z0 - ax * m, z1 + bx * m, z1 - bx * m];
  const i0 = Math.max(0, Math.floor((Math.min(...cx) + HALF) / CELL) - 1), i1 = Math.min(SIZE, Math.ceil((Math.max(...cx) + HALF) / CELL) + 1);
  const j0 = Math.max(0, Math.floor((Math.min(...cz) + HALF) / CELL) - 1), j1 = Math.min(SIZE, Math.ceil((Math.max(...cz) + HALF) / CELL) + 1);
  for (let j = j0; j < j1; j++)
    for (let i = i0; i < i1; i++) {
      const k = j * SIZE + i;
      if (blocked[k]) continue;
      const px = (i + 0.5) * CELL - HALF - x0, pz = (j + 0.5) * CELL - HALF - z0;
      // where along the pull the comb's bar passes this texel: the bar turns as it goes
      let t = 0.5, lat = 0;
      for (let n = 0; n < 2; n++) {
        const s = turn * t, hx = ax * Math.cos(s) - az * Math.sin(s), hz = ax * Math.sin(s) + az * Math.cos(s), f = px * hx + pz * hz - L * t * (dx * hx + dz * hz);
        lat = -px * hz + pz * hx + L * t * (dx * hz - dz * hx);
        const g = turn * lat - L * (dx * hx + dz * hz); // Newton: f(t) = 0 where the bar lies on the texel
        t = Math.abs(g) > 1e-4 ? t - f / g : 9;
        if (t < -3 || t > 4) break;
      }
      const e = (CELL * 0.75) / Math.max(L, 0.02);
      if (t < -e || t > 1 + e) continue;
      const cover = Math.min(1, (h - Math.abs(lat)) / CELL + 0.5), outer = Math.min(1, (all - Math.abs(lat)) / CELL + 0.5), q = k * 4;
      if (outer <= -1) continue;
      const side = cover < 0.5; // under the magnets beside the comb, not under its teeth
      if (outer < 0.5) {
        // the rim of the band: only where nothing was drawn yet
        if (tex[q + 3]! < 40) {
          tex[q + 1] = pull ? 128 : Math.max(0, Math.min(255, (lat / LAT) * 127.5 + 127.5));
          if (outer > 0) tex[q + 3] = Math.max(tex[q + 3]!, 255 * outer);
          grow(i, j);
        }
        continue;
      }
      if (side && took[k]) continue; // a smooth strip never covers furrows
      if (t >= 0 && t <= 1 + e && !side) S.area += A;
      const reach = side ? 1 : T, v = val(k, reach);
      if (v > 0) {
        if (S.got >= room) continue;
        if (dark[k] && !took[k]) S.dark += A;
        S.got += v;
        took[k] = reach;
        tex[q] = LAYER[reach]!;
        seen++;
        // an even choice of the places, however many there are
        const at = S.n < 64 ? S.n++ : Math.random() * seen < 64 ? Math.floor(Math.random() * 64) : -1;
        if (at >= 0) {
          S.x[at] = px + x0;
          S.z[at] = pz + z0;
          S.side[at] = side ? 1 : 0;
        }
      }
      tex[q + 3] = Math.max(tex[q + 3]!, 255 * Math.min(1, outer + 0.25));
      tex[q + 1] = side ? 128 : Math.max(0, Math.min(255, (lat / LAT) * 127.5 + 127.5));
      grow(i, j);
    }
  return S;
}

/** Scoop by hand: true when it pays well (dark soil, and this place not yet dug out). */
export function scoop(x: number, z: number, r: number): boolean {
  let o = dug.find((p) => Math.hypot(p.x - x, p.z - z) < 0.7);
  if (!o) {
    let n = 0;
    for (const [a, b] of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]] as const) if (darkAt(x + a, z + b)) n++;
    dug.push((o = { x, z, n: 0, rich: n >= 2 }));
  }
  o.n++;
  const n = Math.ceil(r / CELL), i0 = Math.floor((x + HALF) / CELL), j0 = Math.floor((z + HALF) / CELL);
  for (let j = j0 - n; j <= j0 + n; j++)
    for (let i = i0 - n; i <= i0 + n; i++) {
      const k = j * SIZE + i;
      if (i < 0 || j < 0 || i >= SIZE || j >= SIZE || Math.hypot(i - i0, j - j0) * CELL > r || blocked[k]) continue;
      took[k] = Math.max(took[k]!, know.teeth);
      tex[k * 4] = LAYER[took[k]!]!;
      grow(i, j);
    }
  return o.rich && o.n <= N.digTimes;
}
/** A line a rolling ball draws in the dust: seen only, no grain is moved. */
export function rollMark(x: number, z: number): void {
  const k = idx(x, z);
  if (k < 0 || tex[k * 4 + 3]! > 110) return;
  tex[k * 4 + 3] = 110;
  tex[k * 4 + 1] = 128;
  grow(k % SIZE, Math.floor(k / SIZE));
}

/** The n-th burn blows the light dust off the ring r0..r1: fresh soil, and new dark streaks between the old ones. */
export function blast(r0: number, r1: number, burn: number): void {
  const n = Math.ceil(r1 / CELL) + 1, c = SIZE / 2;
  for (let j = c - n; j < c + n; j++)
    for (let i = c - n; i < c + n; i++) {
      const x = (i + 0.5 - c) * CELL, z = (j + 0.5 - c) * CELL, d = Math.hypot(x, z), k = j * SIZE + i;
      if (d < r0 || d >= r1 || blocked[k]) continue;
      const a = Math.atan2(z, x), w = Math.sin(a * 11 + burn + 2 * Math.sin(a * 3)) - 0.1, rag = noise2(x * 0.85 + 60 + burn * 7, z * 0.85 + 60) - 0.5;
      // metres inside the streak's edge: the sine's slope is about 11 per radian
      let e = (w * d) / 13 + rag * 0.8 * Math.min(1, d / 14);
      e -= 2.4 * smooth(32, N.blastR, d) * noise2(d * 0.5 + burn, a * 14 + 9);
      const f = smooth(-0.2, 0.2, e);
      took[k] = 0;
      dark[k] = f > 0.5 ? 1 : 0;
      tex[k * 4] = tex[k * 4 + 3] = 0;
      tex[k * 4 + 2] = 255 * f;
      grow(i, j);
    }
  for (let i = dug.length - 1; i >= 0; i--) if (Math.hypot(dug[i]!.x, dug[i]!.z) < r1) dug.splice(i, 1);
}
/** Black sand never touched within the burn's ring: what the eye sees as left. Deeper layers and plain soil do not count, or a longer tooth would put the next fire out of reach. */
export function ringLeft(): number {
  let s = 0;
  const n = Math.ceil(N.blastR / CELL), c = SIZE / 2;
  for (let j = c - n; j < c + n; j += 3)
    for (let i = c - n; i < c + n; i += 3) if ((i - c) ** 2 + (j - c) ** 2 < n * n) {
        const k = j * SIZE + i;
        if (dark[k] && !took[k] && !blocked[k]) s += base[k]! * N.dark;
      }
  return s * 9;
}
/** Where the nearest uncombed dark soil lies, or null: for the first seconds and the bot. */
export function nearDark(x: number, z: number, r: number): { x: number; z: number } | null {
  for (let l = 0.5; l < r; l += 0.4) for (let a = 0; a < 6.28; a += 0.4 / l) if (darkAt(x + Math.cos(a) * l, z + Math.sin(a) * l)) return { x: x + Math.cos(a) * l, z: z + Math.sin(a) * l };
  return null;
}
