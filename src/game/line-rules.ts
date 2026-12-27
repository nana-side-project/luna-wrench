// The rules of the first iron, in line, and of the plates on the ship. Pure: which step it is follows from the amounts and
// never from a number that is kept, so a closed page always comes back to the right one. Numbers: config/line.ts.
import { LINE, PLATE_AT } from '../config/line';
import { HOLES, PLATES, TEAR_ORDER } from '../config/ship';
import { BENCH } from '../config/tools';

/** dig: dark sand by hand; bring it; raise the bench; open it and make the tool; comb: walk over dark sand; seal: bring that. */
export type LeadStep = 'dig' | 'bring' | 'raise' | 'open' | 'comb' | 'seal';

export interface Amounts {
  /** grains handed in altogether, and what that was when the first tool was made */
  given: number;
  toolAt: number;
  back: number;
  /** the bench stands; tools made */
  up: boolean;
  made: number;
}
const sinceTool = (a: Amounts): number => (a.made ? Math.max(0, a.given - a.toolAt) : 0);
/** Grains the tear still wants, once he has the tool. */
export const sealLack = (a: Amounts): number => Math.max(0, LINE.seal - sinceTool(a));

/** What there is to do now; null: the tear is closed. */
export function lineStep(a: Amounts): LeadStep | null {
  if (!a.made) {
    if (a.up) return 'open';
    if (a.given >= BENCH.raiseAt) return 'raise';
    return a.given + a.back >= BENCH.raiseAt ? 'bring' : 'dig';
  }
  const lack = sealLack(a);
  if (!lack) return null;
  // once some of it is in the ship he may bring the rest as soon as he has it
  return a.back >= (lack < LINE.seal ? lack : LINE.comb) ? 'seal' : 'comb';
}

/** Plates of the tear that are closed in the line. */
export const tearPlates = (a: Amounts): number => (a.given >= BENCH.raiseAt ? 1 : 0) + LINE.plates.filter((n) => sinceTool(a) >= n).length;
/** ... and on the whole ship after it. good: hand-ins since then that brought at least half of what his back holds. */
export const plateCount = (given: number, good: number): number => Math.min(PLATES.all, PLATES.each + Math.max(PLATE_AT.given.filter((n) => given >= n).length, Math.min(PLATE_AT.goodMost, good)));

/** This yaw of the view behind him at p, or the nearest one from which the ship does not stand before him: he has come down close to her side. */
export function clearOfShip(yaw: number, p: { x: number; z: number }): number {
  const off = Math.atan2(p.x, p.z) - yaw, a = Math.atan2(Math.sin(off), Math.cos(off));
  return yaw + Math.sign(a) * Math.max(0, Math.abs(a) - LINE.clear);
}

const ALL = 2 ** (HOLES.length * PLATES.each) - 1;
export function countBits(bits: number): number {
  let n = 0;
  for (let b = bits; b; b &= b - 1) n++;
  return n;
}
/** The plates of a save, and as many more as the amounts say, in the order of the table: the tear first. None is ever taken away. */
export function fillPlates(bits: unknown, want: number): number {
  let b = typeof bits === 'number' && Number.isInteger(bits) && bits > 0 ? bits & ALL : 0;
  for (let i = 0, n = countBits(b); i < PLATES.all && n < want; i++) {
    const bit = 1 << (TEAR_ORDER[i] ?? i);
    if (b & bit) continue;
    b |= bit;
    n++;
  }
  return b;
}

/**
 * What S.lined is in a snapshot: 0 the line is still to come or under way, 1 he has been through it, 2 this game is from
 * before there was one and past the place. made: tools he has. A snapshot without the number is an older build's.
 */
export function linedOf(d: { lined?: number; p?: number; gather?: boolean; done?: boolean }, made: number): number {
  const p = d.p ?? 1;
  if (d.done || p > 2 || (p === 2 && !d.gather)) return d.lined || 2;
  if (p === 2) return d.lined ?? (made ? 2 : 0);
  return 0;
}
