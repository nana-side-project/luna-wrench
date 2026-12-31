// How far the dark sand has been dug out, and where the rake has passed: two coarse maps of the plain, a cell for each
// half metre. Pure, like iron.ts, which says where the dark sand is; this says what is left of it. Kept in an entry of its
// own beside the save (game/gather.ts writes it), because it may grow, and may be given up when the storage is full: then
// the sand lies there as on the first day and only the amounts are kept.
import { IRON } from '../config/tuning';
import { decodeCells, encodeCells } from './cell-map';
import { combCover } from './comb-lines';
import { IRON_HALF, ironAt } from './iron';

/** m: one cell of the map */
export const DUG_CELL = 0.5;
const SIZE = Math.round((IRON_HALF * 2) / DUG_CELL);
/** Counts are kept in three bits: 0 untouched .. 7. A place is empty from IRON.layers on. */
const map = new Uint8Array(SIZE * SIZE);
/** version: goes up with every change (whoever draws the dug ground looks at it); dirty: changed since it was last written; loads: goes up when the whole ground is another (a save, a new game), so that drawn lines begin anew */
export const dug = { version: 0, dirty: false, loads: 0 };

const cell = (v: number): number => Math.floor((v + IRON_HALF) / DUG_CELL);
const mid = (i: number): number => (i + 0.5) * DUG_CELL - IRON_HALF;
/** How many layers are gone at (x, z). */
export function dugAt(x: number, z: number): number {
  const i = cell(x), j = cell(z);
  return i < 0 || j < 0 || i >= SIZE || j >= SIZE ? 0 : map[j * SIZE + i]!;
}
/** 0..1: how much of its dark sand a place has lost. */
export const goneAt = (x: number, z: number): number => Math.min(1, dugAt(x, z) / IRON.layers);
/** Of the darkness of the soil this much is left for good: the last fine grains stay, and a dug place never looks like fresh snow. */
export const STAIN = 0.3;
/** ironAt() of the ground as it is now, dug, raked or neither: for everything that takes the soil's colour. */
export function ironNow(x: number, z: number): number {
  const k = ironAt(x, z);
  return k && k * (1 - (1 - STAIN) * Math.max(goneAt(x, z), combCover(x, z)));
}
/** Cells along each side of the map. */
export const DUG_SIDE = SIZE;
/** The map as bytes for the ground's shader, 0 untouched .. 255 empty, row by row from -x, -z. */
export function dugBytes(out: Uint8Array): void {
  for (let i = 0; i < map.length; i++) {
    const n = map[i]! - (lines[i] ? 1 : 0); // what the rake took there shows in its own fine lines (comb-lines.ts)
    out[i] = n > 0 ? Math.min(255, Math.round((255 * n) / IRON.layers)) : 0;
  }
}
/** Is this dark sand with something left in it? */
export const ironLeft = (x: number, z: number): boolean => ironAt(x, z) >= IRON.dark && dugAt(x, z) < IRON.layers;

/** The cells a scoop at (x, z) reaches: how many, and those that still give. */
function under(x: number, z: number, r: number): { all: number; give: number[] } {
  const give: number[] = [];
  let all = 0;
  for (let j = Math.max(0, cell(z - r)); j <= Math.min(SIZE - 1, cell(z + r)); j++)
    for (let i = Math.max(0, cell(x - r)); i <= Math.min(SIZE - 1, cell(x + r)); i++) {
      if (Math.hypot(mid(i) - x, mid(j) - z) > r) continue;
      all++;
      if (ironLeft(mid(i), mid(j))) give.push(j * SIZE + i);
    }
  return { all, give };
}
/** 0..1 of a full scoop that lies under a hand at (x, z). */
export function richAt(x: number, z: number, r: number = IRON.reach): number {
  const u = under(x, z, r);
  return u.all ? u.give.length / u.all : 0;
}
/** Is the ground dark here, empty or not? A dig in it is never a miss. */
export function darkUnder(x: number, z: number): boolean {
  const r = IRON.reach * 0.7;
  let n = 0;
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] as const) if (ironAt(x + a, z + b) >= IRON.dark) n++;
  return n >= 2;
}
/** Take one layer out under a hand (or a rake) at (x, z); returns 0..1 of a full scoop that came up. */
export function digOut(x: number, z: number, r: number = IRON.reach): number {
  const u = under(x, z, r);
  for (const k of u.give) map[k]!++;
  if (u.give.length) {
    dug.version++;
    dug.dirty = true;
  }
  return u.all ? u.give.length / u.all : 0;
}
/** The ground from (x0, z0) to (x1, z1) lies as on the first day: no hollow, no line of the rake. What he has in his basket stays his. */
export function smoothDug(x0: number, z0: number, x1: number, z1: number): boolean {
  let changed = false;
  for (let j = Math.max(0, cell(z0)); j <= Math.min(SIZE - 1, cell(z1)); j++)
    for (let i = Math.max(0, cell(x0)); i <= Math.min(SIZE - 1, cell(x1)); i++) {
      const k = j * SIZE + i;
      if (map[k] || lines[k]) changed = true;
      map[k] = lines[k] = 0;
    }
  if (changed) {
    dug.version++;
    dug.dirty = true;
  }
  return changed;
}
export function resetDug(): void {
  map.fill(0);
  lines.fill(0);
  dug.version++;
  dug.loads++;
  dug.dirty = false;
}

/* ---------- the rake ---------- */
// It draws lines wherever it is pulled, on dark sand and on pale soil. The fine lines are drawn from where he walks and
// live only as long as the page (whoever draws them keeps them); this map keeps, for each cell, that it was combed and
// which way, so that they can be drawn again.

/** Directions a cell can remember: half a turn in so many steps (a line has no front). Four bits with the 0 for "not combed". */
export const COMB_DIRS = 15;
const lines = new Uint8Array(SIZE * SIZE);
/** The middles of the cells on the way of a bar of width w from (x0, z0) to (x1, z1): each cell once on a straight way. */
function sweep(x0: number, z0: number, x1: number, z1: number, w: number, at: (k: number, x: number, z: number) => void): void {
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), h = w / 2;
  if (l < 1e-4 || !(w > 0)) return;
  const ux = dx / l, uz = dz / l, rx = Math.abs(uz) * h, rz = Math.abs(ux) * h;
  for (let j = Math.max(0, cell(Math.min(z0, z1) - rz)); j <= Math.min(SIZE - 1, cell(Math.max(z0, z1) + rz)); j++)
    for (let i = Math.max(0, cell(Math.min(x0, x1) - rx)); i <= Math.min(SIZE - 1, cell(Math.max(x0, x1) + rx)); i++) {
      const px = mid(i) - x0, pz = mid(j) - z0, a = px * ux + pz * uz;
      if (a >= 0 && a < l && Math.abs(px * uz - pz * ux) <= h) at(j * SIZE + i, mid(i), mid(j)); // half open: the next step begins where this one ends
    }
}
/**
 * The rake is pulled from (x0, z0) to (x1, z1), w m wide, and reaches `layers` deep. draw: its teeth touch the ground and
 * leave lines (not beside the rake, where a magnet only draws the grains). Returns the m² of dark sand it took,
 * counted once for each layer. With `most` of them his back is full and the rest stays in the ground; the last piece may
 * go a little over it, or the last grain would never come.
 */
export function rakeOut(x0: number, z0: number, x1: number, z1: number, w: number, layers = 1, draw = true, most = Infinity): number {
  const A = DUG_CELL * DUG_CELL, dir = 1 + (Math.round((((Math.atan2(z1 - z0, x1 - x0) / Math.PI) % 1) + 1) * COMB_DIRS) % COMB_DIRS);
  let took = 0, drew = false;
  sweep(x0, z0, x1, z1, w, (k, x, z) => {
    const n = Math.min(layers, IRON.layers) - map[k]!; // all of them at once: a cell passed twice in a turn gives nothing more
    if (n > 0 && took < most - 1e-9 && ironLeft(x, z)) {
      map[k]! += n;
      took += A * n;
    }
    if (draw && lines[k] !== dir) {
      lines[k] = dir;
      drew = true;
    }
  });
  if (took) dug.version++;
  if (took || drew) dug.dirty = true;
  return took;
}
/** Which way (x, z) was combed last: 0 up to pi, from +x towards +z; null: never. */
export function combedAt(x: number, z: number): number | null {
  const i = cell(x), j = cell(z), v = i < 0 || j < 0 || i >= SIZE || j >= SIZE ? 0 : lines[j * SIZE + i]!;
  return v ? ((v - 1) / COMB_DIRS) * Math.PI : null;
}
/** Calls back for every combed cell, its middle and its direction: to draw the lines of a save again. */
export function eachCombed(fn: (x: number, z: number, dir: number) => void): void {
  for (let k = 0; k < lines.length; k++) if (lines[k]) fn(mid(k % SIZE), mid(Math.floor(k / SIZE)), ((lines[k]! - 1) / COMB_DIRS) * Math.PI);
}

/* ---------- as text ---------- */

export const encodeDug = (): string => encodeCells(map, 3);
export const encodeCombed = (): string => encodeCells(lines, 4);
/** False (and untouched ground) when the text is no such map. */
export function decodeDug(text: string): boolean {
  resetDug();
  return decodeCells(text, map, 3);
}
/** The same for the lines of the rake; the dug ground stays as it is. */
export function decodeCombed(text: string): boolean {
  dug.loads++;
  return decodeCells(text, lines, 4);
}
