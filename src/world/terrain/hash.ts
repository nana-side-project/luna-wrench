// A 32 m spatial hash for things with a round footprint (terrain features, chapter-1 craters and rilles...).
// insert() files an item under every cell its bounding circle touches; query() returns the items filed under the
// cell that holds a point, in insertion order. Pure: no DOM, no three.js.

/** Cell size (m). */
export const CELL = 32;

/** A circle on the ground (world x, world z, radius). */
export interface Circle {
  x: number;
  z: number;
  r: number;
}

const key = (cx: number, cz: number): number => (cx + 32768) * 65536 + (cz + 32768);
const EMPTY: readonly never[] = Object.freeze([]);

export class SpatialHash<T> {
  private readonly cells = new Map<number, T[]>();
  /** number of (item, cell) entries, for stats */
  entries = 0;

  /** File `item` under every cell that a point within `r` of (x, z) can fall in. */
  insert(item: T, x: number, z: number, r: number): void {
    const r2 = r * r + 1e-6;
    const c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL);
    const d0 = Math.floor((z - r) / CELL), d1 = Math.floor((z + r) / CELL);
    for (let cx = c0; cx <= c1; cx++)
      for (let cz = d0; cz <= d1; cz++) {
        // distance from the circle centre to the cell's square
        const x0 = cx * CELL, z0 = cz * CELL;
        const dx = x < x0 ? x0 - x : x > x0 + CELL ? x - x0 - CELL : 0;
        const dz = z < z0 ? z0 - z : z > z0 + CELL ? z - z0 - CELL : 0;
        if (dx * dx + dz * dz > r2) continue;
        const k = key(cx, cz);
        let list = this.cells.get(k);
        if (!list) this.cells.set(k, (list = []));
        if (list[list.length - 1] !== item) {
          list.push(item);
          this.entries++;
        }
      }
  }

  /** Items whose footprint touches the cell that holds (x, z), in insertion order. Do not modify the result. */
  query(x: number, z: number): readonly T[] {
    return this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? EMPTY;
  }

  /** Number of non-empty cells. */
  get size(): number {
    return this.cells.size;
  }
}
