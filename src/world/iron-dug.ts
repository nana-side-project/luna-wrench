// How far the dark sand has been dug out: a coarse map of the plain, one count for each half metre. Pure, like iron.ts,
// which says where the dark sand is; this says what is left of it. Kept in an entry of its own beside the save
// (game/gather.ts writes it), because it may grow, and may be given up when the storage is full: then the sand lies
// there as on the first day and only the amounts are kept.
import { IRON } from '../config/tuning';
import { IRON_HALF, ironAt } from './iron';

/** m: one cell of the map */
export const DUG_CELL = 0.5;
const SIZE = Math.round((IRON_HALF * 2) / DUG_CELL);
/** Levels are kept in three bits: 0 untouched .. 7. A place is empty from IRON.layers on. */
const TOP = 7;
const map = new Uint8Array(SIZE * SIZE);
/** version: goes up with every change (whoever draws the dug ground looks at it); dirty: changed since it was last written */
export const dug = { version: 0, dirty: false };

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
/** ironAt() of the ground as it is now, dug or not: for everything that takes the soil's colour. */
export function ironNow(x: number, z: number): number {
  const k = ironAt(x, z);
  return k && k * (1 - (1 - STAIN) * goneAt(x, z));
}
/** Cells along each side of the map. */
export const DUG_SIDE = SIZE;
/** The map as bytes for the ground's shader, 0 untouched .. 255 empty, row by row from -x, -z. */
export function dugBytes(out: Uint8Array): void {
  for (let i = 0; i < map.length; i++) out[i] = map[i] ? Math.min(255, Math.round((255 * map[i]!) / IRON.layers)) : 0;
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
export function resetDug(): void {
  map.fill(0);
  dug.version++;
  dug.dirty = false;
}

/* ---------- as text ---------- */

/** Runs of equal cells: each a number (length * 8 + layers) in groups of seven bits, all of it in base64. */
export function encodeDug(): string {
  let s = '';
  for (let k = 0; k < map.length; ) {
    const v = Math.min(TOP, map[k]!);
    let n = 1;
    while (k + n < map.length && Math.min(TOP, map[k + n]!) === v) n++;
    if (k + n === map.length && v === 0) break; // the untouched rest goes without saying
    for (let q = n * 8 + v; ; q = Math.floor(q / 128)) {
      s += String.fromCharCode((q % 128) | (q >= 128 ? 128 : 0));
      if (q < 128) break;
    }
    k += n;
  }
  return btoa(s);
}
/** False (and untouched ground) when the text is no such map. */
export function decodeDug(text: string): boolean {
  resetDug();
  try {
    const s = atob(text);
    let k = 0, q = 0, f = 1;
    for (let i = 0; i < s.length; i++) {
      const b = s.charCodeAt(i);
      q += (b & 127) * f;
      if (b & 128) {
        f *= 128;
        if (f > 2 ** 28) throw new Error('no number');
        continue;
      }
      const n = Math.floor(q / 8);
      if (!n || k + n > map.length) throw new Error('too long');
      map.fill(q % 8, k, k + n);
      k += n;
      q = 0;
      f = 1;
    }
    if (f !== 1) throw new Error('cut off');
    return true;
  } catch {
    resetDug();
    return false;
  }
}
