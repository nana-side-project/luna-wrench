// What went through the valley before the game begins (docs/design/ch2-parts/south.md, 6): the way out with the box, the way back on tired
// feet, twice round the big stone, and three wheels, far older. Pure, worked out when first asked for. world/old-tracks.ts draws these
// once the south is open, world/old-fit.ts lets his boots fall into them.
import { PLAIN_OUT, PROPS } from '../areas/south';
import type { GP } from './layout';
import { OLD_WAY, backPrints, oldOut, outPrints, walk, wayThrough, type OldPrint, type WayPoint } from './old-way';

/** A row of prints, in the order it was walked. */
export type OldRow = 'out' | 'back' | 'rover3';
/** (x, north) as in the design. */
const p = (x: number, n: number): GP => ({ x, z: -n });
const round = (c: GP, r: number, turns: number): GP[] =>
  Array.from({ length: turns * 12 + 1 }, (_, i) => {
    const a = (100 + i * 30) * (Math.PI / 180), q = r + 0.5 * (i / (turns * 12) - 0.5); // the second turn lies half a metre further out
    return { x: c.x + Math.sin(a) * q, z: c.z - Math.cos(a) * q };
  });
/** Each row in pieces: between two of them he jumped the trench. */
export const ROWS: Readonly<Record<OldRow, readonly (readonly GP[])[]>> = {
  out: [
    [p(-8, -132), p(-11, -141), p(-14, -150), p(-20, -160), p(-27, -165), p(-34, -170), p(-36, -176), p(-34, -184), p(-31, -192)],
    [p(-30.5, -201), p(-28, -210), p(-26, -222), p(-25.2, -232), p(-25, -239.2)],
  ],
  back: [
    [p(-22.4, -239), p(-22.8, -232), p(-20, -222), p(-19, -212), p(-20.5, -201)],
    [p(-22, -192), p(-25, -184), p(-30.5, -176.5), p(-29.5, -171.5), p(-22.5, -166.5), p(-18, -162), p(-16.5, -156), p(-19, -150.5), p(-24, -147), ...round(PROPS.strayStone, 4, 2), p(-17, -143), p(-12.4, -137), p(-9.8, -131)],
  ],
  rover3: [[p(-29, -155), p(-18, -153.5), p(-6, -153), p(6, -152.5), p(20, -151.5)]],
};
const kept = new Map<string, unknown>();
const once = <T>(key: string, make: () => T): T => {
  if (!kept.has(key)) kept.set(key, make());
  return kept.get(key) as T;
};
/** Here the rows of the plain go over into those of the valley. */
const SEAM = 131.5;
/** A row as ways, one place each 0.1 m; 'out' has the groove in its middle, all the way from the ship. */
export const rowWays = (row: OldRow): readonly (readonly WayPoint[])[] =>
  once(row + '-ways', () => [...(row === 'out' ? [oldOut.filter((w) => w.z < SEAM)] : []), ...ROWS[row].map((r) => wayThrough(r))]);
/** Every print of a row, on the plain too (three wheels have none). */
export const rowPrints = (row: OldRow): readonly OldPrint[] =>
  once(row, () => {
    if (row === 'rover3') return [];
    const far = ROWS[row].flatMap((r, i) => walk(wayThrough(r), 21 + i + (row === 'back' ? 10 : 0), row === 'out' ? { foot: OLD_WAY.haul } : i ? { tired: 1, step: 0.52 } : { tired: 0.55, step: 0.45 }));
    return row === 'out' ? [...outPrints.filter((q) => q.z < SEAM), ...far] : [...far, ...backPrints.filter((q) => q.z < SEAM - 1).reverse()];
  });
/** What he pulled, without a seam at the ridge: to the trench, and from its far edge over the edge of the crater, where the dark's own begins. */
export const grooveWays = (): readonly (readonly WayPoint[])[] =>
  once('groove', () => [wayThrough([...PLAIN_OUT, ...ROWS.out[0]!.slice(3)]), wayThrough(ROWS.out[1]!).filter((w) => w.z <= 238.9)]);
