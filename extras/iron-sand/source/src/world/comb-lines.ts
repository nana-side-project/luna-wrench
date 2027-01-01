// The fine lines of the rake in the soil, a texel for each quarter of a metre: how fully a place was combed, and where
// beside the middle of the rake it lay, from which the ground's shader draws the furrows (terrain/comb-map.ts). Pure, and
// alive only as long as the page: iron-dug.ts keeps the coarse map a save needs, from which they are drawn again.
import { IRON_HALF } from './iron';

export const COMB_CELL = 0.25;
export const COMB_SIDE = Math.round((2 * IRON_HALF) / COMB_CELL);
/** The place beside the middle is kept from -COMB_LAT to COMB_LAT (m): half of the widest rake, and a little. */
export const COMB_LAT = 2.95;
/** Two bytes a texel, row by row from -x, -z: cover (0 never .. 255), place beside the middle (128: under it, or no furrows). */
export const combTexels = new Uint8Array(COMB_SIDE * COMB_SIDE * 2);
/** What has changed since it was last sent to the ground: x0, z0, x1, z1 in texels, the ends not in it. Empty when x1 <= x0. */
export const combDirty = { x0: COMB_SIDE, z0: COMB_SIDE, x1: 0, z1: 0 };
export function combClean(): void {
  Object.assign(combDirty, { x0: COMB_SIDE, z0: COMB_SIDE, x1: 0, z1: 0 });
}
function changed(i: number, j: number): void {
  const d = combDirty;
  if (i < d.x0) d.x0 = i;
  if (j < d.z0) d.z0 = j;
  if (i >= d.x1) d.x1 = i + 1;
  if (j >= d.z1) d.z1 = j + 1;
}
const texel = (v: number): number => Math.floor((v + IRON_HALF) / COMB_CELL);
const mid = (i: number): number => (i + 0.5) * COMB_CELL - IRON_HALF;
const hold = (v: number): number => Math.max(0, Math.min(COMB_SIDE, v));
const lateral = (m: number): number => Math.max(0, Math.min(255, Math.round(128 + (m / COMB_LAT) * 127)));

/** 0..1: how fully the rake has passed over (x, z). */
export function combCover(x: number, z: number): number {
  const i = texel(x), j = texel(z);
  return i < 0 || j < 0 || i >= COMB_SIDE || j >= COMB_SIDE ? 0 : combTexels[(j * COMB_SIDE + i) * 2]! / 255;
}

/** The bar of the rake: its middle, and the way it is pulled (unit). */
export interface Bar {
  x: number;
  z: number;
  hx: number;
  hz: number;
}
/** The rake, w m wide, goes from one place to the next, turning as it goes; the last pull over a place is the one that is seen. */
export function combStroke(a: Bar, b: Bar, w: number): void {
  const h = w / 2, m = h + COMB_CELL * 1.5, ex = [a.x - a.hz * m, a.x + a.hz * m, b.x - b.hz * m, b.x + b.hz * m], ez = [a.z + a.hx * m, a.z - a.hx * m, b.z + b.hx * m, b.z - b.hx * m];
  const i0 = hold(texel(Math.min(...ex)) - 1), i1 = hold(texel(Math.max(...ex)) + 2), j0 = hold(texel(Math.min(...ez)) - 1), j1 = hold(texel(Math.max(...ez)) + 2);
  const slack = COMB_CELL * 0.75;
  for (let j = j0; j < j1; j++)
    for (let i = i0; i < i1; i++) {
      const px = mid(i), pz = mid(j), ax = px - a.x, az = pz - a.z, bx = px - b.x, bz = pz - b.z;
      // ahead of the bar where it set off, behind it where it is now: it has passed here
      const f = ax * a.hx + az * a.hz, g = bx * b.hx + bz * b.hz;
      if (f < -slack || g > slack) continue;
      const t = Math.max(0, Math.min(1, f / Math.max(1e-6, f - g))), side = (ax * a.hz - az * a.hx) * (1 - t) + (bx * b.hz - bz * b.hx) * t;
      const cover = Math.min(1, (h - Math.abs(side)) / COMB_CELL + 0.5), k = (j * COMB_SIDE + i) * 2, was = combTexels[k]!;
      if (cover <= -1) continue;
      // just beside the bar the place is kept too, or the furrows would end before the edge; what lies there from before stays
      if (cover >= 0.5 || was < 40) combTexels[k + 1] = lateral(side);
      if (cover > 0) combTexels[k] = Math.max(was, Math.round(255 * Math.min(1, cover + 0.25)));
      changed(i, j);
    }
}
/** Something round has rolled over (x, z): a shallow track without furrows. */
export function rollTrack(x: number, z: number): void {
  const i = texel(x), j = texel(z), k = (j * COMB_SIDE + i) * 2;
  if (i < 0 || j < 0 || i >= COMB_SIDE || j >= COMB_SIDE || combTexels[k]! >= ROLLED) return;
  combTexels[k] = ROLLED;
  combTexels[k + 1] = 128;
  changed(i, j);
}
const ROLLED = 110;
/** The soil was turned over within r of (x, z): no lines there any more. */
export function uncomb(x: number, z: number, r: number): void {
  for (let j = hold(texel(z - r)); j < hold(texel(z + r) + 1); j++)
    for (let i = hold(texel(x - r)); i < hold(texel(x + r) + 1); i++) {
      const k = (j * COMB_SIDE + i) * 2;
      if (!combTexels[k] || Math.hypot(mid(i) - x, mid(j) - z) > r) continue;
      combTexels[k] = 0;
      combTexels[k + 1] = 128;
      changed(i, j);
    }
}
/** No lines at all; then those of a save, a cell of `size` m at a time, with the way it was combed (world/iron-dug.ts, eachCombed). */
export function redrawLines(each: (cell: (x: number, z: number, dir: number) => void) => void, size: number): void {
  for (let k = 0; k < combTexels.length; k += 2) (combTexels[k] = 0), (combTexels[k + 1] = 128);
  const n = Math.round(size / COMB_CELL), wrap = 2 * COMB_LAT;
  each((x, z, dir) => {
    const hx = Math.cos(dir), hz = Math.sin(dir), i0 = texel(x - size / 2 + COMB_CELL / 2), j0 = texel(z - size / 2 + COMB_CELL / 2);
    for (let j = j0; j < j0 + n; j++)
      for (let i = i0; i < i0 + n; i++) {
        if (i < 0 || j < 0 || i >= COMB_SIDE || j >= COMB_SIDE) continue;
        // measured from the ship, so that the furrows of neighbours combed the same way run on into each other
        const s = mid(i) * hz - mid(j) * hx, k = (j * COMB_SIDE + i) * 2;
        combTexels[k] = 255;
        combTexels[k + 1] = lateral((((s % wrap) + wrap) % wrap) - COMB_LAT);
      }
  });
  Object.assign(combDirty, { x0: 0, z0: 0, x1: COMB_SIDE, z1: COMB_SIDE });
}
