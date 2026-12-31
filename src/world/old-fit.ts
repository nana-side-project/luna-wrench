// His boots and the old prints: which row he goes along, and whether his feet fall into it. No words, no sound: who asks is told.
// Only what is drawn follows the row, never the stick. bolt.ts asks landing() for every step.
import { FIT as C } from '../config/ch2-ship';
import { OLD_TRACKS } from '../config/tuning';
import { rad } from '../core/math';
import { oldBack, type OldPrint } from './old-way';
import { rowPrints, rowWays, type OldRow } from './valley-rows';

export interface Fit {
  /** the row under his boots (within 0.6 m); null: none */
  row: OldRow | null;
  /** he goes the way its toes point */
  along: boolean;
  /** 0..1: how well the last steps fell into prints */
  fits: number;
  /** m to the groove of the box, 99: none near */
  groove: number;
}
export const oldFit = {
  /** drawn feet go to the prints */
  on: false,
  now: { row: null, along: false, fits: 0, groove: 99 } as Fit,
};
/** His boot has come down into an old print: no new one is left there (main.ts asks, before stepFit() has seen this frame). */
export const fitsNow = (): boolean => oldFit.on && oldFit.now.row !== null;
/** Told of every step that fell into a print; nth: how many without a break. */
export const onFitStep: ((f: Fit, nth: number) => void)[] = [];

/* ---------- where the rows are: looked up in squares of 2 m ---------- */
const CELL = 2, key = (x: number, z: number): number => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
interface Point {
  x: number;
  z: number;
}
class Near<T extends Point> {
  private readonly cells = new Map<number, T[]>();
  constructor(all: Iterable<T>) {
    for (const p of all) {
      const k = key(p.x, p.z), c = this.cells.get(k);
      if (c) c.push(p);
      else this.cells.set(k, [p]);
    }
  }
  /** Everything within `r` m (at most one square's width) and the distance squared. */
  each(x: number, z: number, r: number, f: (p: T, d2: number) => void): void {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const p of this.cells.get(key(x + i * CELL, z + j * CELL)) ?? []) {
        const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d2 <= r * r) f(p, d2);
      }
    }
  }
}
type Step = OldPrint & { row: OldRow; side: 1 | -1 };
type Way = Point & { row: OldRow; dx: number; dz: number };
let prints: Near<Step> | null = null, ways: Near<Way> | null = null;
const WALKED: readonly OldRow[] = ['out', 'back', 'rover3'];
/** Built with the first question: about 1700 prints. */
function load(): void {
  const w: Way[] = [];
  for (const row of WALKED) for (const piece of rowWays(row)) for (let i = 0; i < piece.length; i += 2) w.push({ x: piece[i]!.x, z: piece[i]!.z, dx: piece[i]!.dx, dz: piece[i]!.dz, row });
  // on the plain the way back is written down from the ship; he walked it the other way
  for (let i = 0; i < oldBack.length; i += 2) w.push({ x: oldBack[i]!.x, z: oldBack[i]!.z, dx: -oldBack[i]!.dx, dz: -oldBack[i]!.dz, row: 'back' });
  ways = new Near(w);
  const s: Step[] = [];
  for (const row of WALKED) for (const p of rowPrints(row)) {
    // left or right of its way, as he set it down
    let d2 = 9, off = 0;
    ways.each(p.x, p.z, CELL, (q, d) => {
      if (q.row === row && d < d2) (d2 = d), (off = (p.x - q.x) * Math.cos(p.yaw) - (p.z - q.z) * Math.sin(p.yaw));
    });
    s.push({ ...p, row, side: off >= 0 ? 1 : -1 });
  }
  prints = new Near(s);
}
/** What the test fire has blown clean. */
const swept = (x: number, z: number): boolean => x * x + z * z < OLD_TRACKS.swept ** 2;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** The row nearest to a place, and how far off it is; toes: which way they point there. */
function rowAt(x: number, z: number): { row: OldRow | null; toes: number; d: number; groove: number } {
  if (!ways) load();
  let row: OldRow | null = null, toes = 0, d: number = C.near, groove = 99;
  if (swept(x, z)) return { row, toes, d, groove };
  ways!.each(x, z, CELL, (p, d2) => {
    const q = Math.sqrt(d2);
    if (p.row === 'out') groove = Math.min(groove, q);
    if (q < d) (row = p.row), (d = q), (toes = Math.atan2(p.dx, p.dz));
  });
  return { row, toes, d, groove };
}
let last = 0; // how well the last steps fell in
/** Where a place on the ground stands to the rows (pure but for `fits`, which is what his last steps have come to). */
export function fitAt(x: number, z: number, face: number): Fit {
  const { row, toes, groove } = rowAt(x, z);
  return { row, along: row !== null && Math.abs(wrap(face - toes)) < rad(C.turn), fits: row ? last : 0, groove };
}

/** What bolt.ts asks for every step, where the foot would come down by itself: the old print that is to take it, or null. */
export function landing(x: number, z: number, face: number, side: 1 | -1): { x: number; z: number; yaw: number } | null {
  if (!oldFit.on || !oldFit.now.row || !oldFit.now.along) return null;
  const row = oldFit.now.row, s = Math.sin(face), c = Math.cos(face);
  let best: Step | null = null, least = 1;
  prints!.each(x, z, C.ahead + C.aside, (p) => {
    if (p.row !== row || p.side !== side || Math.abs(wrap(p.yaw - face)) > rad(C.turn + 25)) return;
    const dx = p.x - x, dz = p.z - z, k = Math.hypot((dx * s + dz * c) / C.ahead, (dx * c - dz * s) / C.aside);
    if (k < least) (best = p), (least = k);
  });
  if (!best) last = Math.max(0, last - 0.34);
  return best;
}
let nth = 0, off = 0;
/** His foot stands in one. */
export function landed(): void {
  last = Math.min(1, last + 0.34);
  nth++;
  for (const f of onFitStep) f(oldFit.now, nth);
}
/** The step (m) his legs keep to in a row; 0: his own. bolt.ts gives it to the animation. */
export const rowStride = (): number => (oldFit.on && oldFit.now.row && oldFit.now.along ? (oldFit.now.row === 'out' ? C.step.out : C.step.back) : 0);

let at = { x: 0, z: 0, face: 0 };
/** bolt.ts says where he is (this file knows no Bolt). */
export const fitPlace = (x: number, z: number, face: number): void => void (at = { x, z, face });
/** Once a frame. */
export function stepFit(rdt: number): void {
  const now = oldFit.on ? fitAt(at.x, at.z, at.face) : null;
  if (now?.row && now.along) off = 0;
  else if ((off += rdt) > 0.6) nth = last = 0; // a step beside the row does not break it, leaving it does
  Object.assign(oldFit.now, now ?? { row: null, along: false, fits: 0, groove: 99 });
}
/** The rule is off, and nothing is remembered. */
export function resetFit(): void {
  oldFit.on = false;
  nth = last = off = 0;
  stepFit(0);
}
